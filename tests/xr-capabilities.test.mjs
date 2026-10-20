import test from 'node:test';
import assert from 'node:assert/strict';
import { detectXRCapabilities } from '../platform/xr/xr-capabilities.js';

test('reports 3D and immersive XR independently', async () => {
  const canvas = { getContext(name){ return name === 'webgl2' ? {} : null; } };
  const navigator = { xr: { async isSessionSupported(mode){ return mode === 'immersive-vr'; } } };
  const matchMedia = () => ({ matches:true });
  const caps = await detectXRCapabilities({ canvasFactory:()=>canvas, navigator, matchMedia });
  assert.equal(caps.webgl2,true);
  assert.equal(caps.immersiveVR,true);
  assert.equal(caps.reducedMotion,true);
});

test('never treats missing WebXR as immersive support', async () => {
  const caps = await detectXRCapabilities({ canvasFactory:()=>({getContext:()=>({})}), navigator:{}, matchMedia:()=>({matches:false}) });
  assert.equal(caps.webgl2,true);
  assert.equal(caps.immersiveVR,false);
});

test('WebXR errors fail closed', async () => {
  const navigator={xr:{async isSessionSupported(){throw new Error('blocked');}}};
  const caps=await detectXRCapabilities({canvasFactory:()=>({getContext:()=>({})}),navigator,matchMedia:()=>({matches:false})});
  assert.equal(caps.immersiveVR,false);
});
