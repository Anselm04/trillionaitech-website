import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto = webcrypto;
globalThis.btoa ||= value => Buffer.from(value, 'binary').toString('base64');
globalThis.atob ||= value => Buffer.from(value, 'base64').toString('binary');

const courseGate = await import('../workers/course-gate.js');
const platformGate = await import('../workers/platform-gate.js');

function envWith(values, secret='platform-test-secret') {
  const store = new Map(values);
  return {
    ACCESS_SIGNING_SECRET: secret,
    STRIPE_WEBHOOK_SECRET: 'whsec_test_secret',
    COURSE_KV: {
      async get(key, options) {
        const value = store.has(key) ? store.get(key) : null;
        if (value == null) return null;
        if (options?.type === 'json') return typeof value === 'string' ? JSON.parse(value) : value;
        if (options?.type === 'arrayBuffer') {
          if (value instanceof ArrayBuffer) return value;
          if (ArrayBuffer.isView(value)) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
          return new TextEncoder().encode(String(value)).buffer;
        }
        return typeof value === 'string' ? value : JSON.stringify(value);
      },
      async put(key, value) { store.set(key, value); },
    },
    ORIGIN: { async fetch() { return new Response('origin', { status:200 }); } },
    __store: store,
  };
}

async function accessCookie(product='starter', secret='platform-test-secret', sessionId='cs_test_PLATFORM1') {
  const now=Math.floor(Date.now()/1000);
  const token = await courseGate.createAccessToken({ product, sessionId, now }, secret);
  const name = product === 'starter' ? 'tat_starter_access' : `tat_course_${product.replace(/[^a-z0-9]+/gi,'_').toLowerCase()}`;
  return `${name}=${token}`;
}

async function stripeSignature(payload, secret='whsec_test_secret', timestamp=Math.floor(Date.now()/1000)) {
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${payload}`)));
  const hex=Array.from(bytes).map(b=>b.toString(16).padStart(2,'0')).join('');
  return `t=${timestamp},v1=${hex}`;
}

async function sendPaidWebhook(env,{sessionId='cs_test_PAID1',paymentLink='plink_1UMnY1KFfiU4ONpqNAr5eE4Z'}={}){
  const payload=JSON.stringify({
    type:'checkout.session.completed',
    created:Math.floor(Date.now()/1000),
    data:{object:{id:sessionId,payment_status:'paid',payment_link:paymentLink}},
  });
  const response=await platformGate.default.fetch(new Request('https://example.com/api/stripe-webhook',{
    method:'POST',body:payload,headers:{'stripe-signature':await stripeSignature(payload)},
  }),env);
  assert.equal(response.status,200);
  return sessionId;
}

test('self-hosted AI namespace rejects unauthorised requests', async () => {
  const env=envWith([['/vendor/webllm/0.2.86/manifest.json','{}']]);
  const response=await platformGate.default.fetch(new Request('https://example.com/vendor/webllm/0.2.86/manifest.json'),env);
  assert.equal(response.status,401);
});

test('authorised learner can fetch protected self-hosted AI text assets', async () => {
  const secret='platform-test-secret';
  const body='export const runtime=true;';
  const env=envWith([['/vendor/webllm/0.2.86/webllm.js',body]],secret);
  const response=await platformGate.default.fetch(new Request('https://example.com/vendor/webllm/0.2.86/webllm.js',{headers:{cookie:await accessCookie('starter',secret)}}),env);
  assert.equal(response.status,200);
  assert.equal(await response.text(),body);
  assert.match(response.headers.get('content-type')||'',/javascript/);
});

test('authorised sharded AI binary is reconstructed without exposing chunks directly', async () => {
  const secret='platform-test-secret';
  const path='/vendor/webllm/0.2.86/model-libs/model.wasm';
  const metaKey=courseGate.binaryMetadataKey(path);
  const env=envWith([
    [metaKey,{chunkCount:2,size:6,chunkPrefix:'binary-chunk:ai-test',contentType:'application/wasm'}],
    ['binary-chunk:ai-test:0',new Uint8Array([1,2,3]).buffer],
    ['binary-chunk:ai-test:1',new Uint8Array([4,5,6]).buffer],
  ],secret);
  const response=await platformGate.default.fetch(new Request(`https://example.com${path}`,{headers:{cookie:await accessCookie('starter',secret)}}),env);
  assert.equal(response.status,200);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[1,2,3,4,5,6]);
  assert.equal(response.headers.get('accept-ranges'),'none');
});

