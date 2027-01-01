import { detectCapabilities, supportsLocalTutor } from '../capabilities.js';
import { getRuntimeReadiness } from '../runtime-readiness.js';
import { createTutorController } from './tutor-controller.js';
import { createWebLLMProvider } from './webllm-provider.js';
import { createCourseGuideProvider } from './course-guide-provider.js';

const KNOWLEDGE_URL = '/courses/knowledge/ai-business-starter.json';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

function getWorkbookText(moduleIndex) {
  return document.querySelector(`.gold-note[data-note="${moduleIndex}"]`)?.value || '';
}

function renderShell() {
  if (document.querySelector('[data-trillion-tutor]')) return null;
  const host = document.createElement('section');
  host.className = 'trillion-tutor';
  host.dataset.trillionTutor = 'true';
  host.setAttribute('aria-label', 'TrillionAI course tutor');
  host.innerHTML = `
    <div class="trillion-tutor__head">
      <div>
        <span class="trillion-tutor__eyebrow">TRILLIONAI TUTOR</span>
        <h2>Ask for help with this course</h2>
        <p class="trillion-tutor__status" role="status">Checking this device…</p>
      </div>
      <span class="trillion-tutor__mode" data-tutor-mode>Course Guide</span>
    </div>
    <div class="trillion-tutor__quick" aria-label="Tutor depth">
      <button type="button" data-mode="simple">Explain simply</button>
      <button type="button" data-mode="learn" class="is-active">Normal</button>
      <button type="button" data-mode="deep">Go deeper</button>
      <button type="button" data-mode="example">Give example</button>
    </div>
    <label class="trillion-tutor__share"><input type="checkbox" data-share-workbook> Share current workbook note with the tutor</label>
    <form class="trillion-tutor__form">
      <label for="trillion-tutor-question">Your question</label>
      <textarea id="trillion-tutor-question" rows="3" maxlength="4000" placeholder="Ask about the current module, pricing, evidence, launch, or another course topic…"></textarea>
      <div class="trillion-tutor__actions">
        <button type="submit" class="trillion-tutor__ask">Ask Tutor</button>
        <button type="button" class="trillion-tutor__stop" data-stop disabled>Stop</button>
      </div>
    </form>
    <div class="trillion-tutor__answer" aria-live="polite" data-answer>
      <p>Ask a question and I’ll use the approved course material to help.</p>
    </div>
    <div class="trillion-tutor__sources" data-sources hidden></div>
  `;
  const root = document.querySelector('#course-root') || document.body;
  root.appendChild(host);
  return host;
}

function renderSources(container, sources = []) {
  if (!sources.length) { container.hidden = true; container.innerHTML = ''; return; }
  container.hidden = false;
  container.innerHTML = `<strong>Course sources used</strong><ul>${sources.map(source => `<li>${escapeHtml(source.sourceLabel || source.title || 'Course source')}</li>`).join('')}</ul>`;
}

