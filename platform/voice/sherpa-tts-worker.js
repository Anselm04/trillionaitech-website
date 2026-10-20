(() => {
  'use strict';

  const params = new URL(self.location.href).searchParams;
  const base = (params.get('base') || '/vendor/sherpa-onnx/v1.13.8').replace(/\/$/, '');
  const ttsBase = `${base}/tts`;
  let tts = null;

  self.Module = {
    locateFile(path) { return `${ttsBase}/${path}`; },
    setStatus() {},
    onRuntimeInitialized() {
      try {
        tts = createOfflineTts(self.Module);
        self.postMessage({ type: 'ready' });
      } catch (error) {
        self.postMessage({ type: 'error', message: error?.message || String(error) });
      }
    },
  };

  try {
    importScripts(`${ttsBase}/sherpa-onnx-tts.js`, `${ttsBase}/sherpa-onnx-wasm-main-tts.js`);
  } catch (error) {
    self.postMessage({ type: 'error', message: `Unable to load local TTS runtime: ${error?.message || error}` });
  }

  self.onmessage = event => {
    const data = event.data || {};
    if (data.type !== 'synthesize') return;
    if (!tts) {
      self.postMessage({ type: 'error', id: data.id, message: 'Local TTS is not ready' });
      return;
    }
    try {
      const audio = tts.generate({
        text: String(data.text || ''),
        sid: Number(data.speakerId || 0),
        speed: Number(data.speed || 1),
      });
      const samples = audio.samples;
      const sampleRate = Number(audio.sampleRate || tts.sampleRate || 22050);
      self.postMessage({ type: 'result', id: data.id, samples, sampleRate }, [samples.buffer]);
    } catch (error) {
      self.postMessage({ type: 'error', id: data.id, message: error?.message || String(error) });
    }
  };
})();
