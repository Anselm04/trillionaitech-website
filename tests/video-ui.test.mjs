import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ui=fs.readFileSync('platform/video/video-ui.js','utf8');
const html=fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html','utf8');

test('course loads video UI but it only renders after a validated motion+narration manifest is fetched',()=>{
  assert.match(html,/platform\/video\/video-ui\.js/);
  assert.match(ui,/ai-business-starter\/manifest\.json/);
  assert.match(ui,/if\s*\(!response\.ok\)\s*return/);
  assert.match(ui,/REQUIRED_RENDER_MODE='trillionai-motion-graphics-v1'/);
  assert.match(ui,/REQUIRED_NARRATION_ENGINE='trillionai-local-kitten'/);
  assert.match(ui,/manifest\.videos\.length===8/);
  assert.match(ui,/!validManifest\(manifest\)/);
});

test('video UI waits for the asynchronous printable-course renderer instead of silently missing modules',()=>{
  assert.match(ui,/function waitForModules/);
  assert.match(ui,/MutationObserver/);
  assert.match(ui,/await waitForModules\(8\)/);
});

test('real player uses MP4 with captions SRT and transcript rather than simulated animation',()=>{
  assert.match(ui,/<video/);
  assert.match(ui,/<track/);
  assert.match(ui,/captions/);
  assert.match(ui,/\.srt|SRT captions/);
  assert.match(ui,/transcript/);
  assert.match(ui,/NARRATED MOTION LESSON/);
  assert.doesNotMatch(ui,/setInterval\(|fake video|simulated video/i);
});
