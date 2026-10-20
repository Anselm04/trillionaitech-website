import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(p,'utf8');
const ui = read('platform/voice/voice-ui.js');
const session = read('platform/voice/voice-session-controller.js');
const mic = read('platform/voice/microphone.js');
const stt = read('platform/voice/local-stt-provider.js');
const tts = read('platform/voice/local-tts-provider.js');
const runtime = read('platform/voice/sherpa-local-runtime.js');
const pcm = read('platform/voice/pcm-capture.js');
const pcmWorklet = read('platform/voice/pcm-capture-worklet.js');
const asrWorker = read('platform/voice/sherpa-asr-worker.js');
const ttsWorker = read('platform/voice/sherpa-tts-worker.js');
const bootstrap = read('platform/voice/voice-runtime-bootstrap.js');
const worker = read('workers/course-gate.js');
const build = read('scripts/build-local-voice-runtime.sh');
const deploy = read('scripts/deploy-local-voice-runtime.mjs');
const html = read('downloads/r/7f9c2a4e8b61-starter.html');

test('microphone permission requires explicit learner action', () => {
  assert.match(ui,/addEventListener\(['"]click['"]/);
  assert.match(ui,/await active\.start\(\)/);
  assert.match(mic,/getUserMedia\(\{ audio: true, video: false \}\)/);
  assert.doesNotMatch(bootstrap,/getUserMedia/);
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
  const source = `${ui}\n${session}\n${stt}\n${tts}\n${runtime}\n${bootstrap}`;
  assert.doesNotMatch(source,/api\.openai\.com|api\.deepgram\.com|api\.assemblyai\.com|elevenlabs|GOOGLE_APPLICATION_CREDENTIALS|AZURE_SPEECH/i);
});

test('self-hosted open-source voice runtime has reproducible compact build path', () => {
  assert.match(build,/SHERPA_VERSION=.*v1\.13\.8/);
  assert.match(build,/k2-fsa\/sherpa-onnx/);
  assert.match(build,/build-wasm-simd-asr\.sh/);
  assert.match(build,/build-wasm-simd-tts\.sh/);
  assert.match(build,/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17/);
  assert.match(build,/asrModelLicense.*Apache-2\.0/);
  assert.match(build,/kitten-nano-en-v0_1-fp16/);
  assert.match(build,/ttsModelLicense.*Apache-2\.0/);
  assert.match(ttsWorker,/kittenConfig/);
  assert.match(worker,/vendor\/sherpa-onnx/);
});

test('TrillionAI owns microphone worklet and speech worker protocols', () => {
  assert.match(pcm,/audioWorklet\.addModule/);
  assert.match(pcmWorklet,/registerProcessor\(['"]trillionai-pcm-capture['"]/);
  assert.match(asrWorker,/type:\s*['"]audio['"]/);
  assert.match(asrWorker,/type:\s*['"]partial['"]/);
  assert.match(asrWorker,/type:\s*['"]final['"]/);
  assert.match(ttsWorker,/type:\s*['"]synthesize['"]/);
  assert.match(ttsWorker,/type:\s*['"]result['"]/);
  assert.match(runtime,/TRILLIONAI_LOCAL_VOICE_RUNTIME/);
});

test('large speech binaries are deployed in protected KV-safe chunks', () => {
  assert.match(deploy,/20 \* 1024 \* 1024/);
  assert.match(deploy,/binary-meta:/);
  assert.match(deploy,/binary-chunk:/);
  assert.match(worker,/ReadableStream/);
});

test('course keeps voice optional, lazy and protected', () => {
  assert.match(html,/platform\/voice\/voice-runtime-bootstrap\.js/);
  assert.match(html,/platform\/voice\/voice-ui\.js/);
  assert.match(ui,/text tutor remains available/i);
  assert.match(worker,/path\.startsWith\('\/platform\/voice\/'\)/);
  assert.match(worker,/path\.startsWith\('\/vendor\/sherpa-onnx\/'\)/);
});
