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
    },
    ORIGIN: { async fetch() { return new Response('origin', { status:200 }); } },
  };
}

async function cookie(secret='platform-test-secret') {
  const now=Math.floor(Date.now()/1000);
  const token = await courseGate.createAccessToken({ product:'starter', sessionId:'cs_test_PLATFORM1', now }, secret);
  return `tat_starter_access=${token}`;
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
  const response=await platformGate.default.fetch(new Request('https://example.com/vendor/webllm/0.2.86/webllm.js',{headers:{cookie:await cookie(secret)}}),env);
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
  const response=await platformGate.default.fetch(new Request(`https://example.com${path}`,{headers:{cookie:await cookie(secret)}}),env);
  assert.equal(response.status,200);
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[1,2,3,4,5,6]);
  assert.equal(response.headers.get('accept-ranges'),'none');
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
