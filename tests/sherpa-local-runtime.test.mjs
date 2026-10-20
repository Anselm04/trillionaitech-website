import test from 'node:test';
import assert from 'node:assert/strict';
import { createSherpaVoiceRuntime } from '../platform/voice/sherpa-local-runtime.js';

class FakeWorker {
  static instances=[];
  constructor(url){ this.url=String(url); this.messages=[]; this.listeners=[]; this.terminated=false; FakeWorker.instances.push(this); queueMicrotask(()=>this.emit({type:'ready'})); }
  addEventListener(type,fn){ if(type==='message') this.listeners.push(fn); }
  removeEventListener(type,fn){ if(type==='message') this.listeners=this.listeners.filter(x=>x!==fn); }
  postMessage(message){ this.messages.push(message); if(message.type==='synthesize') queueMicrotask(()=>this.emit({type:'result',id:message.id,samples:new Float32Array([0,.1,0]),sampleRate:22050})); }
  emit(data){ for(const fn of this.listeners) fn({data}); }
  terminate(){ this.terminated=true; }
}

class FakeAudioContext {
  constructor(){ this.sampleRate=48000; this.destination={}; }
  createMediaStreamSource(){ return {connect(){},disconnect(){}}; }
  createScriptProcessor(){ return {connect(){},disconnect(){},onaudioprocess:null}; }
  createBuffer(channels,length,sampleRate){ const data=new Float32Array(length); return {getChannelData(){return data;},sampleRate}; }
  createBufferSource(){ return {buffer:null,connect(){},start(){},stop(){}}; }
  async close(){}
}

test('runtime is lazy and uses TrillionAI worker endpoints', async () => {
  FakeWorker.instances=[];
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext, baseUrl:'/vendor/sherpa-onnx/v1.13.8' });
  assert.equal(FakeWorker.instances.length,0);
  const stt=await runtime.sttFactory();
  assert.equal(FakeWorker.instances.length,1);
  assert.match(FakeWorker.instances[0].url,/sherpa-asr-worker\.js/);
  await stt.dispose();
});

test('TTS runtime resolves synthesized local PCM from worker', async () => {
  FakeWorker.instances=[];
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext, baseUrl:'/vendor/sherpa-onnx/v1.13.8' });
  const tts=await runtime.ttsFactory();
  const audio=await tts.synthesize('hello');
  assert.equal(audio.sampleRate,22050);
  assert.equal(audio.samples.length,3);
  await tts.dispose();
});

test('audio output is interruptible', async () => {
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext });
  await runtime.audioOutput.play({samples:new Float32Array([0,.1,0]),sampleRate:22050});
  await runtime.audioOutput.stop();
  await runtime.audioOutput.dispose();
});
