import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorController } from '../platform/tutor/tutor-controller.js';
import { createCourseGuideProvider } from '../platform/tutor/course-guide-provider.js';

const bundle = { title:'AI Business Starter Kit', chunks:[
  {id:'pricing',module:3,title:'Pricing',text:'Contribution equals price minus variable cost. Break-even uses fixed costs.',sourceLabel:'Module 4 — Pricing'},
  {id:'customer',module:0,title:'Customer',text:'Define one specific customer problem and outcome.',sourceLabel:'Module 1 — Customer'},
]};

function aiProvider({ available = true, fail = false, answer = 'grounded answer' } = {}) {
  let checks = 0;
  let requests = [];
  let cancels = 0;
  return {
    kind:'ai',
    async isAvailable(){ checks += 1; return available; },
    async stream(request, handlers = {}) { requests.push(request); if (fail) throw new Error('provider failed'); handlers.onToken?.(answer); handlers.onComplete?.(answer); return answer; },
    async cancel(){ cancels += 1; },
    async dispose(){},
    stats(){ return { checks, requests, cancels }; }
  };
}

test('retrieves grounded context before invoking AI provider', async () => {
  const provider = aiProvider();
  const controller = createTutorController({ bundle, provider, fallbackProvider:createCourseGuideProvider(), learnerState:{moduleIndex:3} });
  const result = await controller.ask('How do I calculate contribution?');
  assert.equal(result.kind, 'ai');
  assert.match(provider.stats().requests[0].context, /Module 4 — Pricing/);
  assert.ok(result.sources.some(s => /Module 4/.test(s.sourceLabel)));
});

test('provider failure falls back to deterministic course guide', async () => {
  const controller = createTutorController({ bundle, provider:aiProvider({fail:true}), fallbackProvider:createCourseGuideProvider() });
  const result = await controller.ask('Explain pricing');
  assert.equal(result.kind, 'course-guide');
  assert.match(result.answer, /Module 4|pricing/i);
});

test('empty model answer fails closed to deterministic course guide', async () => {
  const controller = createTutorController({ bundle, provider:aiProvider({answer:''}), fallbackProvider:createCourseGuideProvider() });
  const result = await controller.ask('Explain pricing');
  assert.equal(result.kind, 'course-guide');
  assert.match(result.answer, /Module 4|pricing/i);
});

test('unsupported local AI uses course guide and availability is checked only once', async () => {
  const provider = aiProvider({available:false});
  const controller = createTutorController({ bundle, provider, fallbackProvider:createCourseGuideProvider() });
  assert.equal((await controller.ask('pricing')).kind, 'course-guide');
  assert.equal((await controller.ask('customer')).kind, 'course-guide');
  assert.equal(provider.stats().checks, 1);
});

test('long questions are deterministically trimmed before provider invocation', async () => {
  const provider = aiProvider();
  const controller = createTutorController({ bundle, provider, fallbackProvider:createCourseGuideProvider() });
  await controller.ask('pricing ' + 'x'.repeat(9000));
  assert.ok(provider.stats().requests[0].question.length <= 4000);
});

test('cancel reaches active provider', async () => {
  const provider = aiProvider();
  const controller = createTutorController({ bundle, provider, fallbackProvider:createCourseGuideProvider() });
  await controller.cancel();
  assert.equal(provider.stats().cancels, 1);
});
