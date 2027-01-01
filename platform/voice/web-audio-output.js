export function createWebAudioOutput({ AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
  if (typeof AudioContextCtor !== 'function') throw new TypeError('Web Audio is unavailable');
  let context = null;
  let source = null;
  let finishPlayback = null;

  async function stop() {
    const active = source;
    source = null;
    if (active) {
      try { active.stop(); } catch (_) {}
      try { active.disconnect(); } catch (_) {}
    }
    if (finishPlayback) {
      const finish = finishPlayback;
      finishPlayback = null;
      finish();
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
      const active = context.createBufferSource();
      source = active;
      active.buffer = buffer;
      active.connect(context.destination);
      await new Promise(resolve => {
        let completed = false;
        const finish = () => {
          if (completed) return;
          completed = true;
          if (source === active) source = null;
          if (finishPlayback === finish) finishPlayback = null;
          try { active.disconnect(); } catch (_) {}
          resolve();
        };
        finishPlayback = finish;
        active.onended = finish;
        active.start();
      });
    },
    stop,
    async dispose() {
      await stop();
      try { await context?.close?.(); } catch (_) {}
      context = null;
    },
  };
}
