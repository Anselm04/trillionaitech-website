import { createWebAudioOutput } from './web-audio-output.js';

function waitForReady(worker, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    let timer = setTimeout(() => finish(new Error('Local voice runtime timed out')), timeoutMs);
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

function createSttRuntime({ WorkerCtor, AudioContextCtor, workerUrl, baseUrl }) {
  let worker = null;
  let workerReady = null;
  let context = null;
  let source = null;
  let processor = null;
  let handlers = {};

  async function ensureWorker() {
    if (worker) return workerReady;
    const url = `${workerUrl}?base=${encodeURIComponent(baseUrl)}`;
    worker = new WorkerCtor(url, { type: 'classic', name: 'trillionai-local-asr' });
    workerReady = waitForReady(worker);
    worker.addEventListener('message', event => {
      if (event.data?.type === 'partial') handlers.onPartial?.(event.data.text || '');
      else if (event.data?.type === 'final') handlers.onFinal?.(event.data.text || '');
      else if (event.data?.type === 'error') handlers.onError?.(new Error(event.data.message || 'Local speech recognition failed'));
    });
    return workerReady;
  }

  async function stopCapture() {
    if (processor) {
      processor.onaudioprocess = null;
      try { processor.disconnect(); } catch (_) {}
    }
    try { source?.disconnect(); } catch (_) {}
    try { await context?.close?.(); } catch (_) {}
    processor = source = context = null;
  }

  return {
    async start(stream, nextHandlers = {}) {
      handlers = nextHandlers;
      await ensureWorker();
      await stopCapture();
      context = new AudioContextCtor();
      source = context.createMediaStreamSource(stream);
      if (typeof context.createScriptProcessor !== 'function') throw new Error('This browser cannot stream microphone audio to the local speech engine');
      processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = event => {
        const input = event.inputBuffer.getChannelData(0);
        const pcm = downsample(input, context.sampleRate, 16000);
        worker.postMessage({ type: 'audio', sampleRate: 16000, samples: pcm }, [pcm.buffer]);
      };
      source.connect(processor);
      processor.connect(context.destination);
    },
    async stop() {
      await stopCapture();
      worker?.postMessage({ type: 'flush' });
    },
    async dispose() {
      await stopCapture();
      worker?.terminate?.();
      worker = null;
      workerReady = null;
      handlers = {};
    },
  };
}

function createTtsRuntime({ WorkerCtor, workerUrl, baseUrl }) {
  let worker = null;
  let ready = null;
  let sequence = 0;
  const pending = new Map();

  async function ensureWorker() {
    if (worker) return ready;
    worker = new WorkerCtor(`${workerUrl}?base=${encodeURIComponent(baseUrl)}`, { type: 'classic', name: 'trillionai-local-tts' });
    ready = waitForReady(worker);
    worker.addEventListener('message', event => {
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
    return ready;
  }

  function rejectPending(message) {
    for (const { reject } of pending.values()) reject(new Error(message));
    pending.clear();
  }

  return {
    async synthesize(text, options = {}) {
      await ensureWorker();
      const id = `tts-${++sequence}`;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ type: 'synthesize', id, text: String(text || ''), speakerId: Number(options.speakerId || 0), speed: Number(options.speed || 1) });
      });
    },
    async stop() {
      if (!worker) return;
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
  baseUrl = '/vendor/sherpa-onnx/v1.13.8',
  asrWorkerUrl = '/platform/voice/sherpa-asr-worker.js',
  ttsWorkerUrl = '/platform/voice/sherpa-tts-worker.js',
} = {}) {
  if (typeof WorkerCtor !== 'function') throw new TypeError('Web Worker support is required for local voice');
  if (typeof AudioContextCtor !== 'function') throw new TypeError('Web Audio support is required for local voice');
  const audioOutput = createWebAudioOutput({ AudioContextCtor });
  return {
    engine: 'trillionai-self-hosted-speech',
    baseUrl,
    sttFactory: async () => createSttRuntime({ WorkerCtor, AudioContextCtor, workerUrl: asrWorkerUrl, baseUrl }),
    ttsFactory: async () => createTtsRuntime({ WorkerCtor, workerUrl: ttsWorkerUrl, baseUrl }),
    audioOutput,
  };
}

export function installSelfHostedVoiceRuntime(options = {}) {
  const runtime = createSherpaVoiceRuntime(options);
  globalThis.TRILLIONAI_LOCAL_VOICE_RUNTIME = runtime;
  return runtime;
}
