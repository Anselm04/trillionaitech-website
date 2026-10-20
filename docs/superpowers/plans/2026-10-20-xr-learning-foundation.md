# TrillionAI Native XR Learning Foundation Implementation Plan

**Goal:** Build a genuine interactive 3D + WebXR learning layer for the AI Business Starter Kit while keeping TrillionAI's scene model, tutor context, interaction logic and runtime contracts proprietary and provider-neutral.

**Architecture:** TrillionAI owns a `TrillionScene` schema and native runtime. The launch renderer uses browser WebGL2 and WebXR directly so A-Frame/Three.js are optional future adapters rather than structural dependencies. The same scene data must support ordinary-screen 3D exploration and immersive WebXR. The grounded tutor receives the selected scene object and may answer by text or the existing voice session.

## Non-negotiables

- The entire course remains usable without XR.
- `Enter VR` is shown only when `immersive-vr` is actually supported.
- Unsupported devices get honest fallback UI; no fake VR button.
- No assessed knowledge exists only in XR.
- TrillionAI owns scene schema, selection state and tutor-scene bridge.
- No headset vendor API is required for the core architecture.
- Reduced-motion and seated-friendly defaults are supported.
- Current scene/object context must flow through the existing grounded tutor path.

## Tasks

### 1. Scene schema and pilot data
- Add `platform/xr/scene-schema.js`.
- Add `courses/xr/ai-business-starter-scene.js` with the ten Business Launch System stations.
- Add deterministic validation tests.

### 2. XR capability detection
- Add `platform/xr/xr-capabilities.js`.
- Detect WebGL2, immersive WebXR and reduced-motion preference independently.
- Never infer immersive support from user-agent strings.

### 3. Tutor scene bridge
- Add `platform/xr/tutor-scene-bridge.js`.
- Selected scene object updates the existing tutor controller through `setXRContext`.
- Voice continues to use the same tutor controller, so headset questions inherit scene context automatically.

### 4. Native 3D renderer
- Add `platform/xr/native-webgl-renderer.js`.
- Render real 3D station geometry using WebGL2.
- Add orbit/zoom controls and object selection.
- Expose selected-object callback and focus/highlight API.

### 5. Native WebXR session
- Add `platform/xr/webxr-session.js`.
- Request genuine `immersive-vr`, create XRWebGLLayer, use local-floor reference space, render stereo views and exit cleanly.
- Reuse the same scene renderer and selection bridge.

### 6. Course UI integration
- Add `platform/xr/xr-runtime.js`, `platform/xr/xr-ui.js`, `platform/xr/xr.css`.
- Add `Explore in 3D` on WebGL-capable devices.
- Add `Enter VR` only after real WebXR capability check.
- Add selected-station information and `Ask Tutor about this` integration.

### 7. Paid-access and qualification gate
- Protect all `/platform/xr/` and `/courses/xr/` assets behind Starter entitlement.
- Add production-gate tests for no fake VR controls, fallback behavior, scene/tutor context, and WebXR session requirements.
- Add XR files to the Gold Standard workflow syntax/tests.

### 8. Hardware qualification
- Do not market immersive VR as live until a genuine headset test proves session entry, selection, exit, readable spatial UI and voice/tutor continuity.
