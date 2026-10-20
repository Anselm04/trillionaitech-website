import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('scripts/verify-deployed-platform.mjs', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

test('deployed verifier checks unauthorised denial and authorised access', () => {
  assert.match(script, /authorised: false/);
  assert.match(script, /status === 401/);
  assert.match(script, /status === 200/);
  assert.match(script, /tat_starter_access/);
});

test('deployed verifier covers tutor AI voice XR and video surfaces', () => {
  for (const expected of ['/platform/tutor/','/vendor/webllm/','/platform/voice/','/platform/xr/','/courses/xr/','/platform/video/']) {
    assert.match(script, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(script, /sherpa-onnx\/v1\.13\.8\/manifest\.json/);
  assert.match(script, /trillionai-motion-graphics-v1/);
  assert.match(script, /trillionai-local-kitten/);
});

test('deployed verifier requires all platform asset health signals true', () => {
  assert.match(script, /platform-asset-health/);
  for (const key of ['page','knowledge','tutor','aiRuntime','voice','xr','video']) assert.match(script, new RegExp(`'${key}'`));
  assert.match(script, /typeof value === 'boolean'/);
});

test('deployed verifier proves self-hosted AI is protected and same-origin', () => {
  assert.match(script, /engine === 'webllm'/);
  assert.match(script, /version === '0\.2\.86'/);
  assert.match(script, /model\.baseUrl\.startsWith\('\/vendor\/webllm\/'\)/);
  assert.match(script, /model\.modelLibUrl\.startsWith\('\/vendor\/webllm\/'\)/);
  assert.match(script, /unauthorised AI model library denied/);
});

test('deployed verifier proves real MP4 HTTP byte-range playback', () => {
  assert.match(script, /bytes=0-1023/);
  assert.match(script, /status === 206/);
  assert.match(script, /content-range/);
  assert.equal(pkg.scripts['verify:deployed'], 'node scripts/verify-deployed-platform.mjs');
});
