# TrillionAI Video Generation Foundation Implementation Plan

**Goal:** Generate real lesson videos and short-form derivatives from TrillionAI course data using TrillionAI-owned media schemas/orchestration with replaceable render/encode adapters.

**Architecture:** TrillionAI owns `TrillionMediaProject`, storyboard timing, narration/caption data, quality gates and delivery manifests. FFmpeg is a replaceable encoder primitive. Remotion may be added as an optional renderer adapter later, but it is not the TrillionAI media architecture. The first renderer is deterministic Node-generated SVG frames + FFmpeg, so the pipeline can create genuine MP4/WebM media without a paid video SaaS.

## Non-negotiables

- A lesson is advertised as video only after playable media files exist and pass validation.
- Every video has captions and a transcript.
- 16:9 lesson output and 9:16 social derivative are generated from the same project data.
- Narration sits behind a TrillionAI audio-provider interface; launch can reuse locally generated speech assets.
- No HeyGen and no mandatory paid video API.
- The course remains complete without video playback.
- Video source data is course-grounded; no invented claims, testimonials or outcomes.

## Tasks

1. Add `platform/video/media-schema.js` and validation tests.
2. Add `platform/video/storyboard.js` to compile lesson/module content into timed visual scenes.
3. Add `platform/video/svg-frame-renderer.js` for branded deterministic frames.
4. Add `platform/video/ffmpeg-encoder.js` with a provider-neutral encoder contract and command generation.
5. Add `platform/video/captions.js` for WebVTT/SRT/transcript output.
6. Add `courses/video/ai-business-starter-video-projects.js` for eight module projects.
7. Add `scripts/render-course-videos.mjs` to render real 16:9 and 9:16 media.
8. Add course manifest/UI that exposes videos only when validated outputs exist.
9. Add production gates requiring real files, duration, codecs, captions and no paid API dependency.
