import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { publicProgress, mergeRemoteIntoLocal, startStarterProgressSync } from '../platform/progress/progress-sync.js';

const source=fs.readFileSync('platform/progress/progress-sync.js','utf8');
const html=fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html','utf8');

test('progress client sends only earned completion metadata',()=>{
  const progress=publicProgress({
    completed:{0:true},quizScores:{0:2},challengeComplete:true,
    notes:{0:'PRIVATE'},finalEvidence:'PRIVATE',learnerName:'PRIVATE',quizAnswers:{0:{0:1}},
  });
  assert.deepEqual(progress,{version:1,completed:{0:true},quizScores:{0:2},challengeComplete:true});
  assert.doesNotMatch(JSON.stringify(progress),/PRIVATE|notes|finalEvidence|learnerName|quizAnswers/);
});

test('remote progress hydration preserves local private learner work',()=>{
  const local={completed:{0:true},quizScores:{0:2},notes:{0:'my private workbook'},finalEvidence:'my private final',learnerName:'Learner',quizAnswers:{0:{0:1}},challengeComplete:false};
  const merged=mergeRemoteIntoLocal(local,{completed:{1:true},quizScores:{0:3,1:2},challengeComplete:true});
  assert.equal(merged.notes[0],'my private workbook');
  assert.equal(merged.finalEvidence,'my private final');
  assert.equal(merged.learnerName,'Learner');
  assert.deepEqual(merged.quizAnswers,{0:{0:1}});
  assert.deepEqual(merged.completed,{0:true,1:true});
  assert.deepEqual(merged.quizScores,{0:3,1:2});
  assert.equal(merged.challengeComplete,true);
});

test('existing local progress uploads when server record is initially empty',async()=>{
  const originalFetch=globalThis.fetch;
  const storageValue={completed:{0:true},quizScores:{0:2},challengeComplete:false,notes:{0:'PRIVATE NOTE'}};
  const storage={value:JSON.stringify(storageValue),getItem(){return this.value;},setItem(_key,value){this.value=value;}};
  const sessionStorage={getItem(){return null;},setItem(){},removeItem(){}};
  const requests=[];
  globalThis.fetch=async(_url,options={})=>{
    requests.push({method:options.method||'GET',body:options.body||null});
    if(!options.method)return new Response(JSON.stringify({schema:'trillionai-course-progress-v1',product:'starter',progress:{version:1,completed:{},quizScores:{},challengeComplete:false},updatedAt:null}),{status:200,headers:{'content-type':'application/json'}});
    const sent=JSON.parse(options.body);
    return new Response(JSON.stringify({schema:'trillionai-course-progress-v1',product:'starter',progress:sent.progress,updatedAt:new Date().toISOString()}),{status:200,headers:{'content-type':'application/json'}});
  };
  try{
    const sync=await startStarterProgressSync({storage,sessionStorage});
    assert.ok(sync);
    await sync.syncNow();
    sync.stop();
    const put=requests.find(item=>item.method==='PUT');
    assert.ok(put,'existing local progress should be uploaded');
    assert.match(put.body,/"completed":\{"0":true\}/);
    assert.doesNotMatch(put.body,/PRIVATE NOTE|notes/);
  }finally{globalThis.fetch=originalFetch;}
});

test('Starter paid course loads the progress sync layer',()=>{
  assert.match(html,/platform\/progress\/progress-sync\.js/);
  assert.match(source,/\/api\/course-progress\/\$\{PRODUCT\}/);
});

test('privacy copy explicitly says workbook and name stay on device',()=>{
  assert.match(source,/Workbook writing and your name stay on this device/);
});
