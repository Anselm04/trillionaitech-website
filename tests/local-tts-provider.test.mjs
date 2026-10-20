import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTTSProvider } from '../platform/voice/local-tts-provider.js';

function fakeRuntimeFactory({ fail=false } = {}) {
  let loads=0, prepares=0, stops=0, disposes=0;
  const runtime = {
    async prepare(){ prepares += 1; },
    async synthesize(text){ return { text, samples:new Float32Array([0,0.1,0]), sampleRate:24000 }; },
    async stop(){ stops += 1; },
    async dispose(){ disposes += 1; },
  };
  return {
    factory: async () => { loads += 1; if (fail) throw new Error('tts load failed'); return runtime; },
    stats:()=>({loads,prepares,stops,disposes}),
  };
}

function fakeOutput(){
  let plays=0, stops=0;
  return { async play(audio){ plays += 1; assert.ok(audio); }, async stop(){ stops += 1; }, stats:()=>({plays,stops}) };
}

test('loads TTS lazily once and plays generated audio', async () => {
  const fake=fakeRuntimeFactory(); const output=fakeOutput();
  const provider=createLocalTTSProvider({ runtimeFactory:fake.factory, audioOutput:output });
  assert.equal(fake.stats().loads,0);
  assert.equal(await provider.isAvailable(),true);
  await provider.speak('hello learner');
  await provider.speak('again');
  assert.equal(fake.stats().loads,1);
  assert.equal(output.stats().plays,2);
});

test('prepare warms local TTS without playing audio', async () => {
  const fake=fakeRuntimeFactory(); const output=fakeOutput();
  const provider=createLocalTTSProvider({ runtimeFactory:fake.factory, audioOutput:output });
  await provider.prepare();
  assert.deepEqual(fake.stats(),{loads:1,prepares:1,stops:0,disposes:0});
  assert.equal(output.stats().plays,0);
});

test('stop interrupts runtime and output, dispose cleans runtime', async () => {
  const fake=fakeRuntimeFactory(); const output=fakeOutput();
  const provider=createLocalTTSProvider({ runtimeFactory:fake.factory, audioOutput:output });
  await provider.isAvailable();
  await provider.stop();
  await provider.dispose();
  assert.deepEqual(fake.stats(),{loads:1,prepares:0,stops:1,disposes:1});
  assert.equal(output.stats().stops,2);
});

test('unavailable runtime fails honestly', async () => {
  const fake=fakeRuntimeFactory({fail:true});
  const provider=createLocalTTSProvider({ runtimeFactory:fake.factory, audioOutput:fakeOutput() });
  assert.equal(await provider.isAvailable(),false);
  await assert.rejects(()=>provider.speak('x'),/tts load failed/i);
});
