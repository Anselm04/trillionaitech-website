# Real-Time Voice Tutor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add genuine microphone-to-tutor-to-spoken-response interaction to the TrillionAI Tutor while keeping speech technology replaceable, local-first, private by default, and usable with ordinary earphones/microphones and compatible XR headsets.

**Architecture:** TrillionAI owns a provider-neutral voice session controller. Audio capture, voice activity detection, speech recognition and speech synthesis are separate adapters. The first production path uses open-source/local-capable speech engines; the tutor controller remains the reasoning layer, so voice never bypasses grounding, learner context, assessment policy or source attribution.

**Tech Stack:** Web Audio / MediaDevices, JavaScript ES modules, WASM/ONNX-compatible open-source speech adapters, existing TrillionAI tutor controller, Node.js built-in tests.

**Spec:** `docs/superpowers/specs/2026-10-20-multimodal-ai-tutor-platform-design.md`

## Global Constraints

- Voice is optional; the complete course and text tutor remain usable without microphone permission.
- Microphone permission is requested only after an explicit learner action.
- Voice audio must not be uploaded to a paid third-party speech service in the free-first launch path.
- Speech recognition, VAD and TTS sit behind TrillionAI-owned interfaces and are replaceable.
- Voice questions must pass through the existing grounded tutor controller; voice never gets a separate ungrounded answer path.
- Learner workbook text remains private unless explicitly shared.
- Tutor speech must be interruptible by the learner.
- Unsupported devices get an honest text-only fallback, never a fake voice control.
- Headsets and earphones use normal browser audio input/output APIs first; XR integration later consumes the same voice session controller.

## Review Focus

- Learner denies microphone permission: text tutor continues normally and voice UI explains the state.
- Recognition engine fails after permission is granted: audio tracks are stopped and no hanging microphone indicator remains.
- Learner interrupts tutor speech: synthesis stops immediately and listening can resume.
- Duplicate UI boot/navigation: one voice session, one microphone stream and one set of listeners only.
- Headset/earphone devices change during a session: current stream fails safely and can be restarted explicitly.

---

### Task 1: TrillionAI voice provider contracts

**Files:**
- Create: `platform/voice/voice-provider.js`
- Test: `tests/voice-provider.test.mjs`

**Interfaces:**
- `createSpeechRecognitionRequest({ language, sampleRate, interim })`
- Recognition provider: `isAvailable()`, `start(stream, handlers)`, `stop()`, `dispose()`
- Speech provider: `isAvailable()`, `speak(text, options)`, `stop()`, `dispose()`
- VAD provider: `isAvailable()`, `start(stream, handlers)`, `stop()`, `dispose()`

- [ ] Write failing contract/validation tests.
- [ ] Run `node --test tests/voice-provider.test.mjs` and confirm failure.
- [ ] Implement provider-neutral contracts with no vendor names in public interfaces.
- [ ] Run the test and confirm PASS.
- [ ] Commit `feat: define TrillionAI voice provider contracts`.

### Task 2: Explicit microphone capture lifecycle

**Files:**
- Create: `platform/voice/microphone.js`
- Test: `tests/microphone.test.mjs`

**Interfaces:**
- `createMicrophoneController({ mediaDevices })`
- Methods: `request()`, `getStream()`, `stop()`, `dispose()`.

- [ ] Write failing tests proving no permission request occurs during construction, one stream is reused, all tracks stop on shutdown, and denied permission remains recoverable.
- [ ] Run and confirm failure.
- [ ] Implement explicit `getUserMedia({audio:true,video:false})` capture only after `request()`.
- [ ] Run and confirm PASS.
- [ ] Commit `feat: add explicit microphone lifecycle`.

### Task 3: Open-source local speech-recognition adapter

**Files:**
- Create: `platform/voice/local-stt-provider.js`
- Test: `tests/local-stt-provider.test.mjs`

**Interfaces:**
- `createLocalSTTProvider({ runtimeFactory, modelConfig }) -> RecognitionProvider`
- Runtime is injected so production can use sherpa-onnx/WASM today and a TrillionAI runtime later without changing the controller.

- [ ] Write failing tests for lazy runtime initialization, partial/final transcript events, one model load, stop/dispose and initialization failure.
- [ ] Run and confirm failure.
- [ ] Implement adapter around an injected open-source runtime boundary; no paid API calls.
- [ ] Run and confirm PASS without microphone hardware.
- [ ] Commit `feat: add local speech recognition adapter`.

