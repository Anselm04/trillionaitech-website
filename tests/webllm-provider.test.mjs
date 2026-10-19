import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebLLMProvider, DEFAULT_WEBLLM_MODEL } from '../platform/tutor/webllm-provider.js';

function fakeEngineFactory({ fail = false } = {}) {
  let loads = 0;
  let disposed = 0;
  let interrupted = 0;
  const engine = {
    chat: { completions: { create: async () => (async function* () {
      yield { choices: [{ delta: { content: 'Hello ' } }] };
      yield { choices: [{ delta: { content: 'learner' } }] };
    })() } },
    interruptGenerate() { interrupted += 1; },
    async unload() { disposed += 1; },
  };
  return {
    factory: async (_modelId, _options) => { loads += 1; if (fail) throw new Error('load failed'); return engine; },
    stats: () => ({ loads, disposed, interrupted }),
  };
}

test('uses one lazy model load and streams tokens', async () => {
  const fake = fakeEngineFactory();
  const provider = createWebLLMProvider({ engineFactory: fake.factory });
  assert.equal(await provider.isAvailable(), true);
  const tokens = [];
  await provider.stream({ question: 'Hi', context: 'SOURCE: Module 1' }, { onToken: token => tokens.push(token) });
  await provider.stream({ question: 'Again', context: 'SOURCE: Module 1' }, { onToken() {} });
  assert.equal(tokens.join(''), 'Hello learner');
  assert.equal(fake.stats().loads, 1);
  assert.equal(provider.modelId, DEFAULT_WEBLLM_MODEL);
});

test('initialization failure makes provider unavailable without throwing from availability check', async () => {
  const fake = fakeEngineFactory({ fail: true });
  const provider = createWebLLMProvider({ engineFactory: fake.factory });
  assert.equal(await provider.isAvailable(), false);
  await assert.rejects(() => provider.stream({ question: 'Hi', context: '' }, {}), /load failed|unavailable/i);
});

test('cancel interrupts active generation and dispose unloads engine', async () => {
  const fake = fakeEngineFactory();
  const provider = createWebLLMProvider({ engineFactory: fake.factory });
  await provider.isAvailable();
  await provider.cancel();
  await provider.dispose();
  assert.equal(fake.stats().interrupted, 1);
  assert.equal(fake.stats().disposed, 1);
});
