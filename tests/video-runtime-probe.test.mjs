import test from 'node:test';
import assert from 'node:assert/strict';
import { runVideoRuntimeProbe } from '../platform/video/video-runtime-probe.js';

class FakeVideo{
  constructor(){this.listeners=new Map();this.videoWidth=0;this.videoHeight=0;this.duration=42;this._src='';}
  set src(value){this._src=value;if(value.includes('-short.')){this.videoWidth=1080;this.videoHeight=1920;}else{this.videoWidth=1920;this.videoHeight=1080;}}
  get src(){return this._src;}
  addEventListener(name,fn){this.listeners.set(name,fn);if(name==='loadedmetadata')queueMicrotask(fn);}
  removeEventListener(name){this.listeners.delete(name);}
  async play(){return undefined;}
  pause(){}
  requestVideoFrameCallback(fn){queueMicrotask(()=>fn(1,{mediaTime:0.1}));}
  removeAttribute(name){if(name==='src')this._src='';}
  load(){}
}

function manifest(){return{renderMode:'trillionai-motion-graphics-v1',narrationEngine:'trillionai-local-kitten',videos:Array.from({length:8},(_,i)=>({id:`m${i+1}`,lesson:{src:`/courses/video/ai-business-starter/m${i+1}-lesson.mp4`,captions:'/courses/video/ai-business-starter/m1.vtt',transcript:'/courses/video/ai-business-starter/m1.txt'},short:{src:`/courses/video/ai-business-starter/m${i+1}-short.mp4`}}))};}
function fetchImpl(url){if(String(url).endsWith('manifest.json'))return Promise.resolve({ok:true,async json(){return manifest();}});return Promise.resolve({ok:true,async text(){return 'qualified content';}});}
const documentImpl={createElement(name){assert.equal(name,'video');return new FakeVideo();}};

test('video runtime probe decodes a lesson and vertical short and loads protected learning derivatives',async()=>{
  const result=await runVideoRuntimeProbe({fetchImpl,documentImpl});
  assert.equal(result.passed,true);
  assert.equal(result.manifest?.videos,8);
  assert.equal(result.lesson?.decodedFrame,true);
  assert.equal(result.lesson?.width,1920);
  assert.equal(result.lesson?.height,1080);
  assert.equal(result.short?.decodedFrame,true);
  assert.equal(result.short?.width,1080);
  assert.equal(result.short?.height,1920);
  assert.equal(result.captions,true);
  assert.equal(result.transcript,true);
});

test('video runtime probe fails when protected manifest is unavailable',async()=>{
  const result=await runVideoRuntimeProbe({fetchImpl:async()=>({ok:false,status:401}),documentImpl});
  assert.equal(result.passed,false);
  assert.match(result.error,/Protected video manifest failed with 401/);
});
