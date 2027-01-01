# TrillionAI Multimodal AI Tutor Platform — Design

Date: 2026-10-20
Status: Proposed for implementation

## Purpose

Build a real reusable TrillionAI tutoring platform that gives every Gold Standard course genuine interactive AI tutoring, real-time voice conversation, real generated lesson videos, and genuine 3D/VR/XR learning experiences while keeping the launch stack free/open-source wherever practical.

This must be a production learning system, not a mock-up. Features must work for actual paying students and degrade honestly on devices that cannot run advanced local AI or XR.

## Product principles

1. The core course must always work on ordinary phones, tablets, laptops, and desktops.
2. AI, voice, video, and XR are additive enhancements and must never block course completion.
3. No UI may advertise a capability that is only simulated.
4. Prefer zero-recurring-cost/open-source components for launch.
5. Keep providers replaceable so paid services can be added later without rebuilding course content.
6. Keep learner data local where practical and ask for microphone permission only when voice mode is explicitly enabled.
7. The tutor must be grounded in the current course and must not invent course facts, guarantees, testimonials, or business outcomes.

## Recommended architecture

### 1. Tutor brain

Primary engine: WebLLM running a small quantized open model in-browser with WebGPU when supported.

Responsibilities:
- answer questions about the current course;
- explain at beginner, intermediate, or expert depth;
- inspect the learner's current module, selected lesson object, quiz state, and workbook context;
- provide hints rather than silently completing assessed work;
- stream responses into text and voice output;
- expose a provider-neutral adapter so a hosted model can be added later.

Fallbacks:
- if WebGPU/local model cannot load, the course remains fully usable;
- text guidance falls back to deterministic course navigation and explanation prompts until a supported hosted/free inference route is configured;
- no fake "AI" label on deterministic fallback responses.

### 2. Course grounding / retrieval

Each course publishes a compact machine-readable knowledge bundle derived from approved course content:
- modules and lesson text;
- glossary;
- examples;
- official source links;
- pass gates;
- quiz explanations;
- downloadable-resource metadata;
- visual/XR object descriptions.

The tutor runtime chunks and indexes this bundle locally. A learner question is matched to the most relevant chunks. The model receives only relevant course context plus the current lesson state.

Grounding rules:
- answer from retrieved course material first;
- say when the course does not contain the answer;
- distinguish official-source guidance from tutor explanation;
- never invent legal, tax, medical, financial, or regulatory facts;
- never promise revenue or outcomes;
- show the learner which module/source the answer came from.

### 3. Real-time voice interaction

Primary launch stack:
- Voice activity detection: Silero VAD or sherpa-onnx VAD where supported;
- Speech-to-text: sherpa-onnx streaming recognition in WASM/ONNX;
- Text-to-speech: Piper-compatible local browser TTS using commercially suitable voice models;
- Audio routing: browser MediaDevices/Web Audio APIs with explicit user permission;
- Interruption: stop tutor playback when the learner begins speaking;
- Input modes: hands-free conversation, push-to-talk, mute, and text fallback.

Voice flow:

Learner microphone -> VAD -> streaming speech recognition -> grounded tutor -> streamed response text -> local TTS -> earphones/headset speakers.

The tutor UI must show live transcription so the learner can see what was heard and correct mistakes before an assessed action is recorded.

Privacy:
- microphone remains off until the learner enables voice mode;
- local processing is preferred;
- do not store raw microphone audio by default;
- provide a visible mute state;
- allow text-only use at all times.

### 4. VR/XR and 3D learning

Primary engine: A-Frame + Three.js + WebXR.

The first reusable environment is the TrillionAI Learning Space. The AI Business Starter Kit receives a Business Launch System scene containing interactive stations for:
- Customer;
- Problem;
- Evidence;
- Competitors;
- Offer;
- Price;
- Compliance/setup;
- Checkout/delivery;
- Launch/metrics;
- 30-day execution.

Interaction:
- desktop/mobile: mouse/touch 3D explore mode;
- compatible headset: genuine immersive WebXR session;
- controller/hand ray selection where supported;
- optional seated mode;
- reduced-motion mode;
- clear Exit XR control;
- readable spatial UI at comfortable distances.

Tutor integration:
- the tutor receives the currently selected XR object and scene context;
- a learner can point at an object and ask a question by voice;
- the tutor can highlight, animate, or focus relevant scene objects while explaining;
- assessment-critical content always remains available outside XR.

No "Enter VR" control is shown if immersive WebXR is not actually available. Unsupported devices get "Explore in 3D" instead.

### 5. Real video generation

Launch pipeline:
- Remotion for programmatic lesson composition and motion graphics;
- FFmpeg for encoding, audio/video assembly, compression, and derivative formats;
- local/open TTS such as Piper where the selected voice licence permits commercial use;
- existing TrillionAI diagrams, screenshots, examples, and course data as source assets.

For each lesson/module the pipeline can render:
- 16:9 lesson video;
- 9:16 short-form derivative;
- captions/subtitles;
- transcript;
- poster thumbnail;
- silent/accessible visual fallback where required.

Generated videos are real media files stored with the course, not animated text pretending to be a video.

A course only advertises video lessons after the expected rendered files exist and pass validation.

### 6. Capability detection

At runtime the platform builds a capability profile:
- WebGPU available;
- sufficient local model capability;
- microphone available/permission state;
- speech runtime available;
- local TTS available;
- WebGL available;
- immersive WebXR available;
- reduced-motion preference.

