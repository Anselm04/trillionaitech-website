import { rankChunks, buildTutorContext } from './course-retrieval.js';
import { createTutorRequest } from './tutor-provider.js';
import { buildSystemPrompt, validateTutorAnswer } from './tutor-policy.js';

const MAX_QUESTION_CHARS = 4000;
const MAX_WORKBOOK_CHARS = 4000;
const MAX_XR_CONTEXT_CHARS = 1600;

export function createTutorController({ bundle, provider, fallbackProvider, learnerState = {} } = {}) {
  if (!bundle || !Array.isArray(bundle.chunks)) throw new TypeError('Tutor knowledge bundle is required');
  if (!provider || !fallbackProvider) throw new TypeError('Tutor providers are required');

  const state = { ...learnerState };
  let sharedWorkbook = null;
  let xrContext = null;
  let availabilityPromise = null;
  let activeProvider = provider;

  async function aiAvailable() {
    if (!availabilityPromise) availabilityPromise = Promise.resolve(provider.isAvailable()).catch(() => false);
    return availabilityPromise;
  }

  async function useFallback(request, sources, handlers) {
    activeProvider = fallbackProvider;
    const answer = await fallbackProvider.stream({ ...request, sources }, handlers);
    return { kind: 'course-guide', answer, sources };
  }

  return {
    async ask(question, handlers = {}) {
      const cleanQuestion = String(question || '').trim().slice(0, MAX_QUESTION_CHARS);
      if (!cleanQuestion) throw new Error('Tutor question is required');
      const moduleIndex = Number.isInteger(state.moduleIndex) ? state.moduleIndex : undefined;
      const sources = rankChunks(bundle, cleanQuestion, { moduleIndex, limit: 5 });
      const learnerContext = [
        Number.isInteger(moduleIndex) ? `Current module index: ${moduleIndex}` : '',
        xrContext ? `Current spatial learning context:\n${xrContext}` : '',
        sharedWorkbook ? `Learner explicitly shared workbook text:\n${sharedWorkbook}` : '',
      ].filter(Boolean).join('\n\n');
      const context = buildTutorContext({ chunks: sources, learnerContext, maxChars: 12000 });
      const request = createTutorRequest({ question: cleanQuestion, context, learnerState: state, mode: state.mode || 'learn' });
      request.systemPrompt = buildSystemPrompt({ courseTitle: bundle.title || 'TrillionAI course', mode: request.mode });
      request.sources = sources;

      if (!sources.length || !(await aiAvailable())) return useFallback(request, sources, handlers);

      activeProvider = provider;
      try {
        const answer = await provider.stream(request, handlers);
        const validation = validateTutorAnswer({ answer, sources });
        if (!validation.ok) return useFallback(request, sources, handlers);
        return { kind: 'ai', answer, sources };
      } catch (_) {
        return useFallback(request, sources, handlers);
      }
    },
    async cancel() {
      if (typeof activeProvider?.cancel === 'function') await activeProvider.cancel();
      else if (typeof provider?.cancel === 'function') await provider.cancel();
    },
    setModule(index) {
      state.moduleIndex = Number.isInteger(index) ? index : undefined;
    },
    setMode(mode) {
      state.mode = String(mode || 'learn');
    },
    setSharedWorkbook(textOrNull) {
      sharedWorkbook = textOrNull == null ? null : String(textOrNull).slice(0, MAX_WORKBOOK_CHARS);
    },
    setXRContext(contextOrNull) {
      if (contextOrNull == null) {
        xrContext = null;
        state.xrObjectId = undefined;
        state.xrSceneId = undefined;
        return;
      }
      const value = typeof contextOrNull === 'string' ? { context: contextOrNull } : contextOrNull;
      const compact = [
        value.sceneTitle ? `Scene: ${value.sceneTitle}` : '',
        value.objectLabel ? `Selected object: ${value.objectLabel}` : '',
        value.context ? String(value.context) : '',
      ].filter(Boolean).join('\n').slice(0, MAX_XR_CONTEXT_CHARS);
      xrContext = compact || null;
      state.xrSceneId = value.sceneId ? String(value.sceneId) : undefined;
      state.xrObjectId = value.objectId ? String(value.objectId) : undefined;
      if (Number.isInteger(value.moduleIndex)) state.moduleIndex = value.moduleIndex;
    },
    getState() { return { ...state, workbookShared: Boolean(sharedWorkbook), xrContextActive: Boolean(xrContext) }; },
    async dispose() {
      await Promise.allSettled([provider.dispose?.(), fallbackProvider.dispose?.()]);
    },
  };
}
