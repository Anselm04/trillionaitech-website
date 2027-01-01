import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { consult } from './consultant.ts';
import { createPlanner, loadPlanner } from './planner.ts';

const question={locale:'en',message:'I need a website for my business'} as const;
const website=consult(question);
const example='Start by testing a visitor requesting a quote. What would show that it worked?';

test('only planning topics reach generation and no personal text is included', async()=>{
  let runs=0;
  const augment=createPlanner(async (topic,groups)=>{
    runs++;
    assert.equal(topic,'website-development');
    assert.doesNotMatch(JSON.stringify(groups),/private|phone-number|visitor@example/);
    return example;
  });
  for(const message of ['How much is a website?', 'Where is my order?', 'AppForge', 'I need help with my download that failed',
      'Book me in', 'Can I cancel my appointment?', 'What time is my meeting?', 'No thanks','What is your email?']){
    const q={...question,message};
    const answer=consult(q);
    assert.deepEqual(await augment(answer,q),answer,message);
  }
  assert.equal(runs,0);
  assert.equal(website.context,'website-development');
  const enriched=await augment(website,{...question,message:'private phone-number visitor@example.invalid'});
  assert.equal(runs,1);
  assert.equal(enriched.action,'none');
  assert.equal(enriched.context,website.context);
  assert.equal(enriched.reply,website.reply+'\n\nLocal AI suggestion — '+example);
  assert.equal((await augment(website,{...question,locale:'es'})).reply.includes('un visitante que pide un presupuesto'),true);
});

test('untrusted replies, cross-topic text and provider failures cannot alter an answer', async()=>{
  for(const output of ['', 'You are booked!',example+' Visit a payment link', 'Start by testing a player retrying the first level. What would show that it worked?']){
    assert.deepEqual(await createPlanner(async()=>output)(website,question),website);
  }
  assert.deepEqual(await createPlanner(async()=>{throw Error('offline')})(website,question),website);
});

test('slow generation times out and the CPU stays reserved until the job ends',async()=>{
  let calls=0;
  const pending=Promise.withResolvers<string>();
  const run=createPlanner(async()=>{calls++;return pending.promise;},10);
  assert.deepEqual(await run(website,question),website);
  assert.deepEqual(await run(website,question),website);
  assert.equal(calls,1);
  pending.resolve(example);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match((await run(website,question)).reply,/Local AI suggestion/);
  assert.equal(calls,2);
});

test('model weights must be privately stored and verified before loading',async t=>{
  const root=mkdtempSync(join(tmpdir(),'planner-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const web=join(root,'web'), model=join(root,'model');
  mkdirSync(web);
  mkdirSync(join(model,'onnx'),{recursive:true});
  writeFileSync(join(model,'onnx/model_quantized.onnx'),'not a model');
  await assert.rejects(loadPlanner(web,web),/private/);
  await assert.rejects(loadPlanner(root,web),/private/);
  await assert.rejects(loadPlanner(model,web),/Unverified/);
});

test('customer booking verbs share the calendar project classification', async()=>{
  const message='Can you create a website where my customers can book?';
  const q={...question,message};
  const answer=consult(q);
  const run=createPlanner(async topic=>{
    assert.equal(topic,'appointment management for website-development');
    return 'Try simulating two customers requesting the last slot. What would show that it worked?';
  });
  assert.match((await run(answer,q)).reply,/last slot/);
});

test('a late result is discarded even when a synchronous CPU step delays the timer',async()=>{
  const run=createPlanner(async()=>{
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,20);
    return example;
  },5);
  assert.deepEqual(await run(website,question),website);
});
