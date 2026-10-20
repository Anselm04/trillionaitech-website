import { installSelfHostedVoiceRuntime } from './sherpa-local-runtime.js';

try {
  if (!globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME && globalThis.Worker && (globalThis.AudioContext || globalThis.webkitAudioContext)) {
    installSelfHostedVoiceRuntime({ baseUrl: '/vendor/sherpa-onnx/v1.13.8' });
  }
} catch (error) {
  console.warn('TrillionAI local voice runtime unavailable:', error?.message || error);
}
