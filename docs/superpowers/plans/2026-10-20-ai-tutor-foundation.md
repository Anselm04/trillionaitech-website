# AI Tutor Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first production TrillionAI Tutor foundation for the AI Business Starter Kit: device capability detection, course grounding/retrieval, a provider-neutral tutor interface, real local WebLLM support on capable devices, and an honest non-AI fallback when local inference is unavailable.

**Architecture:** The course publishes a compact knowledge bundle. A local retriever selects relevant chunks and passes them with current learner/course context to a provider-neutral tutor API. The WebLLM provider streams model output when WebGPU is supported; otherwise the UI remains usable and clearly exposes deterministic course navigation/help without pretending it is AI.

**Tech Stack:** Vanilla JavaScript/ES modules, WebLLM, WebGPU feature detection, existing TrillionAI course runtime, Node.js built-in test runner.

**Spec:** `docs/superpowers/specs/2026-10-20-multimodal-ai-tutor-platform-design.md`

## Global Constraints

- The core course must remain fully usable without AI, voice, XR, or video.
- No UI may advertise a capability that is only simulated.
- Prefer zero-recurring-cost/open-source components for launch.
- Tutor answers must be grounded in approved course content and identify the supporting module/source.
- Do not invent legal, tax, financial, regulatory, testimonial, revenue, or outcome claims.
- Learner notes are shared with the tutor only when the learner explicitly chooses to share them.
- Provider-specific details stay behind adapters so hosted inference can be added later without rewriting course content.

## Review Focus

- WebGPU is present but model initialization fails: UI must fall back without falsely reporting AI availability.
- A question has no matching course evidence: tutor must say the course does not contain enough information rather than improvise.
- Malformed/empty knowledge bundles: course must still render and tutor controls must fail closed.
- Very long learner questions/workbook context: context assembly must enforce deterministic size limits.
- Repeated initialization/navigation: tutor runtime must not duplicate panels, workers, event listeners, or model loads.

---

### Task 1: Capability profile

**Files:**
- Create: `platform/capabilities.js`
- Test: `tests/capabilities.test.mjs`

**Interfaces:**
- Produces: `detectCapabilities(env = globalThis) -> { webgpu, webgl, microphone, webxr, immersiveVr, reducedMotion }`
- Produces: `supportsLocalTutor(capabilities) -> boolean`

- [ ] **Step 1: Write failing tests** for supported/unsupported WebGPU, absent mediaDevices, reduced-motion preference, and absent XR.
- [ ] **Step 2: Run** `node --test tests/capabilities.test.mjs` and confirm failure because the module does not exist.
- [ ] **Step 3: Implement** `detectCapabilities` and `supportsLocalTutor` with feature detection only; do not request permissions.
- [ ] **Step 4: Run** `node --test tests/capabilities.test.mjs` and confirm PASS.
- [ ] **Step 5: Commit** `feat: add tutor capability detection`.

### Task 2: Starter course knowledge bundle

**Files:**
- Create: `courses/knowledge/ai-business-starter.json`
- Create: `scripts/build-starter-knowledge.mjs`
- Test: `tests/starter-knowledge.test.mjs`

**Interfaces:**
- Consumes: `courses/starter-course.js`, `courses/depth/starter-depth.js`, `courses/course-glossary.json`
- Produces: JSON object `{ courseId, title, version, chunks[] }`
- Each chunk: `{ id, module, title, text, sourceType, sourceLabel, sourceUrl? }`

- [ ] **Step 1: Write failing tests** asserting the bundle exists, has eight modules represented, contains non-empty source labels, and contains no unsupported income guarantees/testimonials.
- [ ] **Step 2: Run** `node --test tests/starter-knowledge.test.mjs` and confirm failure.
- [ ] **Step 3: Implement** the build script so it derives the bundle from approved course source instead of duplicating lesson prose by hand.
- [ ] **Step 4: Generate** `courses/knowledge/ai-business-starter.json` and rerun the tests to PASS.
- [ ] **Step 5: Commit** `feat: publish grounded starter tutor knowledge`.

### Task 3: Local retrieval and context assembly

**Files:**
- Create: `platform/tutor/course-retrieval.js`
- Test: `tests/course-retrieval.test.mjs`

**Interfaces:**
- Consumes: knowledge bundle from Task 2.
- Produces: `rankChunks(bundle, query, { moduleIndex, limit = 5 }) -> Chunk[]`
- Produces: `buildTutorContext({ chunks, learnerContext, maxChars = 12000 }) -> string`

- [ ] **Step 1: Write failing tests** proving pricing questions rank pricing/economics chunks above unrelated chunks, current-module ties are preferred, empty queries fail closed, and context is capped at 12,000 characters.
- [ ] **Step 2: Run** `node --test tests/course-retrieval.test.mjs` and confirm failure.
- [ ] **Step 3: Implement** deterministic token/term scoring with module boost and source labels; no remote service.
- [ ] **Step 4: Run** tests and confirm PASS.
- [ ] **Step 5: Commit** `feat: add local course retrieval`.

### Task 4: Tutor policy and provider contract

**Files:**
- Create: `platform/tutor/tutor-provider.js`
- Create: `platform/tutor/tutor-policy.js`
- Test: `tests/tutor-provider.test.mjs`
- Test: `tests/tutor-policy.test.mjs`

**Interfaces:**
- Produces: `createTutorRequest({ question, context, learnerState, mode }) -> TutorRequest`
- Provider contract: `provider.isAvailable() -> Promise<boolean>`; `provider.stream(request, handlers) -> Promise<void>`; `provider.dispose() -> Promise<void>`
- Policy: `buildSystemPrompt({ courseTitle, mode }) -> string`; `validateTutorAnswer({ answer, sources }) -> { ok, reason }`

