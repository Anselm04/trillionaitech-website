import { createWebAudioOutput } from './web-audio-output.js';
import { createPcmCapture } from './pcm-capture.js';

function waitForReady(worker, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error('Local voice runtime timed out')), timeoutMs);
    const onMessage = event => {
      if (event.data?.type === 'ready') finish();
      if (event.data?.type === 'error') finish(new Error(event.data.message || 'Local voice runtime failed'));
    };
    function finish(error) {
      clearTimeout(timer);
      worker.removeEventListener?.('message', onMessage);
      error ? reject(error) : resolve();
    }
    worker.addEventListener('message', onMessage);
  });
}

function downsample(samples, inputRate, outputRate = 16000) {
  if (inputRate === outputRate) return new Float32Array(samples);
  const ratio = inputRate / outputRate;
  const length = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(length);
  let inputOffset = 0;
  for (let i = 0; i < length; i++) {
    const next = Math.min(samples.length, Math.round((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = inputOffset; j < next; j++) { sum += samples[j]; count += 1; }
    result[i] = count ? sum / count : 0;
    inputOffset = next;
  }
  return result;
}

function createSttRuntime({ WorkerCtor, AudioContextCtor, AudioWorkletNodeCtor, workerUrl, workletUrl, baseUrl }) {
  let worker = null;
  let workerReady = null;
  let handlers = {};
  const capture = createPcmCapture({
    audioContextFactory: () => new AudioContextCtor(),
    AudioWorkletNodeCtor,
    workletUrl,
  });

  async function ensureWorker() {
    if (worker && workerReady) return workerReady;
    const candidate = new WorkerCtor(`${workerUrl}?base=${encodeURIComponent(baseUrl)}`, { type: 'classic', name: 'trillionai-local-asr' });
    worker = candidate;
    candidate.addEventListener('message', event => {
      if (event.data?.type === 'partial') handlers.onPartial?.(event.data.text || '');
      else if (event.data?.type === 'final') handlers.onFinal?.(event.data.text || '');
      else if (event.data?.type === 'error') handlers.onError?.(new Error(event.data.message || 'Local speech recognition failed'));
    });
    workerReady = waitForReady(candidate).catch(error => {
      try { candidate.terminate?.(); } catch (_) {}
      if (worker === candidate) {
        worker = null;
        workerReady = null;
      }
      throw error;
    });
    return workerReady;
  }

  return {
    async prepare() { await ensureWorker(); },
    async start(stream, nextHandlers = {}) {
      handlers = nextHandlers;
      await ensureWorker();
      await capture.start(stream, (input, inputRate) => {
        const pcm = downsample(input, inputRate, 16000);
        worker?.postMessage({ type: 'audio', sampleRate: 16000, samples: pcm }, [pcm.buffer]);
      });
    },
    async stop() {
      await capture.stop();
      worker?.postMessage({ type: 'flush' });
    },
    async dispose() {
      await capture.dispose();
      worker?.terminate?.();
      worker = null;
      workerReady = null;
      handlers = {};
    },
    get captureMode() { return capture.mode; },
  };
}

function createTtsRuntime({ WorkerCtor, workerUrl, baseUrl }) {
  let worker = null;
  let ready = null;
  let sequence = 0;
  const pending = new Map();

  async function ensureWorker() {
    if (worker && ready) return ready;
    const candidate = new WorkerCtor(`${workerUrl}?base=${encodeURIComponent(baseUrl)}`, { type: 'classic', name: 'trillionai-local-tts' });
    worker = candidate;
    candidate.addEventListener('message', event => {
      const data = event.data || {};
      if (data.type === 'result' && pending.has(data.id)) {
        const { resolve } = pending.get(data.id);
        pending.delete(data.id);
        resolve({ samples: data.samples, sampleRate: data.sampleRate });
      } else if (data.type === 'error' && data.id && pending.has(data.id)) {
        const { reject } = pending.get(data.id);
        pending.delete(data.id);
        reject(new Error(data.message || 'Local speech synthesis failed'));
      }
    });
    ready = waitForReady(candidate).catch(error => {
      try { candidate.terminate?.(); } catch (_) {}
      if (worker === candidate) {
        worker = null;
        ready = null;
      }
      throw error;
    });
    return ready;
  }

  function rejectPending(message) {
    for (const { reject } of pending.values()) reject(new Error(message));
    pending.clear();
  }

  return {
    async prepare() { await ensureWorker(); },
    async synthesize(text, options = {}) {
      await ensureWorker();
      const id = `tts-${++sequence}`;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ type: 'synthesize', id, text: String(text || ''), speakerId: Number(options.speakerId || 0), speed: Number(options.speed || 1) });
      });
    },
    async stop() {
      if (!worker || pending.size === 0) return;
      rejectPending('Speech synthesis interrupted');
      worker.terminate?.();
      worker = null;
      ready = null;
    },
    async dispose() {
      rejectPending('Speech synthesis disposed');
      worker?.terminate?.();
      worker = null;
      ready = null;
    },
  };
}

export function createSherpaVoiceRuntime({
  WorkerCtor = globalThis.Worker,
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
  AudioWorkletNodeCtor = globalThis.AudioWorkletNode,
  baseUrl = '/vendor/sherpa-onnx/v1.13.8',
  asrWorkerUrl = '/platform/voice/sherpa-asr-worker.js',
  ttsWorkerUrl = '/platform/voice/sherpa-tts-worker.js',
  pcmWorkletUrl = '/platform/voice/pcm-capture-worklet.js',
} = {}) {
  if (typeof WorkerCtor !== 'function') throw new TypeError('Web Worker support is required for local voice');
  if (typeof AudioContextCtor !== 'function') throw new TypeError('Web Audio support is required for local voice');
  const audioOutput = createWebAudioOutput({ AudioContextCtor });
  return {
    engine: 'trillionai-self-hosted-speech',
    baseUrl,
    sttFactory: async () => createSttRuntime({ WorkerCtor, AudioContextCtor, AudioWorkletNodeCtor, workerUrl: asrWorkerUrl, workletUrl: pcmWorkletUrl, baseUrl }),
    ttsFactory: async () => createTtsRuntime({ WorkerCtor, workerUrl: ttsWorkerUrl, baseUrl }),
    audioOutput,
  };
}

export function installSelfHostedVoiceRuntime(options = {}) {
  const runtime = createSherpaVoiceRuntime(options);
  globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME = runtime;
  return runtime;
}
