import { installSelfHostedVoiceRuntime } from './sherpa-local-runtime.js';

const BASE_URL = '/vendor/sherpa-onnx/v1.13.8';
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
    manifest.version === 'v1.13.8' &&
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
