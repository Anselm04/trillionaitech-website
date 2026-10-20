export const WEBLLM_VERSION = '0.2.86';
export const WEBLLM_ESM_URL = `/vendor/webllm/${WEBLLM_VERSION}/webllm.js`;
export const WEBLLM_MANIFEST_URL = `/vendor/webllm/${WEBLLM_VERSION}/manifest.json`;
export const DEFAULT_WEBLLM_MODEL = 'SmolLM2-135M-Instruct-q0f16-MLC';

function isSelfHostedPath(value) {
  return typeof value === 'string' && value.startsWith('/vendor/webllm/') && !value.includes('..');
}

export async function loadWebLLMManifest({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('Self-hosted AI manifest fetch is unavailable');
  const response = await fetchImpl(WEBLLM_MANIFEST_URL, { credentials: 'same-origin', cache: 'no-store' });
  if (!response?.ok) throw new Error(`Self-hosted AI manifest HTTP ${response?.status || 0}`);
  const manifest = await response.json();
  const model = manifest?.model || {};
  const valid = manifest?.selfHosted === true &&
    manifest?.engine === 'webllm' &&
    manifest?.version === WEBLLM_VERSION &&
    typeof model.id === 'string' && model.id.length > 0 &&
    isSelfHostedPath(model.baseUrl) &&
    isSelfHostedPath(model.modelLibUrl);
  if (!valid) throw new Error('Self-hosted AI manifest is invalid');
  return manifest;
}

async function defaultEngineFactory(modelId, options = {}) {
  const webllm = await import(WEBLLM_ESM_URL);
  return webllm.CreateMLCEngine(modelId, options);
}

export function createWebLLMProvider({
  modelId = DEFAULT_WEBLLM_MODEL,
  engineFactory = defaultEngineFactory,
  fetchImpl = globalThis.fetch,
  onInitProgress,
} = {}) {
  let enginePromise = null;
  let engine = null;
  let initError = null;
  let disposed = false;
  let cancelled = false;
  let manifest = null;

  async function init() {
    if (disposed) throw new Error('WebLLM provider is disposed');
    if (engine) return engine;
    if (initError) throw initError;
    if (!enginePromise) {
      enginePromise = Promise.resolve().then(async () => {
        manifest = await loadWebLLMManifest({ fetchImpl });
        const selected = manifest.model;
        if (modelId && selected.id !== modelId) throw new Error(`Self-hosted AI model mismatch: expected ${modelId}`);
        const appConfig = {
          model_list: [{
            model: selected.baseUrl,
            model_id: selected.id,
            model_lib: selected.modelLibUrl,
            ...(Number.isFinite(Number(selected.vramRequiredMB)) ? { vram_required_MB: Number(selected.vramRequiredMB) } : {}),
            ...(selected.lowResource === true ? { low_resource_required: true } : {}),
            ...(Array.isArray(selected.requiredFeatures) ? { required_features: selected.requiredFeatures } : {}),
            ...(selected.overrides && typeof selected.overrides === 'object' ? { overrides: selected.overrides } : {}),
          }],
          cacheBackend: 'cache',
        };
        return engineFactory(selected.id, {
          appConfig,
          initProgressCallback: progress => onInitProgress?.(progress),
        });
      }).then(value => {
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
    get manifest() { return manifest; },
    get error() { return initError; },
  };
}
