import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import fs from 'node:fs';

globalThis.crypto ??= webcrypto;
globalThis.btoa ||= value => Buffer.from(value, 'binary').toString('base64');
globalThis.atob ||= value => Buffer.from(value, 'base64').toString('binary');

const gate = await import('../workers/course-gate.js');
const workerSource = fs.readFileSync('workers/course-gate.js', 'utf8');

test('course access token is signed, product-scoped and expires', async () => {
  const signingKey = 'unit-test-key';
  const token = await gate.createAccessToken({ product: 'starter', sessionId: 'cs_live_ABC123', now: 1000 }, signingKey);
  assert.equal(await gate.verifyAccessToken(token, 'starter', signingKey, 1001), true);
  assert.equal(await gate.verifyAccessToken(token, 'other', signingKey, 1001), false);
  assert.equal(await gate.verifyAccessToken(token, 'starter', 'different-key', 1001), false);
  assert.equal(await gate.verifyAccessToken(token, 'starter', signingKey, 1000 + 60 * 60 * 24 * 181), false);
});

test('tampered course access token is rejected', async () => {
  const token = await gate.createAccessToken({ product: 'starter', sessionId: 'cs_live_ABC123', now: 1000 }, 'unit-test-key');
  assert.equal(await gate.verifyAccessToken(`${token}x`, 'starter', 'unit-test-key', 1001), false);
});

test('cookie parser returns only the named cookie', () => {
  const request = new Request('https://example.com', { headers: { cookie: 'alpha=1; tat_starter_access=abc.def; beta=2' } });
  assert.equal(gate.cookieValue(request, 'tat_starter_access'), 'abc.def');
  assert.equal(gate.cookieValue(request, 'missing'), '');
});

test('Stripe signature verification accepts a valid signature and rejects tampering', async () => {
  const payload = JSON.stringify({ type: 'checkout.session.completed' });
  const timestamp = 1000;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('webhook-test-key'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${payload}`)));
  const signature = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  assert.equal(await gate.verifyStripeSignature(payload, `t=${timestamp},v1=${signature}`, 'webhook-test-key', timestamp), true);
  assert.equal(await gate.verifyStripeSignature(`${payload}x`, `t=${timestamp},v1=${signature}`, 'webhook-test-key', timestamp), false);
});

test('paid starter entitlement protects tutor, voice, XR and local model namespaces', () => {
  const tutorPaths = [
    '/courses/knowledge/ai-business-starter.json','/platform/capabilities.js','/platform/tutor/course-retrieval.js','/platform/tutor/tutor-controller.js','/platform/tutor/tutor-policy.js','/platform/tutor/tutor-provider.js','/platform/tutor/course-guide-provider.js','/platform/tutor/webllm-provider.js','/platform/tutor/tutor-ui.js','/platform/tutor/tutor.css',
  ];
  for (const path of tutorPaths) assert.match(workerSource, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(workerSource,/path\.startsWith\('\/platform\/voice\/'\)/);
  assert.match(workerSource,/path\.startsWith\('\/platform\/xr\/'\)/);
  assert.match(workerSource,/path\.startsWith\('\/courses\/xr\/'\)/);
  assert.match(workerSource,/path\.startsWith\('\/vendor\/sherpa-onnx\/'\)/);
});

test('security policy permits microphone and XR spatial tracking only for protected starter course page', () => {
  assert.equal(gate.permissionsPolicyFor('/downloads/r/7f9c2a4e8b61-starter.html'), 'camera=(), microphone=(self), geolocation=(), xr-spatial-tracking=(self)');
  assert.equal(gate.permissionsPolicyFor('/platform/tutor/tutor-ui.js'), 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()');
  assert.equal(gate.permissionsPolicyFor('/platform/voice/voice-ui.js'), 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()');
  assert.equal(gate.permissionsPolicyFor('/platform/xr/xr-ui.js'), 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()');
  assert.equal(gate.permissionsPolicyFor('/ai-business-starter-kit.html'), 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()');
});

test('worker has binary delivery support for self-hosted WASM and model assets', () => {
  assert.match(workerSource,/application\/wasm/);
  assert.match(workerSource,/application\/octet-stream/);
  assert.match(workerSource,/type:\s*['"]arrayBuffer['"]/);
  assert.match(workerSource,/ReadableStream/);
  assert.equal(gate.binaryMetadataKey('/vendor/model.data'),'binary-meta:/vendor/model.data');
});

test('protected chunked model is reassembled as one streamed response', async () => {
  const path='/vendor/sherpa-onnx/v1.13.8/asr/model.data';
  const secret='stream-test-key';
  const token=await gate.createAccessToken({product:'starter',sessionId:'cs_live_STREAM1'},secret);
  const values=new Map([
    [gate.binaryMetadataKey(path), {chunkCount:2,size:6,chunkPrefix:'binary-chunk:test',contentType:'application/octet-stream'}],
    ['binary-chunk:test:0', new Uint8Array([1,2,3]).buffer],
    ['binary-chunk:test:1', new Uint8Array([4,5,6]).buffer],
  ]);
  const kv={
    async get(key,options){
      const value=values.get(key) ?? null;
      if (options?.type==='json') return value;
      return value;
    },
  };
  const env={COURSE_KV:kv,ACCESS_SIGNING_SECRET:secret,ORIGIN:{fetch(){throw new Error('origin should not be used');}}};
  const request=new Request(`https://example.com${path}`,{headers:{cookie:`tat_starter_access=${token}`}});
  const response=await gate.default.fetch(request,env);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('content-length'),'6');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[1,2,3,4,5,6]);
});
