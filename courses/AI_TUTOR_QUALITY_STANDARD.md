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

## Production qualification

Before release, automated checks must prove knowledge-bundle presence, source attribution, provider wiring, lazy model loading, honest fallback labelling, and absence of a required paid AI provider.

Manual qualification must also prove that a genuine model-backed tutor can answer a real course question on a supported device. A model download button, simulated animation, canned response, or UI label is not sufficient evidence.

This standard is part of the TrillionAI Gold Standard course release gate. If the genuine model-backed path is not working, the product must fall back honestly and must not claim that the unavailable capability is operating.
