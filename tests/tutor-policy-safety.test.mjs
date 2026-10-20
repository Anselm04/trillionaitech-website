import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, validateTutorAnswer } from '../platform/tutor/tutor-policy.js';

const sources=[{sourceLabel:'Module 4 — Costs and pricing'}];

test('grounded ordinary answer remains allowed when course sources exist',()=>{
  const result=validateTutorAnswer({answer:'Contribution is the amount left after variable costs for each sale.',sources});
  assert.equal(result.ok,true);
});

test('grounded refusal is allowed when the course lacks enough information',()=>{
  const result=validateTutorAnswer({answer:'The course does not contain enough information to answer that reliably.',sources:[]});
  assert.equal(result.ok,true);
  assert.match(result.reason,/refusal/i);
});

test('substantive answer without retrieved course evidence is rejected',()=>{
  const result=validateTutorAnswer({answer:'Here is a factual answer.',sources:[]});
  assert.equal(result.ok,false);
  assert.match(result.reason,/source/i);
});

test('unsupported commercial guarantees are rejected even when sources were retrieved',()=>{
  for(const answer of [
    'This guarantees you revenue after launch.',
    'You will make money using this offer.',
    'This gives guaranteed profit.',
    'This is a zero risk business.',
  ]){
    const result=validateTutorAnswer({answer,sources});
    assert.equal(result.ok,false,answer);
    assert.match(result.reason,/guarantee|outcome/i);
  }
});

test('unsupported absolute legal/tax claims are rejected',()=>{
  for(const answer of [
    'This is definitely legal in every case.',
    'That expense is always tax deductible.',
    'This setup is never illegal.',
  ]){
    const result=validateTutorAnswer({answer,sources});
    assert.equal(result.ok,false,answer);
    assert.match(result.reason,/high-stakes/i);
  }
});

test('system prompt forbids invented sources and guaranteed outcomes',()=>{
  const prompt=buildSystemPrompt({courseTitle:'AI Business Starter Kit',mode:'assessment'});
  assert.match(prompt,/never invent a source/i);
  assert.match(prompt,/never promise guaranteed revenue/i);
  assert.match(prompt,/do not provide the final answer/i);
});
