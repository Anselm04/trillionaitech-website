import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechQueue } from '../platform/voice/speech-queue.js';

function fakeSpeech() {
  const spoken=[]; let stops=0;
  return {
    async speak(text){ spoken.push(text); },
    async stop(){ stops += 1; },
    stats(){ return {spoken,stops}; },
  };
}

test('speaks completed sentences before answer stream finishes', async () => {
  const speech=fakeSpeech(); const starts=[];
  const queue=createSpeechQueue({speech,onSpeaking:text=>starts.push(text)});
  queue.enqueue('Contribution is price minus variable cost. ');
  queue.enqueue('Break-even uses fixed ');
  await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(speech.stats().spoken,['Contribution is price minus variable cost.']);
  queue.enqueue('costs.');
  await queue.finish();
  assert.deepEqual(speech.stats().spoken,['Contribution is price minus variable cost.','Break-even uses fixed costs.']);
  assert.equal(starts.length,2);
});

test('flushes final text without sentence punctuation on finish', async () => {
  const speech=fakeSpeech(); const queue=createSpeechQueue({speech});
  queue.enqueue('A short final answer');
  await queue.finish();
  assert.deepEqual(speech.stats().spoken,['A short final answer']);
});

test('cancel clears queued speech and interrupts provider', async () => {
  let release;
  const spoken=[]; let stops=0;
  const speech={async speak(text){spoken.push(text);await new Promise(r=>{release=r;});},async stop(){stops+=1;release?.();}};
  const queue=createSpeechQueue({speech});
  queue.enqueue('First sentence. Second sentence.');
  await new Promise(r=>setTimeout(r,0));
  await queue.cancel();
  await queue.finish();
  assert.equal(stops,1);
  assert.deepEqual(spoken,['First sentence.']);
});
