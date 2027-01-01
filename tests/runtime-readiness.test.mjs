import test from 'node:test';
import assert from 'node:assert/strict';
import { runtimeReadinessInternals } from '../workers/runtime-readiness.js';

function kv(entries={}){
  return {
    async get(key,options){
      if(!(key in entries))return null;
      const value=entries[key];
      if(options?.type==='json')return typeof value==='string'?JSON.parse(value):value;
      if(options?.type==='arrayBuffer')return value instanceof ArrayBuffer?value:new Uint8Array([1]).buffer;
      return typeof value==='string'?value:JSON.stringify(value);
    },
  };
}

const aiBase='/vendor/webllm/0.2.86/models/SmolLM2-135M-Instruct-q0f16-MLC';
const aiLib='/vendor/webllm/0.2.86/model-libs/model.wasm';
function aiEntries(revision=runtimeReadinessInternals.AI_REVISION){
  const data={
    '/vendor/webllm/0.2.86/manifest.json':{selfHosted:true,engine:'webllm',version:'0.2.86',modelRevision:revision,modelLicense:'apache-2.0',model:{id:'SmolLM2-135M-Instruct-q0f16-MLC',baseUrl:aiBase,modelLibUrl:aiLib}},
    '/vendor/webllm/0.2.86/webllm.js':'x','/vendor/webllm/0.2.86/provenance.json':'{}','/vendor/webllm/0.2.86/MODEL-LICENSE.txt':'Apache',
    [`${aiBase}/mlc-chat-config.json`]:'{}',[`${aiBase}/ndarray-cache.json`]:'{}',[`${aiBase}/tokenizer.json`]:'{}',[`${aiBase}/tokenizer_config.json`]:'{}',
    [aiLib]:new Uint8Array([1]).buffer,
  };
  return data;
}

test('AI readiness requires the exact qualified model revision',async()=>{
  assert.equal(await runtimeReadinessInternals.aiReady({COURSE_KV:kv(aiEntries())}),true);
  assert.equal(await runtimeReadinessInternals.aiReady({COURSE_KV:kv(aiEntries('0'.repeat(40)))}),false);
});

function voiceEntries(overrides={}){
  const base='/vendor/sherpa-onnx/v1.13.8';
  const manifest={selfHosted:true,engine:'sherpa-onnx',version:'v1.13.8',engineCommit:runtimeReadinessInternals.SHERPA_COMMIT,asrModelRevision:runtimeReadinessInternals.ASR_REVISION,ttsModelRevision:runtimeReadinessInternals.TTS_REVISION,asrModelLicense:'Apache-2.0',ttsModelLicense:'Apache-2.0',...overrides};
  const data={
    [`${base}/manifest.json`]:manifest,[`${base}/provenance.json`]:'{}',[`${base}/asr/MODEL-README.md`]:'apache-2.0',[`${base}/tts/MODEL-LICENSE.txt`]:'Apache License',
    [`${base}/asr/sherpa-onnx-wasm-main-asr.js`]:'x',[`${base}/tts/sherpa-onnx-wasm-main-tts.js`]:'x',
  };
  for(const key of [`${base}/asr/sherpa-onnx-wasm-main-asr.wasm`,`${base}/asr/sherpa-onnx-wasm-main-asr.data`,`${base}/tts/sherpa-onnx-wasm-main-tts.wasm`,`${base}/tts/sherpa-onnx-wasm-main-tts.data`])data[key]=new Uint8Array([1]).buffer;
  return data;
}

test('voice readiness rejects stale engine or model provenance',async()=>{
  assert.equal(await runtimeReadinessInternals.voiceReady({COURSE_KV:kv(voiceEntries())}),true);
  assert.equal(await runtimeReadinessInternals.voiceReady({COURSE_KV:kv(voiceEntries({engineCommit:'0'.repeat(40)}))}),false);
  assert.equal(await runtimeReadinessInternals.voiceReady({COURSE_KV:kv(voiceEntries({ttsModelRevision:'0'.repeat(40)}))}),false);
});