- [ ] **Step 1: Write failing tests** for required grounding language, unsupported-source refusal behavior, assessment hinting instead of answer dumping, and empty-source rejection for substantive answers.
- [ ] **Step 2: Run** both test files and confirm failure.
- [ ] **Step 3: Implement** the provider-neutral request shape and policy helpers.
- [ ] **Step 4: Run** tests and confirm PASS.
- [ ] **Step 5: Commit** `feat: define grounded tutor provider contract`.

### Task 5: Real WebLLM provider

**Files:**
- Create: `platform/tutor/webllm-provider.js`
- Modify: `package.json`
- Test: `tests/webllm-provider.test.mjs`

**Interfaces:**
- Consumes: provider contract from Task 4 and capabilities from Task 1.
- Produces: `createWebLLMProvider({ modelId, engineFactory }) -> TutorProvider`
- Default production model ID must be configured in one exported constant, not scattered through UI code.

- [ ] **Step 1: Write failing tests** using an injected fake engine to prove initialization, token streaming, cancellation, one-time model load, initialization failure fallback, and disposal.
- [ ] **Step 2: Run** `node --test tests/webllm-provider.test.mjs` and confirm failure.
- [ ] **Step 3: Add** the WebLLM dependency and implement the adapter using lazy dynamic import so unsupported devices do not download the model/runtime.
- [ ] **Step 4: Run** tests and confirm PASS without requiring WebGPU in CI.
- [ ] **Step 5: Commit** `feat: add local WebLLM tutor provider`.

### Task 6: Tutor controller and honest fallback

**Files:**
- Create: `platform/tutor/tutor-controller.js`
- Create: `platform/tutor/course-guide-provider.js`
- Test: `tests/tutor-controller.test.mjs`

**Interfaces:**
- Consumes: Tasks 1-5.
- Produces: `createTutorController({ bundle, provider, fallbackProvider, learnerState })`
- Methods: `ask(question, handlers)`, `cancel()`, `setModule(index)`, `setSharedWorkbook(textOrNull)`, `dispose()`.
- Fallback provider returns deterministic course navigation/help and must identify itself to UI as `kind: 'course-guide'`, never `kind: 'ai'`.

- [ ] **Step 1: Write failing tests** for grounded retrieval before provider invocation, provider failure fallback, unsupported-device fallback, cancellation, long input trimming, and no duplicate initialization.
- [ ] **Step 2: Run** `node --test tests/tutor-controller.test.mjs` and confirm failure.
- [ ] **Step 3: Implement** controller and deterministic guide provider.
- [ ] **Step 4: Run** tests and confirm PASS.
- [ ] **Step 5: Commit** `feat: orchestrate grounded tutor runtime`.

### Task 7: Production Tutor UI in Starter course

**Files:**
- Create: `platform/tutor/tutor-ui.js`
- Create: `platform/tutor/tutor.css`
- Modify: `downloads/r/7f9c2a4e8b61-starter.html`
- Modify: `courses/gold-standard-starter.js`
- Test: `tests/starter-tutor-ui.test.mjs`

**Interfaces:**
- Consumes: Tutor controller from Task 6.
- Produces: one reusable `Ask Tutor` panel with streamed answer text, loading/model-download state, Stop control, explanation-depth actions, source/module references, and explicit capability/fallback labeling.

- [ ] **Step 1: Write failing DOM/static tests** asserting scripts/styles are wired once; no `AI Tutor` label appears when controller mode is course-guide; streamed source labels render; workbook sharing defaults off.
- [ ] **Step 2: Run** `node --test tests/starter-tutor-ui.test.mjs` and confirm failure.
- [ ] **Step 3: Implement** the UI and integrate it into the existing Gold Standard runtime without removing current workbook/progress behavior.
- [ ] **Step 4: Run** all tutor tests plus existing Gold Standard tests and confirm PASS.
- [ ] **Step 5: Commit** `feat: integrate real grounded tutor into starter course`.

### Task 8: Production qualification and release gate

**Files:**
- Create: `tests/tutor-production-gate.test.mjs`
- Modify: `.github/workflows/gold-standard-starter.yml`
- Modify: `courses/COURSE_QUALITY_STANDARD.md`

**Interfaces:**
- Consumes: all previous tasks.
- Produces: release gate proving the course has a genuine model-backed path on supported devices and an honest fallback everywhere else.

- [ ] **Step 1: Write failing release-gate tests** for knowledge bundle presence, provider wiring, dynamic WebLLM loading, source attribution, no fake-AI fallback label, and no paid-provider requirement.
- [ ] **Step 2: Run** `node --test tests/tutor-production-gate.test.mjs` and confirm failure before workflow changes.
- [ ] **Step 3: Add** the new tests to the course qualification workflow and document the Gold Standard tutor gate.
- [ ] **Step 4: Run** `node --test tests/*.test.mjs` locally and confirm all relevant tests PASS; then push and verify GitHub Actions actually executes runner steps.
- [ ] **Step 5: Commit** `test: gate Gold Standard tutor production readiness`.

## Handoff to later subsystem plans

After this plan ships, create and execute separate plans for:
1. real-time voice (`sherpa-onnx`/VAD/TTS + microphone/headset loop),
2. 3D/WebXR (`A-Frame`/Three.js/WebXR + tutor scene bridge),
3. rendered video pipeline (`Remotion`/FFmpeg + licensed free TTS),
4. final multimodal production qualification across real devices.

The tutor-provider and tutor-controller interfaces in this plan are the stable dependency those later plans must consume rather than bypass.
