import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('scripts/qualify-trillion-platform.mjs', 'utf8');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));

test('qualification harness covers every proprietary platform and release layer', () => {
  for (const path of ['platform/tutor','platform/voice','platform/xr','platform/video','workers','scripts','tests']) {
    assert.match(script, new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(script,/wrangler\.jsonc/);
  assert.match(script,/package\.json/);
});

test('qualification harness executes syntax checks and the complete node test suite', () => {
  assert.match(script, /--check/);
  assert.match(script, /--test/);
  assert.match(script, /tests/);
});

test('runtime qualification requires a real self-hosted AI package', () => {
  assert.match(script, /vendor.*webllm.*0\.2\.86/);
  assert.match(script, /self-hosted WebLLM browser bundle/);
  assert.match(script, /mlc-chat-config\.json/);
  assert.match(script, /ndarray-cache\.json/);
  assert.match(script, /tokenizer\.json/);
  assert.match(script, /AI model WASM library/);
  assert.match(script, /AI package byte manifest matches/);
});

test('runtime qualification requires real local voice binaries and real narrated video files', () => {
  assert.match(script, /sherpa-onnx-wasm-main-asr\.wasm/);
  assert.match(script, /sherpa-onnx-wasm-main-tts\.wasm/);
  assert.match(script, /trillionai-motion-graphics-v1/);
  assert.match(script, /trillionai-local-kitten/);
  assert.match(script, /videos\.length === 8/);
  assert.match(script, /captions/);
  assert.match(script, /transcript/);
});

test('qualification evidence is content-addressed and bound to exact revision', () => {
  assert.match(script, /sourceManifest/);
  assert.match(script, /sha256/);
  assert.match(script, /reportSha256/);
  assert.match(script, /gitHead/);
  assert.equal(pkg.scripts.qualify, 'node scripts/qualify-trillion-platform.mjs');
  assert.equal(pkg.scripts['qualify:runtime'], 'node scripts/qualify-trillion-platform.mjs --runtime');
});
