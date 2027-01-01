import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebAudioOutput } from '../platform/voice/web-audio-output.js';

class FakeAudioContext {
  constructor(){ this.destination={}; this.sources=[]; }
  createBuffer(_channels,length,sampleRate){ const data=new Float32Array(length); return {sampleRate,getChannelData(){return data;}}; }
  createBufferSource(){ const ctx=this; const source={buffer:null,onended:null,stopped:false,connect(){},disconnect(){},start(){ctx.sources.push(source);},stop(){source.stopped=true;queueMicrotask(()=>source.onended?.());}}; return source; }
  async close(){}
}

test('play resolves only after source ends', async () => {
  let context;
  const OutputCtor=class extends FakeAudioContext { constructor(){super();context=this;} };
  const output=createWebAudioOutput({AudioContextCtor:OutputCtor});
  let resolved=false;
  const promise=output.play({samples:new Float32Array([0,.1,0]),sampleRate:24000}).then(()=>{resolved=true;});
  await new Promise(r=>setTimeout(r,0));
  assert.equal(resolved,false);
  context.sources[0].onended?.();
  await promise;
  assert.equal(resolved,true);
});

test('stop ends active playback promptly', async () => {
  const output=createWebAudioOutput({AudioContextCtor:FakeAudioContext});
  const play=output.play({samples:new Float32Array([0,.1,0]),sampleRate:24000});
  await new Promise(r=>setTimeout(r,0));
  await output.stop();
  await play;
});
