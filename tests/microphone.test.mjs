import test from 'node:test';
import assert from 'node:assert/strict';
import { createMicrophoneController } from '../platform/voice/microphone.js';

const expectedConstraints={audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false};

function fakeMediaDevices({ reject = false } = {}) {
  let calls = 0;
  let stopped = 0;
  const stream = { getTracks: () => [{ stop(){ stopped += 1; } }, { stop(){ stopped += 1; } }] };
  return {
    mediaDevices: { async getUserMedia(constraints){ calls += 1; assert.deepEqual(constraints,expectedConstraints); if (reject) throw new Error('denied'); return stream; } },
    stats: () => ({ calls, stopped, stream }),
  };
}

test('construction never requests microphone permission', () => {
  const fake = fakeMediaDevices();
  createMicrophoneController({ mediaDevices: fake.mediaDevices });
  assert.equal(fake.stats().calls, 0);
});

test('request obtains one echo-controlled stream and reuses it', async () => {
  const fake = fakeMediaDevices();
  const mic = createMicrophoneController({ mediaDevices: fake.mediaDevices });
  const first = await mic.request();
  const second = await mic.request();
  assert.equal(first, second);
  assert.equal(fake.stats().calls, 1);
});

test('stop closes every track and clears stream', async () => {
  const fake = fakeMediaDevices();
  const mic = createMicrophoneController({ mediaDevices: fake.mediaDevices });
  await mic.request();
  mic.stop();
  assert.equal(fake.stats().stopped, 2);
  assert.equal(mic.getStream(), null);
});

test('denied permission is recoverable by a later explicit request', async () => {
  let calls = 0;
  const stream = { getTracks: () => [] };
  const mediaDevices = { async getUserMedia(){ calls += 1; if (calls === 1) throw new Error('denied'); return stream; } };
  const mic = createMicrophoneController({ mediaDevices });
  await assert.rejects(() => mic.request(), /denied/);
  assert.equal(await mic.request(), stream);
  assert.equal(calls, 2);
});
