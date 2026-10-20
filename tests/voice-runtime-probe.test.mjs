import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PROBE_PHRASE, runVoiceDeviceProbe } from '../platform/voice/voice-runtime-probe.js';

function runtimeFactory({transcript=VOICE_PROBE_PHRASE}={}){
  return async()=>({
    manifest:{selfHosted:true,engine:'sherpa-onnx',version:'v1.13.8',engineCommit:'11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf',asrArchiveSha256:'a'.repeat(64),ttsArchiveSha256:'b'.repeat(64)},
    async ttsFactory(){return{async prepare(){},async synthesize(){return{samples:new Float32Array(400),sampleRate:24000};},async dispose(){}};},
    async sttFactory(){return{async prepare(){},async start(_stream,handlers){queueMicrotask(()=>handlers.onFinal(transcript));},async stop(){},async dispose(){}};},
    audioOutput:{async play(){await new Promise(resolve=>setTimeout(resolve,50));},async stop(){},async dispose(){}},
  });
}
function mediaDevices(){return{async getUserMedia(){return{getTracks(){return[{stop(){}}];}};}};}

test('voice device probe proves TTS barge-in microphone and local ASR',async()=>{
  const result=await runVoiceDeviceProbe({runtimeFactory:runtimeFactory(),mediaDevices:mediaDevices(),bargeInDelayMs:1,recognitionTimeoutMs:1000});
  assert.equal(result.passed,true);
  assert.equal(result.tts?.sampleRate,24000);
  assert.equal(result.bargeIn,true);
  assert.equal(result.microphone,true);
  assert.match(result.transcript,/trillion ai voice check seven four/i);
  assert.equal(result.manifest?.engineCommit,'11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf');
});

test('voice device probe fails honestly without microphone access',async()=>{
  const result=await runVoiceDeviceProbe({runtimeFactory:runtimeFactory(),mediaDevices:{},bargeInDelayMs:1,recognitionTimeoutMs:100});
  assert.equal(result.passed,false);
  assert.match(result.error,/Microphone capture is unavailable/);
});

test('voice device probe fails when local ASR does not recognize challenge',async()=>{
  const result=await runVoiceDeviceProbe({runtimeFactory:runtimeFactory({transcript:'different words'}),mediaDevices:mediaDevices(),bargeInDelayMs:1,recognitionTimeoutMs:20});
  assert.equal(result.passed,false);
  assert.match(result.error,/Timed out waiting for local ASR result|did not recognize/);
});
