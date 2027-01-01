import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/verify-deployed-platform.mjs','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));

test('deployed verifier checks unauthorised denial and authorised access',()=>{
  assert.match(script,/status===401/);
  assert.match(script,/status===200/);
  assert.match(script,/productCookieName/);
  assert.match(script,/tat_starter_access|TRILLIONAI_COURSE_COOKIE/);
});

test('deployed verifier covers every commercial product and no-charge session handoff',()=>{
  assert.match(script,/COURSE_PRODUCTS/);
  assert.match(script,/TRILLIONAI_PRODUCT_SESSION_IDS_JSON/);
  assert.match(script,/session handoff redirects/);
  assert.match(script,/session handoff mints/);
  assert.match(script,/bundle handoff mints/);
  assert.match(script,/encodeURIComponent\(sessionId\)/);
  assert.match(script,/headers\.get\('set-cookie'\)/);
});

test('deployed verifier supports product-specific signed cookies',()=>{
  assert.match(script,/TRILLIONAI_PRODUCT_COOKIES_JSON/);
  assert.match(script,/cookieHeader\(product\.id,cookie\)/);
  assert.match(script,/for\(const asset of product\.assets\)/);
});

test('deployed verifier covers protected tutor voice XR and video probes',()=>{
  for(const expected of ['/platform/tutor/runtime-probe.html','/vendor/webllm/','/platform/voice/runtime-probe.html','/platform/xr/runtime-probe.html','/courses/xr/','/platform/video/runtime-probe.html'])assert.match(script,new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(script,/sherpa-onnx\/v1\.13\.8\/manifest\.json/);
  assert.match(script,/trillionai-motion-graphics-v1/);
  assert.match(script,/trillionai-local-kitten/);
});

test('deployed verifier requires provenance-bound platform asset health v2',()=>{
  assert.match(script,/platform-asset-health/);
  assert.match(script,/trillionai-platform-asset-health-v2/);
  for(const key of ['page','knowledge','tutor','aiRuntime','voice','xr','video'])assert.match(script,new RegExp(`'${key}'`));
  assert.match(script,/typeof value==='boolean'/);
});

test('deployed verifier proves exact self-hosted AI and voice provenance',()=>{
  assert.match(script,/38f1bf9c80b1c005775c9308303530a6aaa87f09/);
  assert.match(script,/11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf/);
  assert.match(script,/d42f2d9f7ca24806fb667456a18a9f1b60f70d16/);
  assert.match(script,/bd40e754cc2296745e9234cb6b9a7017186acdb3/);
  assert.match(script,/modelRevision===EXPECTED_AI_REVISION/);
  assert.match(script,/engineCommit===EXPECTED_SHERPA_COMMIT/);
  assert.match(script,/asrModelRevision===EXPECTED_ASR_REVISION/);
  assert.match(script,/ttsModelRevision===EXPECTED_TTS_REVISION/);
  assert.match(script,/model\.baseUrl\.startsWith\('\/vendor\/webllm\/'\)/);
  assert.match(script,/model\.modelLibUrl\.startsWith\('\/vendor\/webllm\/'\)/);
  assert.match(script,/unauthorised AI model library denied/);
});

test('deployed verifier proves real MP4 HTTP byte-range playback',()=>{
  assert.match(script,/bytes=0-1023/);
  assert.match(script,/status===206/);
  assert.match(script,/content-range/);
  assert.equal(pkg.scripts['verify:deployed'],'node scripts/verify-deployed-platform.mjs');
});
