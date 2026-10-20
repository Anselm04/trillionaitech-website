export function createLocalTTSProvider({ runtimeFactory, voiceConfig = {}, audioOutput } = {}) {
  if (typeof runtimeFactory !== 'function') throw new TypeError('Local TTS runtimeFactory is required');
  if (!audioOutput || typeof audioOutput.play !== 'function' || typeof audioOutput.stop !== 'function') {
    throw new TypeError('Local TTS audioOutput must implement play() and stop()');
  }

  let runtime = null;
  let runtimePromise = null;
  let initError = null;
  let disposed = false;

  async function init() {
    if (disposed) throw new Error('Local TTS provider is disposed');
    if (runtime) return runtime;
    if (initError) throw initError;
    if (!runtimePromise) {
      runtimePromise = Promise.resolve().then(() => runtimeFactory(voiceConfig)).then(value => {
        if (!value || typeof value.synthesize !== 'function') throw new Error('Local TTS runtime is invalid');
        runtime = value;
        return value;
      }).catch(error => {
        initError = error instanceof Error ? error : new Error(String(error));
        runtimePromise = null;
        throw initError;
      });
    }
    return runtimePromise;
  }

  return {
    kind: 'local-tts',
    async isAvailable() { try { await init(); return true; } catch (_) { return false; } },
    async prepare() {
      const active = await init();
      if (typeof active.prepare === 'function') await active.prepare();
    },
    async speak(text, options = {}) {
      const clean = String(text || '').trim();
      if (!clean) return;
      const active = await init();
      const audio = await active.synthesize(clean, { ...voiceConfig, ...options });
      await audioOutput.play(audio, options);
    },
    async stop() {
      await Promise.allSettled([runtime?.stop?.(), audioOutput.stop()]);
    },
    async dispose() {
      disposed = true;
      await Promise.allSettled([runtime?.stop?.(), audioOutput.stop(), runtime?.dispose?.()]);
      runtime = null;
      runtimePromise = null;
    },
    get error() { return initError; },
  };
}