test('individual paid course is denied without its signed entitlement cookie',async()=>{
  const path='/downloads/r/4c8d72a19e34-offer-pricing.html';
  const env=envWith([[path,'PAID OFFER COURSE']]);
  const response=await platformGate.default.fetch(new Request(`https://example.com${path}`),env);
  assert.equal(response.status,401);
});

test('paid webhook records exact individual product entitlement and checkout handoff mints access cookie',async()=>{
  const path='/downloads/r/4c8d72a19e34-offer-pricing.html';
  const env=envWith([[path,'PAID OFFER COURSE']]);
  const sessionId=await sendPaidWebhook(env);
  const stored=JSON.parse(env.__store.get(`entitlement:v2:${sessionId}`));
  assert.deepEqual(stored.products,['offer-pricing']);
  const handoff=await platformGate.default.fetch(new Request(`https://example.com${path}?session_id=${sessionId}`),env);
  assert.equal(handoff.status,303);
  assert.equal(handoff.headers.get('location'),`https://example.com${path}`);
  const setCookie=handoff.headers.get('set-cookie')||'';
  assert.match(setCookie,/tat_course_offer_pricing=/);
});

test('wrong paid product cannot be opened with another products checkout session',async()=>{
  const offer='/downloads/r/4c8d72a19e34-offer-pricing.html';
  const launch='/downloads/r/63ad9e7c4f12-digital-launch.html';
  const env=envWith([[offer,'OFFER'],[launch,'LAUNCH']]);
  const sessionId=await sendPaidWebhook(env);
  const response=await platformGate.default.fetch(new Request(`https://example.com${launch}?session_id=${sessionId}`),env);
  assert.equal(response.status,401);
});

test('bundle purchase records bundle plus every included course grant',async()=>{
  const bundle='/downloads/r/a84d39f62c17-bundle.html';
  const env=envWith([[bundle,'BUNDLE']]);
  const sessionId=await sendPaidWebhook(env,{sessionId:'cs_test_BUNDLE1',paymentLink:'plink_1UMkGNKFfiU4ONpq7iAAyHg9'});
  const stored=JSON.parse(env.__store.get(`entitlement:v2:${sessionId}`));
  assert.deepEqual(stored.products,[
    'bundle','starter','offer-pricing','digital-launch','content-planner','automation-audit','growth-90day','prompt-systems',
  ]);
  assert.ok(env.__store.has(`entitlement:starter:${sessionId}`),'starter backward-compat entitlement must also be written');
  const response=await platformGate.default.fetch(new Request(`https://example.com${bundle}?session_id=${sessionId}`),env);
  assert.equal(response.status,303);
  const cookies=response.headers.get('set-cookie')||'';
  assert.match(cookies,/tat_starter_access=/);
  assert.match(cookies,/tat_course_offer_pricing=/);
  assert.match(cookies,/tat_course_prompt_systems=/);
});

test('signed individual product cookie unlocks its protected content script',async()=>{
  const path='/courses/offer-pricing-course.js';
  const env=envWith([[path,'window.PAID_COURSE=true;']]);
  const response=await platformGate.default.fetch(new Request(`https://example.com${path}`,{headers:{cookie:await accessCookie('offer-pricing')}}),env);
  assert.equal(response.status,200);
  assert.equal(await response.text(),'window.PAID_COURSE=true;');
});

