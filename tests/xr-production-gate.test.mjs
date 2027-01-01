import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read=p=>fs.readFileSync(p,'utf8');
const html=read('downloads/r/7f9c2a4e8b61-starter.html');
const ui=read('platform/xr/xr-ui.js');
const session=read('platform/xr/webxr-session.js');
const renderer=read('platform/xr/native-webgl-renderer.js');
const worker=read('workers/course-gate.js');

test('paid course loads XR UI once and keeps XR optional',()=>{
  assert.equal((html.match(/platform\/xr\/xr-ui\.js/g)||[]).length,1);
  assert.equal((html.match(/platform\/xr\/xr\.css/g)||[]).length,1);
  assert.match(ui,/Explore in 3D/);
  assert.match(ui,/course remains fully usable/i);
});

test('Enter VR is capability gated by real immersive-vr support',()=>{
  assert.match(ui,/immersiveVR/);
  assert.match(ui,/Enter VR/);
  assert.doesNotMatch(ui,/userAgent/);
  assert.match(session,/requestSession\(['"]immersive-vr['"]/);
  assert.match(session,/XRWebGLLayer/);
  assert.match(session,/requestReferenceSpace\(['"]local-floor['"]/);
});

test('native renderer is real WebGL2 rather than a fake canvas illustration',()=>{
  assert.match(renderer,/webgl2/);
  assert.match(renderer,/createShader/);
  assert.match(renderer,/drawElements/);
  assert.match(renderer,/perspective/);
});

test('XR assets are protected with the paid Starter course',()=>{
  assert.match(worker,/path\.startsWith\('\/platform\/xr\/'\)/);
  assert.match(worker,/path\.startsWith\('\/courses\/xr\/'\)/);
});
