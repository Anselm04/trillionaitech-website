import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ui=fs.readFileSync('platform/video/video-ui.js','utf8');
const html=fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html','utf8');

test('course loads video UI but it only renders after a validated manifest is fetched',()=>{
  assert.match(html,/platform\/video\/video-ui\.js/);
  assert.match(ui,/ai-business-starter\/manifest\.json/);
  assert.match(ui,/if\s*\(!response\.ok\)\s*return/);
  assert.match(ui,/manifest\.videos\.length\s*!==\s*8/);
});

test('real player uses MP4 with captions and transcript rather than simulated animation',()=>{
  assert.match(ui,/<video/);
  assert.match(ui,/<track/);
  assert.match(ui,/captions/);
  assert.match(ui,/transcript/);
  assert.doesNotMatch(ui,/setInterval\(|fake video|simulated video/i);
});
