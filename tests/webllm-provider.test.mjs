import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebLLMProvider, DEFAULT_WEBLLM_MODEL, WEBLLM_ESM_URL, loadWebLLMManifest } from '../platform/tutor/webllm-provider.js';

const SELF_HOSTED_MANIFEST = {
  selfHosted: true,
  engine: 'webllm',
  version: '0.2.86',
  model: {
    id: DEFAULT_WEBLLM_MODEL,
    baseUrl: `/vendor/webllm/0.2.86/models/${DEFAULT_WEBLLM_MODEL}`,
    modelLibUrl: '/vendor/webllm/0.2.86/model-libs/smollm2-135m.wasm',
    vramRequiredMB: 359.69,
    lowResource: true,
    requiredFeatures: ['shader-f16'],
    overrides: { context_window_size: 4096 },
  },
};

function manifestFetch(manifest = SELF_HOSTED_MANIFEST, ok = true) {
  return async () => ({ ok, status: ok ? 200 : 404, async json() { return manifest; } });
}

function fakeEngineFactory({ fail = false } = {}) {
  let loads = 0;
  let disposed = 0;
  let interrupted = 0;
  let lastOptions = null;
  const engine = {
    chat: { completions: { create: async () => (async function* () {
      yield { choices: [{ delta: { content: 'Hello ' } }] };
      yield { choices: [{ delta: { content: 'learner' } }] };
    })() } },
    interruptGenerate() { interrupted += 1; },
    async unload() { disposed += 1; },
  };
  return {
    factory: async (_modelId, options) => { loads += 1; lastOptions = options; if (fail) throw new Error('load failed'); return engine; },
    stats: () => ({ loads, disposed, interrupted, lastOptions }),
  };
}

test('uses one lazy self-hosted model load and streams tokens', async () => {
  const fake = fakeEngineFactory();
  const provider = createWebLLMProvider({ engineFactory: fake.factory, fetchImpl: manifestFetch() });
  assert.equal(await provider.isAvailable(), true);
  const tokens = [];
  await provider.stream({ question: 'Hi', context: 'SOURCE: Module 1' }, { onToken: token => tokens.push(token) });
  await provider.stream({ question: 'Again', context: 'SOURCE: Module 1' }, { onToken() {} });
  assert.equal(tokens.join(''), 'Hello learner');
  assert.equal(fake.stats().loads, 1);
  assert.equal(provider.modelId, DEFAULT_WEBLLM_MODEL);
  assert.equal(fake.stats().lastOptions.appConfig.model_list[0].model, SELF_HOSTED_MANIFEST.model.baseUrl);
  assert.equal(fake.stats().lastOptions.appConfig.model_list[0].model_lib, SELF_HOSTED_MANIFEST.model.modelLibUrl);
});

test('provider never depends on a third-party runtime CDN', () => {
  assert.equal(WEBLLM_ESM_URL, '/vendor/webllm/0.2.86/webllm.js');
  assert.doesNotMatch(WEBLLM_ESM_URL, /^https?:/);
});

test('manifest rejects non-self-hosted model paths', async () => {
  await assert.rejects(() => loadWebLLMManifest({ fetchImpl: manifestFetch({
    ...SELF_HOSTED_MANIFEST,
    model: { ...SELF_HOSTED_MANIFEST.model, baseUrl: 'https://huggingface.co/mlc-ai/model' },
  }) }), /invalid/i);
});

test('missing self-hosted manifest makes provider unavailable without reaching model engine', async () => {
  const fake = fakeEngineFactory();
  const provider = createWebLLMProvider({ engineFactory: fake.factory, fetchImpl: manifestFetch(null, false) });
  assert.equal(await provider.isAvailable(), false);
  assert.equal(fake.stats().loads, 0);
});

test('initialization failure makes provider unavailable without throwing from availability check', async () => {
  const fake = fakeEngineFactory({ fail: true });
  const provider = createWebLLMProvider({ engineFactory: fake.factory, fetchImpl: manifestFetch() });
  assert.equal(await provider.isAvailable(), false);
  await assert.rejects(() => provider.stream({ question: 'Hi', context: '' }, {}), /load failed|unavailable/i);
});

test('cancel interrupts active generation and dispose unloads engine', async () => {
  const fake = fakeEngineFactory();
  const provider = createWebLLMProvider({ engineFactory: fake.factory, fetchImpl: manifestFetch() });
  await provider.isAvailable();
  await provider.cancel();
  await provider.dispose();
  assert.equal(fake.stats().interrupted, 1);
  assert.equal(fake.stats().disposed, 1);
});
