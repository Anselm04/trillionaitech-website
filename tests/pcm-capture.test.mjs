import test from 'node:test';
import assert from 'node:assert/strict';
import { createPcmCapture } from '../platform/voice/pcm-capture.js';

function workletContext() {
  const calls=[];
  const source={connect(node){calls.push(['source-connect',node]);},disconnect(){calls.push(['source-disconnect']);}};
  const context={
    sampleRate:48000,
    destination:{},
    audioWorklet:{async addModule(url){calls.push(['module',url]);}},
    createMediaStreamSource(){return source;},
    async close(){calls.push(['close']);},
  };
  class Node {
    constructor(ctx,name){calls.push(['node',ctx===context,name]);this.port={onmessage:null};}
    connect(dest){calls.push(['node-connect',dest]);}
    disconnect(){calls.push(['node-disconnect']);}
  }
  return {context,Node,calls};
}

test('prefers AudioWorklet and emits PCM without deprecated ScriptProcessor', async () => {
  const f=workletContext(); const chunks=[];
  const capture=createPcmCapture({ audioContextFactory:()=>f.context, AudioWorkletNodeCtor:f.Node, workletUrl:'/platform/voice/pcm-capture-worklet.js' });
  await capture.start({id:'stream'},samples=>chunks.push(samples));
  const nodeEntry=f.calls.find(x=>x[0]==='node');
  assert.deepEqual(nodeEntry.slice(1),[true,'trillionai-pcm-capture']);
  assert.ok(f.calls.some(x=>x[0]==='module'));
  assert.equal(capture.mode,'audio-worklet');
  await capture.stop();
});

test('falls back to ScriptProcessor when AudioWorklet is unavailable', async () => {
  let processor;
  const context={sampleRate:44100,destination:{},createMediaStreamSource(){return {connect(){},disconnect(){}};},createScriptProcessor(){processor={connect(){},disconnect(){},onaudioprocess:null};return processor;},async close(){}};
  const capture=createPcmCapture({audioContextFactory:()=>context,AudioWorkletNodeCtor:null});
  const chunks=[]; await capture.start({},samples=>chunks.push([...samples]));
  assert.equal(capture.mode,'script-processor');
  processor.onaudioprocess({inputBuffer:{getChannelData(){return new Float32Array([.1,.2]);}}});
  assert.equal(chunks.length,1);
  await capture.stop();
});