async function bootTutor() {
  const host = renderShell();
  if (!host) return;
  const status = host.querySelector('.trillion-tutor__status');
  const modeBadge = host.querySelector('[data-tutor-mode]');
  const answer = host.querySelector('[data-answer]');
  const sourceBox = host.querySelector('[data-sources]');
  const stop = host.querySelector('[data-stop]');
  const share = host.querySelector('[data-share-workbook]');
  const form = host.querySelector('.trillion-tutor__form');
  const question = host.querySelector('#trillion-tutor-question');
  let currentModuleIndex = 0;

  let bundle;
  try {
    const response = await fetch(KNOWLEDGE_URL, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Knowledge bundle HTTP ${response.status}`);
    bundle = await response.json();
    if (!bundle || !Array.isArray(bundle.chunks) || !bundle.chunks.length) throw new Error('Knowledge bundle is empty');
  } catch (_) {
    status.textContent = 'Course Guide unavailable: the course knowledge bundle could not be loaded.';
    form.querySelector('button[type="submit"]').disabled = true;
    return;
  }

  const [capabilities, readiness] = await Promise.all([detectCapabilities(globalThis), getRuntimeReadiness()]);
  const deviceAiCapable = supportsLocalTutor(capabilities);
  const localAiCapable = deviceAiCapable && readiness.aiRuntime === true;
  const fallbackProvider = createCourseGuideProvider();
  const unavailableProvider = {
    kind: 'ai', async isAvailable() { return false; },
    async stream() { throw new Error('Local AI is not available'); },
    async cancel() {}, async dispose() {},
  };
  const provider = localAiCapable ? createWebLLMProvider({ onInitProgress(progress) {
    const pct = Math.round(Number(progress?.progress || 0) * 100);
    status.textContent = Number.isFinite(pct) && pct > 0 ? `Preparing Local AI Tutor… ${Math.min(100, pct)}%` : 'Preparing Local AI Tutor on this device…';
  }}) : unavailableProvider;

  const controller = createTutorController({ bundle, provider, fallbackProvider, learnerState: { moduleIndex: currentModuleIndex, mode: 'learn' } });
  const tutorBridge = {
    controller, capabilities, runtimeReadiness: readiness,
    getCurrentModuleIndex: () => currentModuleIndex,
    isWorkbookShared: () => share.checked,
    getCurrentWorkbookText: () => getWorkbookText(currentModuleIndex),
    renderSources: sources => renderSources(sourceBox, sources),
    setStatus: text => { status.textContent = String(text || ''); },
    setModeBadge: text => { modeBadge.textContent = String(text || ''); },
    appendAnswer: text => { answer.textContent += String(text || ''); },
    replaceAnswer: text => { answer.textContent = String(text || ''); },
  };
  globalThis.TRILLIONAI_TUTOR_BRIDGE = tutorBridge;
  globalThis.dispatchEvent?.(new CustomEvent('trillionai:tutor-ready', { detail: tutorBridge }));

  if (localAiCapable) {
    modeBadge.textContent = 'Local AI Tutor';
    status.textContent = 'Verified Local AI is ready. The model loads only when you ask your first question.';
  } else {
    modeBadge.textContent = 'Course Guide';
    status.textContent = deviceAiCapable && !readiness.aiRuntime
      ? 'The grounded Course Guide is active. Local AI is not published as ready on this release.'
      : 'This device cannot run the local AI model, so the grounded Course Guide is active.';
  }

  host.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {
    host.querySelectorAll('[data-mode]').forEach(item => item.classList.toggle('is-active', item === button));
    controller.setMode(button.dataset.mode || 'learn');
  }));
  share.addEventListener('change', () => { controller.setModule(currentModuleIndex); controller.setSharedWorkbook(share.checked ? getWorkbookText(currentModuleIndex) : null); });
  document.addEventListener('focusin', event => {
    const note = event.target?.closest?.('.gold-note[data-note]'); if (!note) return;
    const moduleIndex = Number(note.dataset.note); if (Number.isInteger(moduleIndex)) { currentModuleIndex = moduleIndex; controller.setModule(moduleIndex); }
    if (share.checked) controller.setSharedWorkbook(note.value || '');
  });
  document.addEventListener('click', event => {
    const module = event.target?.closest?.('[data-workbook]'); if (!module) return;
    const moduleIndex = Number(module.dataset.workbook); if (Number.isInteger(moduleIndex)) { currentModuleIndex = moduleIndex; controller.setModule(moduleIndex); if (share.checked) controller.setSharedWorkbook(getWorkbookText(moduleIndex)); }
  });
  stop.addEventListener('click', async () => { await controller.cancel(); stop.disabled = true; status.textContent = 'Tutor response stopped.'; });
  form.addEventListener('submit', async event => {
    event.preventDefault(); const text = question.value.trim(); if (!text) return;
    controller.setModule(currentModuleIndex); controller.setSharedWorkbook(share.checked ? getWorkbookText(currentModuleIndex) : null);
    answer.textContent = ''; renderSources(sourceBox, []); stop.disabled = false;
    status.textContent = localAiCapable ? 'Thinking from the approved course material…' : 'Finding the best matching course material…';
    try {
      const result = await controller.ask(text, { onToken(token) { answer.textContent += token; } });
      modeBadge.textContent = result.kind === 'course-guide' ? 'Course Guide' : 'Local AI Tutor';
      status.textContent = result.kind === 'course-guide' ? 'Grounded Course Guide response. This is not being presented as AI.' : 'Local AI Tutor response grounded in this course.';
      if (!answer.textContent.trim() && result.answer) answer.textContent = result.answer;
      renderSources(sourceBox, result.sources || []);
    } catch (_) { answer.textContent = 'The tutor could not answer that question right now. The course itself is still fully available.'; status.textContent = 'Tutor temporarily unavailable.'; }
    finally { stop.disabled = true; }
  });
  window.addEventListener('pagehide', () => { if (globalThis.TRILLIONAI_TUTOR_BRIDGE === tutorBridge) delete globalThis.TRILLIONAI_TUTOR_BRIDGE; controller.dispose(); }, { once: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootTutor, { once: true });
else bootTutor();
