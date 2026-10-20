import test from 'node:test';
import assert from 'node:assert/strict';
import { createSherpaVoiceRuntime } from '../platform/voice/sherpa-local-runtime.js';

class FakeWorker {
  static instances=[];
  constructor(url){ this.url=String(url); this.messages=[]; this.listeners=[]; this.terminated=false; FakeWorker.instances.push(this); queueMicrotask(()=>this.emit({type:'ready'})); }
  addEventListener(type,fn){ if(type==='message') this.listeners.push(fn); }
  removeEventListener(type,fn){ if(type==='message') this.listeners=this.listeners.filter(x=>x!==fn); }
  postMessage(message){ this.messages.push(message); if(message.type==='synthesize') queueMicrotask(()=>this.emit({type:'result',id:message.id,samples:new Float32Array([0,.1,0]),sampleRate:24000})); }
  emit(data){ for(const fn of this.listeners) fn({data}); }
  terminate(){ this.terminated=true; }
}

class FailOnceWorker {
  static instances=[];
  static attempts=0;
  constructor(url){
    this.url=String(url); this.messages=[]; this.listeners=[]; this.terminated=false;
    FailOnceWorker.instances.push(this);
    const attempt=++FailOnceWorker.attempts;
    queueMicrotask(()=>this.emit(attempt===1 ? {type:'error',message:'first load failed'} : {type:'ready'}));
  }
  addEventListener(type,fn){ if(type==='message') this.listeners.push(fn); }
  removeEventListener(type,fn){ if(type==='message') this.listeners=this.listeners.filter(x=>x!==fn); }
  postMessage(message){ this.messages.push(message); }
  emit(data){ for(const fn of this.listeners) fn({data}); }
  terminate(){ this.terminated=true; }
}

class FakeAudioContext {
  constructor(){ this.sampleRate=48000; this.destination={}; }
  createMediaStreamSource(){ return {connect(){},disconnect(){}}; }
  createScriptProcessor(){ return {connect(){},disconnect(){},onaudioprocess:null}; }
  createBuffer(_channels,length,sampleRate){ const data=new Float32Array(length); return {getChannelData(){return data;},sampleRate}; }
  createBufferSource(){ return {buffer:null,onended:null,connect(){},disconnect(){},start(){queueMicrotask(()=>this.onended?.());},stop(){queueMicrotask(()=>this.onended?.());}}; }
  async close(){}
}

test('runtime stays lazy until explicit speech model preparation', async () => {
  FakeWorker.instances=[];
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext, baseUrl:'/vendor/sherpa-onnx/v1.13.8' });
  assert.equal(FakeWorker.instances.length,0);
  const stt=await runtime.sttFactory();
  assert.equal(FakeWorker.instances.length,0);
  await stt.prepare();
  assert.equal(FakeWorker.instances.length,1);
  assert.match(FakeWorker.instances[0].url,/sherpa-asr-worker\.js/);
  await stt.dispose();
});

test('failed speech worker preparation can recover on explicit retry', async () => {
  FailOnceWorker.instances=[]; FailOnceWorker.attempts=0;
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FailOnceWorker, AudioContextCtor:FakeAudioContext });
  const stt=await runtime.sttFactory();
  await assert.rejects(()=>stt.prepare(),/first load failed/i);
  await stt.prepare();
  assert.equal(FailOnceWorker.attempts,2);
  assert.equal(FailOnceWorker.instances[0].terminated,true);
  await stt.dispose();
});

test('TTS runtime resolves synthesized local PCM from worker', async () => {
  FakeWorker.instances=[];
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext, baseUrl:'/vendor/sherpa-onnx/v1.13.8' });
  const tts=await runtime.ttsFactory();
  assert.equal(FakeWorker.instances.length,0);
  await tts.prepare();
  assert.equal(FakeWorker.instances.length,1);
  const audio=await tts.synthesize('hello');
  assert.equal(audio.sampleRate,24000);
  assert.equal(audio.samples.length,3);
  await tts.dispose();
});

test('idle TTS stop preserves prepared model worker for immediate reuse', async () => {
  FakeWorker.instances=[];
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext });
  const tts=await runtime.ttsFactory();
  await tts.prepare();
  const prepared=FakeWorker.instances[0];
  await tts.stop();
  assert.equal(prepared.terminated,false);
  await tts.prepare();
  assert.equal(FakeWorker.instances.length,1);
  await tts.dispose();
});

test('audio output waits for playback and remains interruptible', async () => {
  const runtime=createSherpaVoiceRuntime({ WorkerCtor:FakeWorker, AudioContextCtor:FakeAudioContext });
  await runtime.audioOutput.play({samples:new Float32Array([0,.1,0]),sampleRate:24000});
  await runtime.audioOutput.stop();
  await runtime.audioOutput.dispose();
});