test('asset health endpoint requires complete runtime packages and exposes booleans only', async () => {
  const aiBase='/vendor/webllm/0.2.86/models/SmolLM2-135M-Instruct-q0f16-MLC';
  const aiLib='/vendor/webllm/0.2.86/model-libs/smollm2.wasm';
  const aiManifest={selfHosted:true,engine:'webllm',version:'0.2.86',model:{baseUrl:aiBase,modelLibUrl:aiLib}};
  const voiceBase='/vendor/sherpa-onnx/v1.13.8';
  const voiceManifest={selfHosted:true,engine:'sherpa-onnx',version:'v1.13.8'};
  const videoManifest={renderMode:'trillionai-motion-graphics-v1',narrationEngine:'trillionai-local-kitten',videos:Array.from({length:8},(_,i)=>({id:`v${i}`}))};
  const binary=new Uint8Array([1,2,3]).buffer;
  const env=envWith([
    ['/downloads/r/7f9c2a4e8b61-starter.html','SECRET COURSE HTML'],
    ['/courses/knowledge/ai-business-starter.json','SECRET KNOWLEDGE'],
    ['/platform/tutor/tutor-ui.js','SECRET TUTOR'],
    ['/platform/xr/xr-runtime.js','SECRET XR'],
    ['/courses/xr/ai-business-starter-scene.js','SECRET SCENE'],
    ['/vendor/webllm/0.2.86/manifest.json',aiManifest],
    ['/vendor/webllm/0.2.86/webllm.js','SECRET AI RUNTIME'],
    [`${aiBase}/mlc-chat-config.json`,'{}'],
    [`${aiBase}/ndarray-cache.json`,'{}'],
    [`${aiBase}/tokenizer.json`,'{}'],
    [`${aiBase}/tokenizer_config.json`,'{}'],
    [aiLib,binary],
    [`${voiceBase}/manifest.json`,voiceManifest],
    [`${voiceBase}/asr/sherpa-onnx-wasm-main-asr.js`,'SECRET ASR'],
    [`${voiceBase}/asr/sherpa-onnx-wasm-main-asr.wasm`,binary],
    [`${voiceBase}/asr/sherpa-onnx-wasm-main-asr.data`,binary],
    [`${voiceBase}/tts/sherpa-onnx-wasm-main-tts.js`,'SECRET TTS'],
    [`${voiceBase}/tts/sherpa-onnx-wasm-main-tts.wasm`,binary],
    [`${voiceBase}/tts/sherpa-onnx-wasm-main-tts.data`,binary],
    ['/courses/video/ai-business-starter/manifest.json',videoManifest],
  ]);
  const response=await platformGate.default.fetch(new Request('https://example.com/api/platform-asset-health'),env);
  assert.equal(response.status,200);
  const body=await response.text();
  const data=JSON.parse(body);
  assert.equal(data.schema,'trillionai-platform-asset-health-v1');
  assert.deepEqual(data.assetReadiness,{page:true,knowledge:true,tutor:true,aiRuntime:true,voice:true,xr:true,video:true});
  assert.doesNotMatch(body,/SECRET/);
  assert.ok(Object.values(data.assetReadiness).every(value=>typeof value==='boolean'));
});

test('asset health stays false when a required AI model file is missing',async()=>{
  const base='/vendor/webllm/0.2.86/models/model';
  const manifest={selfHosted:true,engine:'webllm',version:'0.2.86',model:{baseUrl:base,modelLibUrl:'/vendor/webllm/0.2.86/model-libs/model.wasm'}};
  const env=envWith([
    ['/vendor/webllm/0.2.86/manifest.json',manifest],
    ['/vendor/webllm/0.2.86/webllm.js','runtime'],
    [`${base}/mlc-chat-config.json`,'{}'],
    [`${base}/ndarray-cache.json`,'{}'],
    [`${base}/tokenizer.json`,'{}'],
    ['/vendor/webllm/0.2.86/model-libs/model.wasm',new Uint8Array([1]).buffer],
  ]);
  const ready=await platformGate.platformGateInternals.aiReady(env);
  assert.equal(ready,false);
});
