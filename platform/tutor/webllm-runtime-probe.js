import { createWebLLMProvider } from './webllm-provider.js';

export const AI_RUNTIME_PROBE_SCHEMA = 'trillionai-ai-runtime-probe-v1';
export const AI_RUNTIME_PROBE_TOKEN = 'TRILLIONAI_RUNTIME_OK_7B3F';

function featureList(adapter) {
  try { return [...(adapter?.features || [])].map(String).sort(); } catch (_) { return []; }
}

export async function runWebLLMRuntimeProbe({
  navigatorImpl = globalThis.navigator,
  providerFactory = createWebLLMProvider,
  onInitProgress,
} = {}) {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  const result = {
    schema: AI_RUNTIME_PROBE_SCHEMA,
    startedAt,
    passed: false,
    webgpu: false,
    adapterFeatures: [],
    manifest: null,
    answer: '',
    durationMs: 0,
    error: null,
  };

  let provider = null;
  try {
    if (!navigatorImpl?.gpu?.requestAdapter) throw new Error('WebGPU is unavailable');
    const adapter = await navigatorImpl.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('WebGPU adapter is unavailable');
    result.webgpu = true;
    result.adapterFeatures = featureList(adapter);

    provider = providerFactory({ onInitProgress });
    const answer = await provider.stream({
      systemPrompt: `This is an automated TrillionAI runtime qualification. Use only COURSE CONTEXT. Return exactly the qualification token and no other words.`,
      context: `The qualification token is ${AI_RUNTIME_PROBE_TOKEN}.`,
      question: 'What is the qualification token? Return the token only.',
    });
    result.answer = String(answer || '').trim();
    const manifest = provider.manifest;
    result.manifest = manifest ? {
      engine: manifest.engine,
      version: manifest.version,
      modelId: manifest.model?.id || null,
      modelRevision: manifest.modelRevision || null,
      selfHosted: manifest.selfHosted === true,
    } : null;

    const normalized = result.answer.replace(/[`'"\s]/g, '');
    if (!normalized.includes(AI_RUNTIME_PROBE_TOKEN)) throw new Error('AI runtime did not generate the qualification token');
    if (result.manifest?.selfHosted !== true || result.manifest?.engine !== 'webllm') throw new Error('AI runtime manifest was not the self-hosted WebLLM package');
    result.passed = true;
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  } finally {
    result.durationMs = Date.now() - started;
    try { await provider?.dispose?.(); } catch (_) {}
  }
  return result;
}

export async function runProbeIntoDocument(doc = globalThis.document) {
  if (!doc?.documentElement) throw new Error('Probe document is unavailable');
  const output = doc.getElementById('runtime-probe-output');
  const progress = doc.getElementById('runtime-probe-progress');
  const result = await runWebLLMRuntimeProbe({
    onInitProgress: value => {
      if (progress) progress.textContent = String(value?.text || value?.progress || 'Loading self-hosted AI runtime…');
    },
  });
  doc.documentElement.dataset.runtimeProbe = result.passed ? 'pass' : 'fail';
  if (output) output.textContent = JSON.stringify(result, null, 2);
  if (progress) progress.textContent = result.passed ? 'PASS — self-hosted AI runtime generated a real completion.' : `FAIL — ${result.error || 'unknown error'}`;
  return result;
}
