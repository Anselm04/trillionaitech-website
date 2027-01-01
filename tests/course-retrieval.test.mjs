import test from 'node:test';
import assert from 'node:assert/strict';
import { rankChunks, buildTutorContext } from '../platform/tutor/course-retrieval.js';

const bundle = {
  chunks: [
    {id:'customer',module:0,title:'Customer',text:'Define a specific customer and problem.',sourceLabel:'Module 1 — Customer'},
    {id:'pricing',module:3,title:'Pricing',text:'Contribution per sale equals price minus variable cost. Break-even uses fixed costs.',sourceLabel:'Module 4 — Pricing'},
    {id:'launch',module:6,title:'Launch',text:'Measure checkout starts purchases objections and behaviour.',sourceLabel:'Module 7 — Launch'},
  ]
};

test('pricing questions rank pricing evidence first', () => {
  const ranked = rankChunks(bundle, 'How do I calculate contribution and break-even?');
  assert.equal(ranked[0].id, 'pricing');
});

test('current module wins ties', () => {
  const tied = { chunks: [
    {id:'a',module:0,title:'Offer',text:'price test',sourceLabel:'A'},
    {id:'b',module:3,title:'Offer',text:'price test',sourceLabel:'B'},
  ]};
  assert.equal(rankChunks(tied, 'price test', { moduleIndex: 3 })[0].id, 'b');
});

test('empty query fails closed', () => {
  assert.deepEqual(rankChunks(bundle, '   '), []);
});

test('context includes source labels and respects maxChars', () => {
  const context = buildTutorContext({ chunks: bundle.chunks, learnerContext: 'module 4', maxChars: 180 });
  assert.ok(context.includes('Module 1 — Customer'));
  assert.ok(context.length <= 180);
});
