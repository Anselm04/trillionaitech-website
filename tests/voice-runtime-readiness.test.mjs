import test from 'node:test';
import assert from 'node:assert/strict';

const originalWorker = globalThis.Worker;
const originalAudioContext = globalThis.AudioContext;
const originalFetch = globalThis.fetch;

const {
  prepareSelfHostedVoiceRuntime,
  SHERPA_COMMIT,
  ASR_MODEL_REVISION,
  TTS_MODEL_REVISION,
} = await import('../platform/voice/voice-runtime-bootstrap.js');

function installCapabilities() {
  globalThis.Worker = class FakeWorker {};
  globalThis.AudioContext = class FakeAudioContext {};
}

function cleanup() {
  delete globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  if (originalWorker === undefined) delete globalThis.Worker; else globalThis.Worker = originalWorker;
  if (originalAudioContext === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = originalAudioContext;
  if (originalFetch === undefined) delete globalThis.fetch; else globalThis.fetch = originalFetch;
}

const validManifest = () => ({
  selfHosted:true,
  engine:'sherpa-onnx',
  version:'v1.13.8',
  engineCommit:SHERPA_COMMIT,
  asrModelRevision:ASR_MODEL_REVISION,
  ttsModelRevision:TTS_MODEL_REVISION,
  asrModelLicense:'Apache-2.0',
  ttsModelLicense:'Apache-2.0',
  asrLanguage:'en',
  ttsLanguage:'en',
});

test('voice runtime is not exposed when protected readiness manifest is missing', async () => {
  delete globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  installCapabilities();
  const runtime = await prepareSelfHostedVoiceRuntime({ fetchImpl: async () => ({ ok: false, status: 404 }) });
  assert.equal(runtime, null);
  assert.equal(globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME, undefined);
  cleanup();
});

test('voice runtime rejects stale or untrusted manifest metadata', async () => {
  delete globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  installCapabilities();
  const stale = validManifest();
  stale.ttsModelRevision = '0'.repeat(40);
  const runtime = await prepareSelfHostedVoiceRuntime({
    fetchImpl: async () => ({ ok: true, async json() { return stale; } }),
  });
  assert.equal(runtime, null);
  assert.equal(globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME, undefined);
  cleanup();
});

test('voice runtime becomes available only after verified pinned self-hosted manifest', async () => {
  delete globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  installCapabilities();
  const manifest = validManifest();
  const runtime = await prepareSelfHostedVoiceRuntime({
    fetchImpl: async () => ({ ok: true, async json() { return manifest; } }),
  });
  assert.ok(runtime);
  assert.equal(runtime.engine, 'trillionai-self-hosted-speech');
  assert.deepEqual(runtime.manifest, manifest);
  assert.equal(globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME, runtime);
  cleanup();
});
