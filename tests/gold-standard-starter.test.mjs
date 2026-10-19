import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const jsPath = 'courses/gold-standard-starter.js';
const cssPath = 'courses/gold-standard-starter.css';
const pagePath = 'downloads/r/7f9c2a4e8b61-starter.html';

test('pilot page wires the Gold Standard experience', () => {
  const html = fs.readFileSync(pagePath, 'utf8');
  assert.match(html, /gold-standard-starter\.css/);
  assert.match(html, /gold-standard-starter\.js/);
  assert.match(html, /data-gold-standard="starter"/);
});

test('Gold Standard stylesheet contains interactive, gamification and immersive surfaces', () => {
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const marker of [
    '.gold-dashboard',
    '.gold-progress',
    '.gold-xp',
    '.gold-badge',
    '.gold-quiz',
    '.gold-assistant',
    '.gold-visual',
    '.gold-video',
    '.gold-vr-toggle',
    '@media print'
  ]) assert.ok(css.includes(marker), `missing CSS marker ${marker}`);
});

test('Gold Standard runtime exposes deterministic progress and reward helpers', () => {
  const source = fs.readFileSync(jsPath, 'utf8');
  const storage = new Map();
  const context = {
    window: {},
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    },
    navigator: {},
    document: { readyState: 'loading', addEventListener() {} },
    console
  };
  context.window.localStorage = context.localStorage;
  context.window.navigator = context.navigator;
  context.window.document = context.document;
  vm.runInNewContext(source, context, { filename: jsPath });
  const api = context.window.TrillionGoldCourse;
  assert.ok(api, 'TrillionGoldCourse API missing');
  assert.equal(api.progressPercent(0, 8), 0);
  assert.equal(api.progressPercent(4, 8), 50);
  assert.equal(api.progressPercent(8, 8), 100);
  assert.equal(api.xpFor({ completedModules: 3, quizCorrect: 4, challengeComplete: true }), 3 * 100 + 4 * 25 + 150);
  assert.deepEqual(Array.from(api.badgesFor({ completedModules: 8, quizCorrect: 8, challengeComplete: true })), ['First Step', 'Momentum', 'Quiz Ace', 'Launch Ready']);
});

test('VR support is opt-in and safely falls back when WebXR is unavailable', () => {
  const source = fs.readFileSync(jsPath, 'utf8');
  const context = { window: {}, localStorage: {getItem(){return null},setItem(){}}, navigator: {}, document: { readyState:'loading', addEventListener(){} }, console };
  context.window.localStorage = context.localStorage;
  context.window.navigator = context.navigator;
  context.window.document = context.document;
  vm.runInNewContext(source, context, { filename: jsPath });
  assert.equal(context.window.TrillionGoldCourse.canUseVR({}), false);
  assert.equal(context.window.TrillionGoldCourse.canUseVR({ xr: {} }), true);
});

test('runtime contains no fake income guarantees or fabricated social proof', () => {
  const combined = fs.readFileSync(jsPath, 'utf8') + fs.readFileSync(cssPath, 'utf8');
  assert.doesNotMatch(combined, /guaranteed income|guaranteed revenue|fake testimonial/i);
});
