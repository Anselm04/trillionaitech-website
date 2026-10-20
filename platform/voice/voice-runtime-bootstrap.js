import { installSelfHostedVoiceRuntime } from './sherpa-local-runtime.js';

export const SHERPA_VERSION = 'v1.13.8';
export const SHERPA_COMMIT = '11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf';
export const ASR_MODEL_REVISION = 'd42f2d9f7ca24806fb667456a18a9f1b60f70d16';
export const TTS_MODEL_REVISION = 'bd40e754cc2296745e9234cb6b9a7017186acdb3';

const BASE_URL = `/vendor/sherpa-onnx/${SHERPA_VERSION}`;
const MANIFEST_URL = `${BASE_URL}/manifest.json`;

export async function prepareSelfHostedVoiceRuntime({ fetchImpl = globalThis.fetch } = {}) {
  if (globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME) return globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME;
  if (!globalThis.Worker || !(globalThis.AudioContext || globalThis.webkitAudioContext) || typeof fetchImpl !== 'function') return null;

  let response;
  try {
    response = await fetchImpl(MANIFEST_URL, { credentials: 'same-origin', cache: 'no-store' });
  } catch (_) {
    return null;
  }
  if (!response?.ok) return null;

  let manifest;
  try { manifest = await response.json(); } catch (_) { return null; }
  const valid = manifest &&
    manifest.selfHosted === true &&
    manifest.engine === 'sherpa-onnx' &&
    manifest.version === SHERPA_VERSION &&
    manifest.engineCommit === SHERPA_COMMIT &&
    manifest.asrModelRevision === ASR_MODEL_REVISION &&
    manifest.ttsModelRevision === TTS_MODEL_REVISION &&
    manifest.asrModelLicense === 'Apache-2.0' &&
    manifest.ttsModelLicense === 'Apache-2.0' &&
    manifest.asrLanguage === 'en' &&
    manifest.ttsLanguage === 'en';
  if (!valid) return null;

  const runtime = installSelfHostedVoiceRuntime({ baseUrl: BASE_URL });
  runtime.manifest = manifest;
  return runtime;
}

if (!globalThis.TRILLIONAI_VOICE_RUNTIME_PROMISE) {
  globalThis.TRILLIONAI_VOICE_RUNTIME_PROMISE = prepareSelfHostedVoiceRuntime().catch(error => {
    console.warn('TrillionAI local voice runtime unavailable:', error?.message || error);
    return null;
  });
}
