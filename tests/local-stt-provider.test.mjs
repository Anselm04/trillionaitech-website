import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalSTTProvider } from '../platform/voice/local-stt-provider.js';

function fakeRuntimeFactory({ fail = false } = {}) {
  let loads = 0, prepares = 0, stops = 0, disposes = 0;
  const runtime = {
    async prepare(){ prepares += 1; },
    async start(_stream, handlers = {}) {
      handlers.onPartial?.('hello');
      handlers.onFinal?.('hello world');
    },
    async stop(){ stops += 1; },
    async dispose(){ disposes += 1; },
  };
  return {
    factory: async () => { loads += 1; if (fail) throw new Error('stt load failed'); return runtime; },
    stats: () => ({ loads, prepares, stops, disposes }),
  };
}

test('loads local STT lazily once and emits partial/final transcripts', async () => {
  const fake = fakeRuntimeFactory();
  const provider = createLocalSTTProvider({ runtimeFactory: fake.factory, modelConfig:{ id:'local-test' } });
  assert.equal(fake.stats().loads, 0);
  assert.equal(await provider.isAvailable(), true);
  const events=[];
  await provider.start({}, { onPartial:t=>events.push(['partial',t]), onFinal:t=>events.push(['final',t]) });
  await provider.start({}, {});
  assert.equal(fake.stats().loads, 1);
  assert.deepEqual(events, [['partial','hello'],['final','hello world']]);
});

test('prepare warms the real local runtime without starting capture', async () => {
  const fake = fakeRuntimeFactory();
  const provider = createLocalSTTProvider({ runtimeFactory: fake.factory });
  await provider.prepare();
  assert.deepEqual(fake.stats(), { loads:1, prepares:1, stops:0, disposes:0 });
});

test('stop and dispose reach runtime', async () => {
  const fake = fakeRuntimeFactory();
  const provider = createLocalSTTProvider({ runtimeFactory: fake.factory });
  await provider.isAvailable();
  await provider.stop();
  await provider.dispose();
  assert.deepEqual(fake.stats(), { loads:1, prepares:0, stops:1, disposes:1 });
});

test('initialization failure reports unavailable', async () => {
  const fake = fakeRuntimeFactory({ fail:true });
  const provider = createLocalSTTProvider({ runtimeFactory: fake.factory });
  assert.equal(await provider.isAvailable(), false);
  await assert.rejects(() => provider.start({},{}), /stt load failed/i);
});
