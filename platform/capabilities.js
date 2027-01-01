export async function detectCapabilities(env = globalThis) {
  const nav = env?.navigator || {};
  const doc = env?.document;

  let webgl = false;
  try {
    const canvas = doc?.createElement?.('canvas');
    webgl = Boolean(canvas?.getContext?.('webgl2') || canvas?.getContext?.('webgl'));
  } catch (_) {
    webgl = false;
  }

  const webgpu = Boolean(nav.gpu);
  const microphone = Boolean(nav.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function');
  const webxr = Boolean(nav.xr);
  let immersiveVr = false;

  if (webxr && typeof nav.xr.isSessionSupported === 'function') {
    try {
      immersiveVr = Boolean(await nav.xr.isSessionSupported('immersive-vr'));
    } catch (_) {
      immersiveVr = false;
    }
  }

  let reducedMotion = false;
  try {
    reducedMotion = Boolean(env?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch (_) {
    reducedMotion = false;
  }

  return { webgpu, webgl, microphone, webxr, immersiveVr, reducedMotion };
}

export function supportsLocalTutor(capabilities = {}) {
  return capabilities.webgpu === true;
}
