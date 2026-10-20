# TrillionAI Tutor quality and truthfulness standard

A course may advertise an **AI Tutor** only when a genuine model-backed path is implemented and qualified on at least one supported production configuration.

## Non-negotiable release rules

- A deterministic search, navigation, scripted response, rules engine, or static FAQ must not be marketed or labelled as AI.
- When local model inference is unavailable or fails, the interface must identify the fallback as **Course Guide**, not AI Tutor.
- Tutor answers must be grounded in approved course knowledge and show the learner the supporting module or source label.
- When the approved course material does not contain enough evidence to answer safely, the tutor must say so instead of inventing an answer.
- Legal, tax, medical, financial, regulatory, testimonial, revenue, and outcome claims must never be fabricated.
- Assessed work should receive explanation and hints rather than silent answer dumping that defeats the assessment.
- Learner workbook text is private by default and is shared with the tutor only after explicit learner choice.
- The course must remain fully usable if AI inference, WebGPU, voice, XR, or other optional capability is unavailable.
- Provider-specific runtimes must sit behind TrillionAI-owned interfaces so the educational workflow is not structurally dependent on one vendor.
- A paid third-party AI API must not be required for the free-first launch configuration.

## Real-time voice tutor rules

- Microphone permission must never be requested during page load. It may only be requested after an explicit learner action such as **Start voice**.
- Voice recognition and speech synthesis must sit behind TrillionAI-owned provider interfaces and be replaceable without changing the tutor or course architecture.
- The free-first production path must not require a paid speech-recognition or speech-synthesis API.
- Spoken questions must use the same grounded `TrillionAI Tutor` controller as typed questions. Voice must never create an ungrounded parallel answer path.
- Local/on-device speech processing is preferred. If a future remote speech provider is offered, the learner must be told that audio leaves the device before that provider is enabled.
- Learners must always have visible **Mute**, **Stop speaking**, and **End voice** controls when a voice session is active.
- Tutor speech must be interruptible. A learner speaking or selecting **Stop speaking** must be able to cancel current playback.
- If permission is denied, a model fails to load, audio hardware changes, or recognition fails, microphone tracks must be stopped and the text tutor must continue to work.
- Headphones, wired headsets and XR headset audio should use the same voice-session interface rather than bespoke tutor implementations.
- Voice must not be marketed as working merely because controls exist. A genuine microphone → recognition → grounded tutor → generated speech loop must be manually qualified on a supported device first.

## Production qualification

Before release, automated checks must prove knowledge-bundle presence, source attribution, provider wiring, lazy model loading, honest fallback labelling, absence of a required paid AI provider, explicit microphone permission, protected voice assets, grounded voice routing, interruptibility, and absence of a required paid speech API.

Manual qualification must also prove that a genuine model-backed tutor can answer a real course question on a supported device. Voice qualification additionally requires a real microphone utterance to be transcribed locally, routed through the grounded tutor, and spoken back through a genuine speech-synthesis runtime. A model download button, simulated animation, canned response, browser-cloud speech path, or UI label is not sufficient evidence.

This standard is part of the TrillionAI Gold Standard course release gate. If the genuine model-backed or voice path is not working, the product must fall back honestly and must not claim that the unavailable capability is operating.
