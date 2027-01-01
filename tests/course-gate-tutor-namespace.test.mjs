import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto ||= webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const gate=await import('../workers/course-gate.js');

function envFor(path,body='probe'){
  return {
    ACCESS_SIGNING_SECRET:'test-secret',
    COURSE_KV:{
      async get(key){ return key===path?body:null; },
      async put(){},
    },
    ORIGIN:{async fetch(){return new Response('origin');}},
  };
}

test('all tutor namespace assets require Starter access by default',async()=>{
  for(const path of ['/platform/tutor/runtime-probe.html','/platform/tutor/webllm-runtime-probe.js','/platform/tutor/future-feature.js']){
    const response=await gate.default.fetch(new Request(`https://example.com${path}`),envFor(path));
    assert.equal(response.status,401,path);
  }
});

test('valid Starter cookie can load a newly added tutor asset',async()=>{
  const path='/platform/tutor/runtime-probe.html';
  const env=envFor(path,'runtime probe html');
  const token=await gate.createAccessToken({product:'starter',sessionId:'cs_test_TUTORPROBE'},env.ACCESS_SIGNING_SECRET);
  const response=await gate.default.fetch(new Request(`https://example.com${path}`,{headers:{cookie:`tat_starter_access=${token}`}}),env);
  assert.equal(response.status,200);
  assert.equal(await response.text(),'runtime probe html');
  assert.equal(response.headers.get('cache-control'),'private, no-store, max-age=0');
});
