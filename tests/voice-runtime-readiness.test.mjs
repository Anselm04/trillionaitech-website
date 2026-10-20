import test from 'node:test';
import assert from 'node:assert/strict';

const originalWorker = globalThis.Worker;
const originalAudioContext = globalThis.AudioContext;
const originalFetch = globalThis.fetch;

const { prepareSelfHostedVoiceRuntime } = await import('../platform/voice/voice-runtime-bootstrap.js');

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
  const runtime = await prepareSelfHostedVoiceRuntime({
    fetchImpl: async () => ({ ok: true, async json() { return { selfHosted:true, engine:'other-engine', version:'v1.13.8', asrLanguage:'en', ttsLanguage:'en' }; } }),
  });
  assert.equal(runtime, null);
  assert.equal(globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME, undefined);
  cleanup();
});

test('voice runtime becomes available only after verified self-hosted manifest', async () => {
  delete globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  installCapabilities();
  const manifest = { selfHosted:true, engine:'sherpa-onnx', version:'v1.13.8', asrLanguage:'en', ttsLanguage:'en' };
  const runtime = await prepareSelfHostedVoiceRuntime({
    fetchImpl: async () => ({ ok: true, async json() { return manifest; } }),
  });
  assert.ok(runtime);
  assert.equal(runtime.engine, 'trillionai-self-hosted-speech');
  assert.deepEqual(runtime.manifest, manifest);
  assert.equal(globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME, runtime);
  cleanup();
});
