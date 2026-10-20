import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto=webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const { createAccessToken }=await import('../workers/course-gate.js');
const { handleProgressRequest, sanitizeProgress, mergeProgress, progressInternals }=await import('../workers/progress-api.js');

function env(secret='progress-secret'){
  const store=new Map();
  return{
    store,ACCESS_SIGNING_SECRET:secret,
    COURSE_KV:{
      async get(key,options){const value=store.get(key)??null;if(value==null)return null;if(options?.type==='json')return typeof value==='string'?JSON.parse(value):value;return value;},
      async put(key,value){store.set(key,value);},
    },
  };
}
async function cookie(product='starter',secret='progress-secret',sessionId='cs_test_PROGRESS1'){
  const token=await createAccessToken({product,sessionId,now:Math.floor(Date.now()/1000)},secret);
  const name=product==='starter'?'tat_starter_access':`tat_course_${product.replace(/[^a-z0-9]+/gi,'_').toLowerCase()}`;
  return `${name}=${token}`;
}

test('progress sanitizer never stores workbook notes, final evidence, learner name or quiz-answer text',()=>{
  const clean=sanitizeProgress({
    completed:{0:true,1:false,999:true},quizScores:{0:2,1:3},challengeComplete:true,
    notes:{0:'PRIVATE WORKBOOK'},finalEvidence:'PRIVATE FINAL',learnerName:'PRIVATE NAME',quizAnswers:{0:{0:1}},
  });
  assert.deepEqual(clean,{version:1,completed:{0:true},quizScores:{0:2,1:3},challengeComplete:true});
  const serial=JSON.stringify(clean);
  assert.doesNotMatch(serial,/PRIVATE|notes|finalEvidence|learnerName|quizAnswers/);
});

test('progress merge is monotonic: passed modules, best quiz scores and completion cannot roll backwards',()=>{
  const merged=mergeProgress(
    {completed:{0:true,1:true},quizScores:{0:3,1:2},challengeComplete:true},
    {completed:{0:false,2:true},quizScores:{0:1,1:3,2:2},challengeComplete:false},
  );
  assert.deepEqual(merged.completed,{0:true,1:true,2:true});
  assert.deepEqual(merged.quizScores,{0:3,1:3,2:2});
  assert.equal(merged.challengeComplete,true);
});

test('progress endpoint rejects unauthorised access',async()=>{
  const response=await handleProgressRequest(new Request('https://example.com/api/course-progress/starter'),env(),'starter');
  assert.equal(response.status,401);
});

test('authorised progress PUT stores only sanitized metadata under a hashed session key',async()=>{
  const e=env();
  const request=new Request('https://example.com/api/course-progress/starter',{method:'PUT',headers:{cookie:await cookie(),'content-type':'application/json'},body:JSON.stringify({progress:{completed:{0:true},quizScores:{0:2},challengeComplete:false,notes:{0:'SECRET'},learnerName:'SECRET'}})});
  const response=await handleProgressRequest(request,e,'starter');
  assert.equal(response.status,200);
  const body=await response.json();
  assert.deepEqual(body.progress,{version:1,completed:{0:true},quizScores:{0:2},challengeComplete:false});
  assert.equal(e.store.size,1);
  const [key,value]=[...e.store.entries()][0];
  assert.match(key,/^progress:v1:starter:[a-f0-9]{64}$/);
  assert.doesNotMatch(key,/cs_test_PROGRESS1/);
  assert.doesNotMatch(String(value),/SECRET|notes|learnerName/);
});

test('authorised GET restores stored progress but no private workbook content',async()=>{
  const e=env();
  const put=new Request('https://example.com/api/course-progress/starter',{method:'PUT',headers:{cookie:await cookie(),'content-type':'application/json'},body:JSON.stringify({progress:{completed:{0:true,1:true},quizScores:{0:3},challengeComplete:true}})});
  await handleProgressRequest(put,e,'starter');
  const get=new Request('https://example.com/api/course-progress/starter',{headers:{cookie:await cookie()}});
  const response=await handleProgressRequest(get,e,'starter');
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.schema,'trillionai-course-progress-v1');
  assert.deepEqual(body.progress.completed,{0:true,1:true});
  assert.equal(body.progress.challengeComplete,true);
  assert.equal('notes' in body.progress,false);
});

test('progress API rejects unknown courses',async()=>{
  const response=await handleProgressRequest(new Request('https://example.com/api/course-progress/not-real'),env(),'not-real');
  assert.equal(response.status,404);
  assert.deepEqual(await response.json(),{error:'unknown_course'});
});

test('progress API rejects oversized payloads before parsing them',async()=>{
  const e=env();
  const response=await handleProgressRequest(new Request('https://example.com/api/course-progress/starter',{
    method:'PUT',headers:{cookie:await cookie(),'content-type':'application/json','content-length':String(progressInternals.MAX_BODY_BYTES+1)},body:'{}',
  }),e,'starter');
  assert.equal(response.status,413);
  assert.deepEqual(await response.json(),{error:'payload_too_large'});
});
