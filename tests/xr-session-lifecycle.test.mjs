import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWebXRSession } from '../platform/xr/webxr-session.js';

function renderer() {
  return {
    gl: {
      FRAMEBUFFER:1,COLOR_BUFFER_BIT:2,DEPTH_BUFFER_BIT:4,
      async makeXRCompatible(){},bindFramebuffer(){},clear(){},
    },
    renderWithMatrices(){},focus(){},
  };
}

test('failed XR reference-space setup closes the immersive session and clears state', async () => {
  let ended=0;
  const fakeSession={
    renderState:{},
    updateRenderState(){},
    async requestReferenceSpace(){throw new Error('reference space unavailable');},
    addEventListener(){},
    requestAnimationFrame(){},
    async end(){ended+=1;},
  };
  const navigator={xr:{async isSessionSupported(){return true;},async requestSession(){return fakeSession;}}};
  const previous=globalThis.XRWebGLLayer;
  globalThis.XRWebGLLayer=class {constructor(){this.framebuffer={};}getViewport(){return{x:0,y:0,width:1,height:1};}};
  const xr=createWebXRSession({navigator,renderer:renderer(),scene:{objects:[]}});
  await assert.rejects(()=>xr.start(),/reference space unavailable/);
  assert.equal(ended,1);
  assert.equal(xr.getSession(),null);
  if(previous===undefined)delete globalThis.XRWebGLLayer;else globalThis.XRWebGLLayer=previous;
});

test('XR runtime disposal waits for headset session shutdown before renderer disposal',()=>{
  const source=fs.readFileSync('platform/xr/xr-runtime.js','utf8');
  assert.match(source,/async dispose\(\)/);
  const dispose=source.indexOf('async dispose()');
  const end=source.indexOf('await immersive.end()',dispose);
  const rendererDispose=source.indexOf('renderer.dispose()',dispose);
  assert.ok(dispose>=0&&end>dispose&&rendererDispose>end);
  assert.match(source,/state==='ended'&&!closing&&!disposed&&exploring/);
});
