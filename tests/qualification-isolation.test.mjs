import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/verify-qualification-isolation.mjs','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));

test('isolation verifier pins the dedicated staging Worker and KV namespace',()=>{
  assert.match(script,/trillion-ai-tech-qualification/);
  assert.match(script,/728843a9d24e4fd1a8c562cdd6122567/);
  assert.match(script,/f4b3aa745713455f81f7d0f8ab6d197e/);
  assert.match(script,/Qualification Worker is bound to production COURSE_KV/);
});

test('isolation verifier forbids production secrets origin and production routes',()=>{
  for(const forbidden of ['ORIGIN','STRIPE_WEBHOOK_SECRET','ACCESS_SIGNING_SECRET'])assert.match(script,new RegExp(forbidden));
  assert.match(script,/QUALIFICATION_SECRET/);
  assert.match(script,/attached\.length/);
  assert.match(script,/Qualification Worker has production zone routes/);
});

test('isolation verifier requires workers.dev only with previews disabled and public 404',()=>{
  assert.match(script,/subdomain\?\.enabled!==true/);
  assert.match(script,/previews_enabled!==false/);
  assert.match(script,/publicResponse\.status!==404/);
  assert.match(script,/publicBody\.trim\(\)!=='Not found'/);
});

test('isolation verifier emits structured evidence and has a package command',()=>{
  assert.match(script,/trillionai-qualification-isolation-v1/);
  assert.match(script,/passed:true/);
  assert.equal(pkg.scripts['verify:qualification-isolation'],'node scripts/verify-qualification-isolation.mjs');
});