### Task 4: Local voice activity detection

**Files:**
- Create: `platform/voice/vad-provider.js`
- Test: `tests/vad-provider.test.mjs`

**Interfaces:**
- `createVADProvider({ audioContextFactory, threshold, silenceMs }) -> VADProvider`
- Emits `onSpeechStart`, `onSpeechEnd`, and optional level updates.

- [ ] Write failing deterministic tests using injected analyser samples.
- [ ] Run and confirm failure.
- [ ] Implement local Web Audio energy-based VAD behind the provider interface, with thresholds configurable for later replacement by a neural VAD.
- [ ] Run and confirm PASS.
- [ ] Commit `feat: add local tutor voice activity detection`.

### Task 5: Local speech-synthesis adapter

**Files:**
- Create: `platform/voice/local-tts-provider.js`
- Test: `tests/local-tts-provider.test.mjs`

**Interfaces:**
- `createLocalTTSProvider({ runtimeFactory, voiceConfig, audioOutput }) -> SpeechProvider`
- Production runtime remains adapter-based so Piper/ONNX or a future TrillionAI voice engine can be substituted.

- [ ] Write failing tests for lazy load, generated audio playback, interruption, disposal and unavailable runtime.
- [ ] Run and confirm failure.
- [ ] Implement the provider boundary without paid APIs.
- [ ] Run and confirm PASS.
- [ ] Commit `feat: add local tutor speech synthesis adapter`.

### Task 6: Real-time voice session controller

**Files:**
- Create: `platform/voice/voice-session-controller.js`
- Test: `tests/voice-session-controller.test.mjs`

**Interfaces:**
- `createVoiceSessionController({ microphone, vad, recognition, speech, tutor })`
- Methods: `start()`, `stop()`, `mute()`, `unmute()`, `interrupt()`, `dispose()`.
- Events: `onState`, `onTranscript`, `onTutorText`, `onError`.

- [ ] Write failing tests for listen → transcript → grounded tutor ask → spoken response, learner interruption, denied permission, recognition failure, and cleanup.
- [ ] Run and confirm failure.
- [ ] Implement the state machine; tutor answers always come from the existing `createTutorController` path.
- [ ] Run and confirm PASS.
- [ ] Commit `feat: orchestrate real-time TrillionAI voice tutoring`.

### Task 7: Voice controls in the paid Starter course

**Files:**
- Create: `platform/voice/voice-ui.js`
- Create: `platform/voice/voice.css`
- Modify: `downloads/r/7f9c2a4e8b61-starter.html`
- Modify: `platform/tutor/tutor-ui.js`
- Modify: `workers/course-gate.js`
- Test: `tests/starter-voice-ui.test.mjs`

**Interfaces:**
- Adds explicit `Start voice`, `Mute`, `Stop speaking` controls and transcript/status region.
- Voice controls appear only when microphone capability exists; engine/runtime readiness is reported honestly.

- [ ] Write failing static/UI tests for opt-in microphone use, no autoplay capture, honest unsupported state, one wiring instance and protected voice assets.
- [ ] Run and confirm failure.
- [ ] Integrate voice session controller with the existing tutor instance rather than creating a second tutor.
- [ ] Run tutor + voice UI tests and confirm PASS.
- [ ] Commit `feat: add real-time voice interface to Starter tutor`.

### Task 8: Voice production gate

**Files:**
- Create: `tests/voice-production-gate.test.mjs`
- Modify: `.github/workflows/gold-standard-starter.yml`
- Modify: `courses/AI_TUTOR_QUALITY_STANDARD.md`

**Interfaces:**
- Release gate proves explicit permission, protected voice assets, no paid speech API requirement, grounded tutor path, interruptibility and honest fallback.

- [ ] Write failing production-gate tests.
- [ ] Run and confirm failure.
- [ ] Wire tests into qualification workflow and document real voice requirements.
- [ ] Run `npm test` in a working Node environment and require zero failures before declaring voice complete.
- [ ] Keep GitHub Actions infrastructure failures separate from product-code failures.
- [ ] Commit `test: gate real-time voice tutor readiness`.

## Handoff

After this plan is qualified, the XR plan consumes `createVoiceSessionController` directly so headset microphones and speakers use the same grounded tutor conversation loop. The video subsystem remains independent and follows XR.