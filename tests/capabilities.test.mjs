import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCapabilities, supportsLocalTutor } from '../platform/capabilities.js';

function env(overrides = {}) {
  return {
    navigator: {},
    matchMedia: () => ({ matches: false }),
    document: { createElement: () => ({ getContext: () => null }) },
    ...overrides,
  };
}

test('detects supported WebGPU and enables the local tutor', async () => {
  const caps = await detectCapabilities(env({ navigator: { gpu: {} } }));
  assert.equal(caps.webgpu, true);
  assert.equal(supportsLocalTutor(caps), true);
});

test('does not request microphone permission and reports mediaDevices capability only', async () => {
  let requested = false;
  const caps = await detectCapabilities(env({ navigator: { mediaDevices: { getUserMedia() { requested = true; throw new Error('must not be called'); } } } }));
  assert.equal(caps.microphone, true);
  assert.equal(requested, false);
});

test('reports reduced-motion preference', async () => {
  const caps = await detectCapabilities(env({ matchMedia: q => ({ matches: q === '(prefers-reduced-motion: reduce)' }) }));
  assert.equal(caps.reducedMotion, true);
});

test('fails closed when XR is absent', async () => {
  const caps = await detectCapabilities(env());
  assert.equal(caps.webxr, false);
  assert.equal(caps.immersiveVr, false);
});

test('checks immersive-vr support without throwing', async () => {
  const caps = await detectCapabilities(env({ navigator: { xr: { isSessionSupported: async mode => mode === 'immersive-vr' } } }));
  assert.equal(caps.webxr, true);
  assert.equal(caps.immersiveVr, true);
});
