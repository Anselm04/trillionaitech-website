import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechRecognitionRequest, assertRecognitionProvider, assertSpeechProvider, assertVADProvider } from '../platform/voice/voice-provider.js';

test('speech recognition request normalizes safe defaults', () => {
  assert.deepEqual(createSpeechRecognitionRequest({}), { language: 'en', sampleRate: 16000, interim: true });
  assert.deepEqual(createSpeechRecognitionRequest({ language:'en-NZ', sampleRate:48000, interim:false }), { language:'en-NZ', sampleRate:48000, interim:false });
});

test('speech recognition request rejects invalid sample rate', () => {
  assert.throws(() => createSpeechRecognitionRequest({ sampleRate: 0 }), /sample rate/i);
});

test('provider assertions accept required interfaces and reject incomplete providers', () => {
  const recognition = { isAvailable(){}, start(){}, stop(){}, dispose(){} };
  const speech = { isAvailable(){}, speak(){}, stop(){}, dispose(){} };
  const vad = { isAvailable(){}, start(){}, stop(){}, dispose(){} };
  assert.equal(assertRecognitionProvider(recognition), recognition);
  assert.equal(assertSpeechProvider(speech), speech);
  assert.equal(assertVADProvider(vad), vad);
  assert.throws(() => assertSpeechProvider({ isAvailable(){} }), /speak|stop|dispose/i);
});
