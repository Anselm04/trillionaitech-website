(() => {
  'use strict';

  const params = new URL(self.location.href).searchParams;
  const base = (params.get('base') || '/vendor/sherpa-onnx/v1.13.8').replace(/\/$/, '');
  const asrBase = `${base}/asr`;
  let recognizer = null;
  let stream = null;
  let lastPartial = '';

  self.Module = {
    locateFile(path) { return `${asrBase}/${path}`; },
    setStatus() {},
    onRuntimeInitialized() {
      try {
        recognizer = createOnlineRecognizer(self.Module);
        self.postMessage({ type: 'ready' });
      } catch (error) {
        self.postMessage({ type: 'error', message: error?.message || String(error) });
      }
    },
  };

  try {
    importScripts(`${asrBase}/sherpa-onnx-asr.js`, `${asrBase}/sherpa-onnx-wasm-main-asr.js`);
  } catch (error) {
    self.postMessage({ type: 'error', message: `Unable to load local ASR runtime: ${error?.message || error}` });
  }

  function ensureStream() {
    if (!stream) stream = recognizer.createStream();
    return stream;
  }

  function decodeSamples(samples, sampleRate = 16000) {
    if (!recognizer) throw new Error('Local ASR is not ready');
    const active = ensureStream();
    active.acceptWaveform(sampleRate, samples);
    while (recognizer.isReady(active)) recognizer.decode(active);
    const text = String(recognizer.getResult(active)?.text || '').trim();
    if (text && text !== lastPartial) {
      lastPartial = text;
      self.postMessage({ type: 'partial', text });
    }
    if (recognizer.isEndpoint(active)) {
      if (text) self.postMessage({ type: 'final', text });
      recognizer.reset(active);
      lastPartial = '';
    }
  }

  function flush() {
    if (!recognizer || !stream) return;
    try {
      const silence = new Float32Array(16000);
      stream.acceptWaveform(16000, silence);
      while (recognizer.isReady(stream)) recognizer.decode(stream);
      const text = String(recognizer.getResult(stream)?.text || '').trim();
      if (text) self.postMessage({ type: 'final', text });
      recognizer.reset(stream);
      lastPartial = '';
    } catch (error) {
      self.postMessage({ type: 'error', message: error?.message || String(error) });
    }
  }

  self.onmessage = event => {
    const data = event.data || {};
    try {
      if (data.type === 'audio') {
        const samples = data.samples instanceof Float32Array ? data.samples : new Float32Array(data.samples || []);
        decodeSamples(samples, Number(data.sampleRate || 16000));
      } else if (data.type === 'flush') {
        flush();
      } else if (data.type === 'reset' && recognizer && stream) {
        recognizer.reset(stream);
        lastPartial = '';
      }
    } catch (error) {
      self.postMessage({ type: 'error', message: error?.message || String(error) });
    }
  };
})();
