# TrillionAI Tech video standard

TrillionAI Tech does not describe an animation, slideshow, scripted text panel, placeholder, or simulated player as an AI-generated video lesson.

## Ownership architecture

TrillionAI owns the media project schema, storyboard timing, course-grounded teaching text, caption/transcript generation, release manifest, quality gates and delivery workflow. Renderers, encoders and speech engines are replaceable implementation adapters underneath that system.

No paid third-party video-generation API is required for the free-first launch configuration. HeyGen is not part of the launch pipeline.

## Requirements for a real lesson video

A real video lesson must:

- exist as a rendered playable media file, not merely a browser animation;
- teach approved course content and avoid invented claims, testimonials, legal conclusions or outcome guarantees;
- use a broadly compatible codec/container for the supported customer devices;
- include captions and a text transcript;
- remain optional so the complete written course can still be completed if video is unavailable;
- be protected by the same paid-course entitlement as the lesson it belongs to;
- support normal browser playback and seeking;
- stay within the production delivery size budget or be re-encoded before release;
- have its actual codec, dimensions, duration and non-empty file size checked after rendering.

If narration is added, generated voice must use a commercially suitable model/licence, and the audio provider must sit behind a TrillionAI-owned interface. Synthetic presenters or voices must never impersonate a real person.

## Derivatives

The same TrillionAI media project may produce multiple genuine outputs, including:

- 16:9 lesson video;
- 9:16 short-form recap;
- WebVTT captions;
- SRT captions;
- printable/readable transcript;
- future audio-only or alternate-accessibility outputs.

A derivative counts only after its file is rendered and validated.

## Customer UI truthfulness

The course player must not appear merely because video source code exists. It may render only after a validated production manifest is available and all required asset references are present. If the manifest or video is unavailable, the learner receives the complete written lesson without a dead or fake premium control.

## Production qualification

Before a course can advertise video lessons, automated evidence must prove:

1. the expected number of lesson and derivative files were actually rendered;
2. each media file is non-empty and has the expected video codec;
3. each lesson has captions and a transcript;
4. protected delivery works with browser byte-range playback;
5. media files meet the direct-playback size budget;
6. deployment publishes referenced assets before the manifest;
7. no mandatory paid video-generation provider is present.

A real supported-device playback check is also required before describing the feature as production qualified.

## Release rule

Do not advertise video, AI tutoring, voice, VR/XR or another premium feature unless that feature actually works in the customer-delivered product. A future capability, source implementation, design mock, placeholder button, scripted simulation or unexecuted build pipeline does not count as shipped functionality.
