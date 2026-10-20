export function createWebAudioOutput({ AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
  if (typeof AudioContextCtor !== 'function') throw new TypeError('Web Audio is unavailable');
  let context = null;
  let source = null;

  async function stop() {
    if (source) {
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
      source = null;
    }
  }

  return {
    async play(audio) {
      await stop();
      const samples = audio?.samples;
      const sampleRate = Number(audio?.sampleRate || 0);
      if (!(samples instanceof Float32Array) || !samples.length || !sampleRate) throw new TypeError('PCM audio with sampleRate is required');
      if (!context) context = new AudioContextCtor({ sampleRate });
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.getChannelData(0).set(samples);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
    },
    stop,
    async dispose() {
      await stop();
      try { await context?.close?.(); } catch (_) {}
      context = null;
    },
  };
}
