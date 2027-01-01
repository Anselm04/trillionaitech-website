# TrillionAI Core — Architecture Contract

## North star

**Future technology changes should upgrade TrillionAI, not force TrillionAI to be rebuilt.**

TrillionAI owns the educational system. External engines, models, runtimes, cloud services and hardware integrations are replaceable implementation details behind TrillionAI-owned interfaces.

## Ownership boundary

TrillionAI-owned product logic includes:

- curriculum/course representation and compilation;
- knowledge retrieval and grounding;
- tutor orchestration and teaching policy;
- learner state, mastery and adaptation;
- assessment, evidence gates and certification;
- voice conversation orchestration;
- spatial/XR lesson semantics and tutor context;
- media/storyboard generation orchestration;
- capability detection and fallback policy;
- analytics/event semantics;
- entitlement-aware educational delivery;
- TrillionAI data formats and provider contracts.

Open-source or third-party technology may implement low-level capabilities, but must not define these product-level interfaces.

## Replaceable adapter rule

Every external engine must sit behind a TrillionAI-owned adapter. Examples:

- local/hosted LLM -> `TutorProvider`
- speech recognition -> `SpeechRecognitionProvider`
- speech synthesis -> `SpeechSynthesisProvider`
- voice activity detection -> `VoiceActivityProvider`
- XR renderer -> `SpatialRuntimeProvider`
- media encoder -> `MediaEncoderProvider`
- storage/sync -> `LearnerStateProvider`

No course content or learner workflow may call a vendor-specific API directly when a TrillionAI interface exists.

## Portable core

High-value algorithms that benefit from native performance, deterministic execution, security or reuse across platforms should progressively move into **Trillion Core**, implemented primarily in Rust and exposed through stable bindings:

- WebAssembly for browsers;
- native libraries for mobile/desktop/headset applications;
- server/edge builds where appropriate.

TypeScript remains the browser experience/orchestration language. Flutter/Dart remains suitable for cross-platform applications. C/C++ is reserved for specialised low-level GPU, inference or media integration where it provides a concrete advantage.

The architecture is deliberately multi-language: intellectual property is defined by TrillionAI interfaces and algorithms, not by forcing every component into one programming language.

## Education-first data formats

TrillionAI formats must describe educational meaning independently of today’s UI or hardware. Planned stable concepts include:

- `TrillionCourse` — concepts, lessons, prerequisites, examples, exercises, sources and outcomes;
- `TrillionKnowledge` — tutor-ready grounded knowledge and provenance;
- `TrillionLearnerState` — progress, mastery, preferences and permitted memory;
- `TrillionTutorProtocol` — learner question, context, grounded sources, answer stream and tutor actions;
- `TrillionScene` — spatial learning objects, relationships, interactions and accessibility alternatives;
- `TrillionMedia` — storyboard, narration, visuals, captions and render instructions.

A course must remain usable when the presentation technology changes from web pages to native apps, voice, AR/XR, future headsets or future interfaces.

## Dependency rule

A dependency is acceptable when all of the following are true:

1. its licence permits the intended commercial use;
2. TrillionAI owns the interface around it;
3. its replacement does not require rewriting course content or learner workflows;
4. failure/unavailability has an honest fallback where the feature is optional;
5. sensitive data exposure is understood and minimised;
6. a strategic migration path exists if the dependency becomes expensive, unavailable or technologically obsolete.

## Current AI tutor example

The initial local tutor uses WebLLM only behind `TutorProvider`. Course retrieval, tutor policy, learner context, fallback behaviour, source attribution and the UI contract are TrillionAI code. Replacing WebLLM later must not require rewriting the course knowledge or customer experience.

## Expansion rule

Before making a foundational architectural choice, ask:

> Would this still make sense if TrillionAI eventually taught every major field of human knowledge to millions of learners across phones, computers, classrooms, AI devices and XR?

If not, keep it outside the foundation or put it behind a replaceable adapter.
