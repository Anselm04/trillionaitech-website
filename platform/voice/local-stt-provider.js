export function createLocalSTTProvider({ runtimeFactory, modelConfig = {} } = {}) {
  if (typeof runtimeFactory !== 'function') throw new TypeError('Local STT runtimeFactory is required');
  let runtime = null;
  let runtimePromise = null;
  let initError = null;
  let disposed = false;

  async function init() {
    if (disposed) throw new Error('Local STT provider is disposed');
    if (runtime) return runtime;
    if (initError) throw initError;
    if (!runtimePromise) {
      runtimePromise = Promise.resolve().then(() => runtimeFactory(modelConfig)).then(value => {
        if (!value || typeof value.start !== 'function') throw new Error('Local STT runtime is invalid');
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
    kind: 'local-stt',
    async isAvailable() { try { await init(); return true; } catch (_) { return false; } },
    async prepare() {
      const active = await init();
      if (typeof active.prepare === 'function') await active.prepare();
    },
    async start(stream, handlers = {}) {
      const active = await init();
      return active.start(stream, handlers);
    },
    async stop() { if (runtime?.stop) await runtime.stop(); },
    async dispose() {
      disposed = true;
      if (runtime?.dispose) await runtime.dispose();
      runtime = null;
      runtimePromise = null;
    },
    get error() { return initError; },
  };
}
