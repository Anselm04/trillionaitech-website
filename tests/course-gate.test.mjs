import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import fs from 'node:fs';

globalThis.crypto = webcrypto;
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

test('paid starter entitlement protects tutor and voice runtime assets', () => {
  const protectedPaths = [
    '/courses/knowledge/ai-business-starter.json',
    '/platform/capabilities.js',
    '/platform/tutor/course-retrieval.js',
    '/platform/tutor/tutor-controller.js',
    '/platform/tutor/tutor-policy.js',
    '/platform/tutor/tutor-provider.js',
    '/platform/tutor/course-guide-provider.js',
    '/platform/tutor/webllm-provider.js',
    '/platform/tutor/tutor-ui.js',
    '/platform/tutor/tutor.css',
    '/platform/voice/voice-provider.js',
    '/platform/voice/microphone.js',
    '/platform/voice/local-stt-provider.js',
    '/platform/voice/vad-provider.js',
    '/platform/voice/local-tts-provider.js',
    '/platform/voice/voice-session-controller.js',
    '/platform/voice/voice-ui.js',
    '/platform/voice/voice.css',
  ];
  for (const path of protectedPaths) {
    assert.match(workerSource, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      `${path} must stay behind the starter entitlement gate`);
  }
  assert.match(workerSource,/path\.startsWith\('\/vendor\/sherpa-onnx\/'\)/);
});

test('security policy permits microphone only for the protected starter course page', () => {
  assert.equal(gate.permissionsPolicyFor('/downloads/r/7f9c2a4e8b61-starter.html'), 'camera=(), microphone=(self), geolocation=()');
  assert.equal(gate.permissionsPolicyFor('/platform/tutor/tutor-ui.js'), 'camera=(), microphone=(), geolocation=()');
  assert.equal(gate.permissionsPolicyFor('/platform/voice/voice-ui.js'), 'camera=(), microphone=(), geolocation=()');
  assert.equal(gate.permissionsPolicyFor('/ai-business-starter-kit.html'), 'camera=(), microphone=(), geolocation=()');
});

test('worker has binary delivery support for self-hosted WASM and ONNX assets', () => {
  assert.match(workerSource,/application\/wasm/);
  assert.match(workerSource,/application\/octet-stream/);
  assert.match(workerSource,/type:\s*['"]arrayBuffer['"]/);
});
