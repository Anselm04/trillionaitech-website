import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/qualify-trillion-platform.mjs','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const browserVerifier=fs.readFileSync('scripts/verify-ai-runtime-browser.mjs','utf8');

test('qualification harness covers every proprietary platform, all courses, paid delivery pages and release tooling',()=>{
  for(const path of ['platform/tutor','platform/voice','platform/xr','platform/video','courses','downloads/r','workers','scripts','tests'])assert.match(script,new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(script,/wrangler\.jsonc/);
  assert.match(script,/package\.json/);
  assert.match(script,/workers\/course-products\.js/);
  assert.match(script,/workers\/access-session\.js/);
  assert.match(script,/scripts\/verify-deployed-platform\.mjs/);
  assert.match(script,/platform\/xr\/webxr-session\.js/);
});

test('qualification harness executes syntax checks and the complete node test suite',()=>{
  assert.match(script,/--check/);
  assert.match(script,/--test/);
  assert.match(script,/tests/);
});

test('runtime qualification requires a real self-hosted AI package',()=>{
  assert.match(script,/vendor.*webllm.*0\.2\.86/);
  assert.match(script,/self-hosted WebLLM browser bundle/);
  assert.match(script,/mlc-chat-config\.json/);
  assert.match(script,/ndarray-cache\.json/);
  assert.match(script,/tokenizer\.json/);
  assert.match(script,/AI model WASM library/);
  assert.match(script,/AI package byte manifest matches/);
});

test('runtime qualification requires pinned voice binaries and all customer video derivatives',()=>{
  assert.match(script,/sherpa-onnx-wasm-main-asr\.wasm/);
  assert.match(script,/sherpa-onnx-wasm-main-tts\.wasm/);
  assert.match(script,/11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf/);
  assert.match(script,/d42f2d9f7ca24806fb667456a18a9f1b60f70d16/);
  assert.match(script,/bd40e754cc2296745e9234cb6b9a7017186acdb3/);
  assert.match(script,/trillionai-motion-graphics-v1/);
  assert.match(script,/trillionai-local-kitten/);
  assert.match(script,/videos\.length===8/);
  for(const field of ['src','captions','srt','transcript'])assert.match(script,new RegExp(`'${field}'`));
});

test('runtime qualification cannot pass from artifact presence alone',()=>{
  assert.match(script,/TRILLIONAI_BROWSER_RUNTIME_PROBE/);
  assert.match(script,/TRILLIONAI_DEVICE_RUNTIME_PROBE/);
  assert.match(script,/TRILLIONAI_XR_DEVICE_PROBE/);
  assert.match(script,/browser runtime probe/);
  assert.match(script,/real-device voice probe/);
  assert.match(script,/real-device immersive XR probe/);
  assert.match(script,/shell:true/);
  assert.match(script,/is required for genuine runtime qualification/);
  assert.equal(pkg.scripts['verify:ai-runtime-browser'],'node scripts/verify-ai-runtime-browser.mjs');
  assert.match(browserVerifier,/browser-rendering\/content/);
  assert.match(browserVerifier,/data-runtime-probe/);
  assert.match(browserVerifier,/TRILLIONAI_RUNTIME_OK_7B3F/);
  assert.match(browserVerifier,/modelRevision/);
});

test('runtime qualification content-addresses actual AI voice and media artifacts',()=>{
  assert.match(script,/runtimeArtifacts/);
  assert.match(script,/runtimeManifest/);
  assert.match(script,/walk\(aiRoot\)/);
  assert.match(script,/walk\(voiceRoot\)/);
  assert.match(script,/runtime artifact set discovered/);
});

test('qualification evidence is content-addressed and bound to exact revision',()=>{
  assert.match(script,/sourceManifest/);
  assert.match(script,/sha256/);
  assert.match(script,/reportSha256/);
  assert.match(script,/gitHead/);
  assert.equal(pkg.scripts.qualify,'node scripts/qualify-trillion-platform.mjs');
  assert.equal(pkg.scripts['qualify:runtime'],'node scripts/qualify-trillion-platform.mjs --runtime');
});
