import test from 'node:test';
import assert from 'node:assert/strict';
import { createVADProvider } from '../platform/voice/vad-provider.js';

function fakeAudioContext(samples) {
  let index = 0;
  const analyser = {
    fftSize: 32,
    getFloatTimeDomainData(buffer) {
      const level = samples[Math.min(index++, samples.length - 1)] ?? 0;
      buffer.fill(level);
    },
    disconnect() {},
  };
  const source = { connect(){}, disconnect(){} };
  return {
    createMediaStreamSource(){ return source; },
    createAnalyser(){ return analyser; },
    async close(){},
  };
}

test('emits speech start and end from deterministic energy samples', async () => {
  const events=[];
  const timers=[];
  const provider = createVADProvider({
    audioContextFactory: () => fakeAudioContext([0,0.2,0.2,0,0,0]),
    threshold:0.1,
    silenceMs:20,
    intervalMs:10,
    setIntervalFn(fn){ timers.push(fn); return timers.length; },
    clearIntervalFn(){},
    nowFn: (() => { let n=0; return () => (n+=10); })(),
  });
  await provider.start({}, { onSpeechStart:()=>events.push('start'), onSpeechEnd:()=>events.push('end') });
  for (let i=0;i<6;i++) timers[0]();
  assert.deepEqual(events,['start','end']);
});

test('stop is safe before and after start', async () => {
  const provider = createVADProvider({ audioContextFactory:()=>fakeAudioContext([0]) });
  await provider.stop();
  await provider.start({},{});
  await provider.stop();
  assert.equal(await provider.isAvailable(), true);
});
