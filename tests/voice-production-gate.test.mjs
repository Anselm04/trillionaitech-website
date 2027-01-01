import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(p,'utf8');
const ui = read('platform/voice/voice-ui.js');
const session = read('platform/voice/voice-session-controller.js');
const speechQueue = read('platform/voice/speech-queue.js');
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

test('microphone permission requires explicit learner action and conversational constraints', () => {
  assert.match(ui,/addEventListener\(['"]click['"]/);
  assert.match(ui,/await active\.start\(\)/);
  assert.match(mic,/getUserMedia\(/);
  assert.match(mic,/echoCancellation:\s*true/);
  assert.match(mic,/noiseSuppression:\s*true/);
  assert.match(mic,/autoGainControl:\s*true/);
  assert.doesNotMatch(bootstrap,/getUserMedia/);
});

test('local speech models prepare before microphone permission is requested', () => {
  const prepareIndex=session.indexOf("setState('preparing')");
  const permissionIndex=session.indexOf("setState('requesting-permission')");
  const microphoneIndex=session.indexOf('microphone.request()');
  assert.ok(prepareIndex >= 0 && prepareIndex < permissionIndex);
  assert.ok(permissionIndex >= 0 && permissionIndex < microphoneIndex);
  assert.match(session,/recognition\.prepare/);
  assert.match(session,/speech\.prepare/);
});

test('spoken questions use the same grounded tutor controller', () => {
  assert.match(session,/tutor\.ask\(transcript/);
  assert.match(ui,/tutor:\s*bridge\.controller/);
});

test('streamed tutor tokens are queued sentence-by-sentence for speech', () => {
  assert.match(session,/createSpeechQueue/);
  assert.match(session,/speechQueue\.enqueue\(text\)/);
  assert.match(session,/speechQueue\.finish\(\)/);
  assert.match(speechQueue,/extractSentences/);
});

test('learner barge-in cancels both tutor generation and spoken output', () => {
  assert.match(session,/async function interrupt/);
  assert.match(session,/tutor\.cancel/);
  assert.match(session,/queue\.cancel\(\)/);
  assert.match(session,/state === ['"]speaking['"] \|\| state === ['"]thinking['"]/);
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
