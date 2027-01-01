import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ai=fs.readFileSync('scripts/verify-ai-runtime-browser.mjs','utf8');
const video=fs.readFileSync('scripts/verify-video-runtime-browser.mjs','utf8');

for(const [name,source] of [['AI',ai],['video',video]]){
  test(`${name} browser verifier supports isolated qualification header without weakening customer-cookie mode`,()=>{
    assert.match(source,/TRILLIONAI_QUALIFICATION_SECRET/);
    assert.match(source,/setExtraHTTPHeaders/);
    assert.match(source,/x-trillionai-qualification/);
    assert.match(source,/qualificationSecret\?'isolated-header':'customer-cookie'/);
    assert.match(source,/cookieValue/);
    assert.match(source,/cookies:/);
  });
}
