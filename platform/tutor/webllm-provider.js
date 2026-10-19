export const WEBLLM_VERSION = '0.2.86';
export const WEBLLM_ESM_URL = `https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${WEBLLM_VERSION}/+esm`;
export const DEFAULT_WEBLLM_MODEL = 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC';

async function defaultEngineFactory(modelId, options = {}) {
  const webllm = await import(WEBLLM_ESM_URL);
  return webllm.CreateMLCEngine(modelId, options);
}

export function createWebLLMProvider({ modelId = DEFAULT_WEBLLM_MODEL, engineFactory = defaultEngineFactory, onInitProgress } = {}) {
  let enginePromise = null;
  let engine = null;
  let initError = null;
  let disposed = false;
  let cancelled = false;

  async function init() {
    if (disposed) throw new Error('WebLLM provider is disposed');
    if (engine) return engine;
    if (initError) throw initError;
    if (!enginePromise) {
      enginePromise = Promise.resolve().then(() => engineFactory(modelId, {
        initProgressCallback: progress => onInitProgress?.(progress),
      })).then(value => {
        engine = value;
        return value;
      }).catch(error => {
        initError = error instanceof Error ? error : new Error(String(error));
        enginePromise = null;
        throw initError;
      });
    }
    return enginePromise;
  }

  return {
    kind: 'ai',
    modelId,
    async isAvailable() {
      try { await init(); return true; } catch (_) { return false; }
    },
    async stream(request, handlers = {}) {
      cancelled = false;
      const runtime = await init();
      if (!runtime?.chat?.completions?.create) throw new Error('WebLLM engine is unavailable');
      const messages = [];
      if (request.systemPrompt) messages.push({ role: 'system', content: String(request.systemPrompt) });
      if (request.context) messages.push({ role: 'system', content: `COURSE CONTEXT\n${request.context}` });
      messages.push({ role: 'user', content: String(request.question || '') });
      const result = await runtime.chat.completions.create({ messages, stream: true, temperature: 0.2 });
      let answer = '';
      for await (const chunk of result) {
        if (cancelled) break;
        const token = chunk?.choices?.[0]?.delta?.content || '';
        if (!token) continue;
        answer += token;
        handlers.onToken?.(token);
      }
      handlers.onComplete?.(answer);
      return answer;
    },
    async cancel() {
      cancelled = true;
      if (engine && typeof engine.interruptGenerate === 'function') await engine.interruptGenerate();
    },
    async dispose() {
      cancelled = true;
      disposed = true;
      if (engine && typeof engine.unload === 'function') await engine.unload();
      engine = null;
      enginePromise = null;
    },
    get error() { return initError; },
  };
}
