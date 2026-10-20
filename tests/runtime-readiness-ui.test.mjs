import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clearRuntimeReadinessCache, emptyRuntimeReadiness, getRuntimeReadiness } from '../platform/runtime-readiness.js';

const tutor=fs.readFileSync('platform/tutor/tutor-ui.js','utf8');
const voice=fs.readFileSync('platform/voice/voice-ui.js','utf8');
const xr=fs.readFileSync('platform/xr/xr-ui.js','utf8');
const video=fs.readFileSync('platform/video/video-ui.js','utf8');

test('browser runtime readiness fails closed when health endpoint is unavailable',async()=>{
  clearRuntimeReadinessCache();
  const readiness=await getRuntimeReadiness({force:true,fetchImpl:async()=>({ok:false,status:503})});
  assert.deepEqual(readiness,emptyRuntimeReadiness());
});

test('browser runtime readiness accepts only the v2 server health contract',async()=>{
  clearRuntimeReadinessCache();
  const good=await getRuntimeReadiness({force:true,fetchImpl:async()=>({ok:true,async json(){return{schema:'trillionai-platform-asset-health-v2',assetReadiness:{page:true,knowledge:true,tutor:true,aiRuntime:true,voice:true,xr:true,video:true,unexpected:true}};}})});
  assert.deepEqual(good,{page:true,knowledge:true,tutor:true,aiRuntime:true,voice:true,xr:true,video:true});
  clearRuntimeReadinessCache();
  const stale=await getRuntimeReadiness({force:true,fetchImpl:async()=>({ok:true,async json(){return{schema:'trillionai-platform-asset-health-v1',assetReadiness:{aiRuntime:true,voice:true,xr:true,video:true}};}})});
  assert.deepEqual(stale,emptyRuntimeReadiness());
});

test('tutor advertises Local AI only when device and deployed AI runtime are ready',()=>{
  assert.match(tutor,/getRuntimeReadiness/);
  assert.match(tutor,/deviceAiCapable && readiness\.aiRuntime === true/);
  assert.match(tutor,/Local AI is not published as ready on this release/);
  assert.match(tutor,/runtimeReadiness: readiness/);
});

test('voice and XR controls remain absent until their published readiness signals are true',()=>{
  assert.match(voice,/bridge\.runtimeReadiness\?\.voice !== true/);
  assert.match(xr,/bridge\.runtimeReadiness\?\.xr!==true/);
});

test('video remains fail closed behind its manifest-last publication rule',()=>{
  assert.match(video,/\/courses\/video\/ai-business-starter\/manifest\.json/);
  assert.match(video,/if\(!response\.ok\)return/);
  assert.match(video,/trillionai-motion-graphics-v1/);
  assert.match(video,/trillionai-local-kitten/);
});
