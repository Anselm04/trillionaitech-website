export function createVADProvider({
  audioContextFactory = () => new AudioContext(),
  threshold = 0.03,
  silenceMs = 600,
  intervalMs = 50,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  nowFn = () => Date.now(),
} = {}) {
  let context = null;
  let source = null;
  let analyser = null;
  let timer = null;
  let speaking = false;
  let lastSpeechAt = 0;

  async function stop() {
    if (timer != null) clearIntervalFn?.(timer);
    timer = null;
    try { source?.disconnect?.(); } catch (_) {}
    try { analyser?.disconnect?.(); } catch (_) {}
    try { await context?.close?.(); } catch (_) {}
    context = source = analyser = null;
    speaking = false;
    lastSpeechAt = 0;
  }

  return {
    kind: 'local-vad',
    async isAvailable() { return typeof audioContextFactory === 'function'; },
    async start(stream, handlers = {}) {
      await stop();
      context = audioContextFactory();
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = Math.max(32, analyser.fftSize || 2048);
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      timer = setIntervalFn(() => {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        const rms = Math.sqrt(sum / samples.length);
        handlers.onLevel?.(rms);
        const now = nowFn();
        if (rms >= threshold) {
          lastSpeechAt = now;
          if (!speaking) {
            speaking = true;
            handlers.onSpeechStart?.();
          }
        } else if (speaking && now - lastSpeechAt >= silenceMs) {
          speaking = false;
          handlers.onSpeechEnd?.();
        }
      }, intervalMs);
    },
    stop,
    async dispose() { await stop(); },
  };
}