The UI exposes only capabilities that can actually work on that device.

Example:
- high-end desktop/Quest: local AI + voice + 3D + immersive XR;
- ordinary laptop: local AI + voice + 3D;
- capable phone: text/voice tutor + 3D where practical;
- constrained device: normal course + quizzes + workbook + downloads.

### 7. Shared platform modules

Proposed reusable structure:

- `platform/tutor/tutor-provider.js` — provider-neutral tutor interface
- `platform/tutor/webllm-provider.js` — local model implementation
- `platform/tutor/course-retrieval.js` — grounding and local retrieval
- `platform/tutor/tutor-policy.js` — answer/assessment safety rules
- `platform/voice/voice-controller.js` — conversation state machine
- `platform/voice/stt-provider.js` — speech recognition adapter
- `platform/voice/tts-provider.js` — speech synthesis adapter
- `platform/voice/vad-provider.js` — voice activity detection adapter
- `platform/xr/xr-runtime.js` — WebXR/A-Frame integration
- `platform/xr/tutor-scene-bridge.js` — current-object/context bridge
- `platform/video/` — render templates and generation scripts
- `platform/capabilities.js` — device feature detection
- `courses/knowledge/<course>.json` — grounded tutor knowledge bundles
- `courses/xr/<course>/` — per-course scene data/assets
- `courses/video/<course>/` — scripts, manifests, captions and rendered outputs

Exact paths can be adjusted during implementation to fit existing repository conventions.

### 8. Learner state and memory

Launch version:
- preserve current on-device course progress;
- tutor receives only the learner state relevant to the current course;
- store text notes/preferences locally unless the user explicitly chooses a future synced account feature;
- do not retain raw microphone recordings.

Tutor memory includes:
- current module;
- completed modules;
- quiz outcomes;
- learner-selected explanation depth;
- recent conversation summary;
- current XR object/scene;
- workbook content only when the learner chooses to share it with the tutor.

### 9. UX

Tutor surfaces:
- `Ask Tutor` text panel;
- `Talk to Tutor` voice control;
- microphone status/transcription;
- Stop/interrupt response;
- Explain simply / Go deeper / Give example / Quiz me / Help me fix this;
- source/module reference beneath substantive answers.

XR adds a spatial tutor presence/indicator but does not require a photorealistic avatar for launch. Voice + contextual spatial feedback is the priority.

### 10. Testing and release gates

A Gold Standard release must verify real behavior, not button existence.

Automated tests:
- capability detection;
- retrieval returns relevant course chunks;
- tutor rejects unsupported claims;
- streaming tutor provider interface;
- microphone permission state handling;
- transcript state machine;
- TTS start/stop/interruption behavior;
- XR feature detection and non-XR fallback;
- required video manifest/files exist;
- rendered video metadata is valid;
- no paid-provider dependency is required for core launch mode.

Manual device matrix:
- current iPhone/Safari;
- Android/Chrome;
- desktop Chrome/Edge/Safari where applicable;
- a real WebXR headset such as Meta Quest before advertising immersive VR;
- Bluetooth/wired headset microphone;
- keyboard-only and text-only accessibility path.

Release gates:
- AI Coach must produce real model-generated grounded answers on at least one supported production configuration;
- voice mode must complete a real spoken question -> transcript -> answer -> spoken reply loop;
- headset mode must enter a genuine immersive WebXR session on tested supported hardware before being advertised;
- lesson video claims require actual rendered playable media;
- unsupported devices must receive honest fallback UI with no dead controls.

## First implementation target: AI Business Starter Kit

The existing Gold Standard Starter course becomes the integration pilot.

Milestone A — shared capability and tutor foundation
- feature detection;
- knowledge bundle generation;
- retrieval;
- WebLLM adapter;
- text Tutor UI;
- grounding tests.

Milestone B — real-time voice
- VAD/STT/TTS adapters;
- browser microphone flow;
- streaming conversation UI;
- interruption and mute;
- earphone/headset testing.

Milestone C — 3D/XR
- Business Launch System 3D scene;
- desktop/mobile explore mode;
- WebXR immersive entry;
- tutor scene context bridge;
- headset voice conversation.

Milestone D — video pipeline
- reusable Remotion template;
- Piper narration adapter;
- FFmpeg render/export;
- first eight real lesson videos;
- vertical derivatives and captions.

Milestone E — qualification
- mobile/desktop/headset matrix;
- accessibility;
- performance budgets;
- truthful product-page capability copy;
- production deploy.

## Cost policy

Baseline must run without mandatory paid AI, TTS, video-generation, or XR SaaS subscriptions.

Free/open components may still consume the learner's/device's compute and bandwidth. If later usage, quality, or device compatibility justifies paid infrastructure, providers can be added behind the same interfaces without changing course content.

## Deferred from first production version

- photorealistic talking avatars;
- cloud account sync of tutor conversations;
- continuous raw-audio storage;
- multiplayer classrooms;
- paid hosted model as a mandatory dependency;
- VR-only assessed material.

## Success definition

The pilot is successful when a paying learner can open the AI Business Starter Kit on supported hardware, ask a real course question to a genuine AI model, talk to it through a microphone and hear a generated spoken answer, enter a real interactive 3D learning experience and genuine WebXR on tested headset hardware, watch actual rendered course videos, and still complete the entire course normally on devices that do not support those enhancements.
