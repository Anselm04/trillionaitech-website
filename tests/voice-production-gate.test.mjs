import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(p,'utf8');
const ui = read('platform/voice/voice-ui.js');
const session = read('platform/voice/voice-session-controller.js');
const mic = read('platform/voice/microphone.js');
const stt = read('platform/voice/local-stt-provider.js');
const tts = read('platform/voice/local-tts-provider.js');
const worker = read('workers/course-gate.js');
const build = read('scripts/build-local-voice-runtime.sh');
const html = read('downloads/r/7f9c2a4e8b61-starter.html');

test('microphone permission requires explicit learner action', () => {
  assert.match(ui,/addEventListener\(['"]click['"]/);
  assert.match(ui,/await active\.start\(\)/);
  assert.match(mic,/getUserMedia\(\{ audio: true, video: false \}\)/);
});

test('spoken questions use the same grounded tutor controller', () => {
  assert.match(session,/tutor\.ask\(transcript/);
  assert.match(ui,/tutor:\s*bridge\.controller/);
});

test('learner can interrupt spoken output', () => {
  assert.match(session,/async function interrupt/);
  assert.match(session,/await speech\.stop\(\)/);
  assert.match(ui,/Stop speaking/);
});

test('free-first voice path contains no paid speech API requirement', () => {
  const source = `${ui}\n${session}\n${stt}\n${tts}`;
  assert.doesNotMatch(source,/api\.openai\.com|api\.deepgram\.com|api\.assemblyai\.com|elevenlabs|GOOGLE_APPLICATION_CREDENTIALS|AZURE_SPEECH/i);
});

test('self-hosted open-source voice runtime has reproducible build path', () => {
  assert.match(build,/SHERPA_VERSION=.*v1\.13\.8/);
  assert.match(build,/k2-fsa\/sherpa-onnx/);
  assert.match(build,/build-wasm-simd-asr\.sh/);
  assert.match(build,/build-wasm-simd-tts\.sh/);
  assert.match(worker,/vendor\/sherpa-onnx/);
});

test('course keeps voice optional and protected', () => {
  assert.match(html,/platform\/voice\/voice-ui\.js/);
  assert.match(ui,/text tutor remains available/i);
  assert.match(worker,/\/platform\/voice\/voice-ui\.js/);
});
