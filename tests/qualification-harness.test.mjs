import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('scripts/qualify-trillion-platform.mjs', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

test('qualification harness covers every proprietary platform layer', () => {
  for (const path of ['platform/tutor','platform/voice','platform/xr','platform/video','workers']) {
    assert.match(script, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
});

test('qualification harness executes syntax checks and the complete node test suite', () => {
  assert.match(script, /--check/);
  assert.match(script, /--test/);
  assert.match(script, /tests/);
});

test('runtime qualification requires real local voice binaries and real video manifest', () => {
  assert.match(script, /sherpa-onnx-wasm-main-asr\.wasm/);
  assert.match(script, /sherpa-onnx-wasm-main-tts\.wasm/);
  assert.match(script, /trillionai-motion-graphics-v1/);
  assert.match(script, /trillionai-local-kitten/);
  assert.match(script, /videos\.length === 8/);
});

test('qualification evidence is content-addressed with SHA-256', () => {
  assert.match(script, /sourceManifest/);
  assert.match(script, /sha256/);
  assert.match(script, /reportSha256/);
  assert.equal(pkg.scripts.qualify, 'node scripts/qualify-trillion-platform.mjs');
  assert.equal(pkg.scripts['qualify:runtime'], 'node scripts/qualify-trillion-platform.mjs --runtime');
});
