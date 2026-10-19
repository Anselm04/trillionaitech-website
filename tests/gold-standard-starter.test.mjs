import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const jsPath = 'courses/gold-standard-starter.js';
const cssPath = 'courses/gold-standard-starter.css';
const pagePath = 'downloads/r/7f9c2a4e8b61-starter.html';

function loadRuntime() {
  const source = fs.readFileSync(jsPath, 'utf8');
  const storage = new Map();
  const context = {
    window: {},
    localStorage: {
      getItem: key => storage.has(key) ? storage.get(key) : null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: key => storage.delete(key)
    },
    document: { readyState: 'loading', addEventListener() {} },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval
  };
  context.window.localStorage = context.localStorage;
  context.window.document = context.document;
  vm.runInNewContext(source, context, { filename: jsPath });
  return context.window.TrillionGoldCourse;
}

test('paid page wires the Gold Standard experience', () => {
  const html = fs.readFileSync(pagePath, 'utf8');
  assert.match(html, /gold-standard-starter\.css/);
  assert.match(html, /gold-standard-starter\.js/);
  assert.match(html, /data-gold-standard="starter"/);
  assert.match(html, /noindex,nofollow/);
});

test('stylesheet contains the real interactive learning surfaces', () => {
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const marker of ['.gold-dashboard','.gold-progress','.gold-xp','.gold-badge','.gold-quiz','.gold-visual','.gold-video','.gold-interactive','.gold-certificate','@media print']) {
    assert.ok(css.includes(marker), `missing CSS marker ${marker}`);
  }
});

test('runtime exposes deterministic progress, achievements and eight module quizzes', () => {
  const api = loadRuntime();
  assert.ok(api, 'TrillionGoldCourse API missing');
  assert.equal(api.progressPercent(0, 8), 0);
  assert.equal(api.progressPercent(4, 8), 50);
  assert.equal(api.progressPercent(8, 8), 100);
  assert.equal(api.QUIZZES.length, 8);
  for (const quiz of api.QUIZZES) assert.equal(quiz.length, 3);
  assert.deepEqual(Array.from(api.badgesFor({ completedModules: 8, quizCorrect: 24, challengeComplete: true })), ['First Step','Evidence Builder','Quiz Ace','Launch Ready']);
});

test('module completion requires both written evidence and a passing knowledge check', () => {
  const api = loadRuntime();
  const state = { notes: {0:'x'.repeat(79)}, quizScores: {0:3} };
  assert.equal(api.moduleCanPass(state, 0), false);
  state.notes[0] = 'x'.repeat(80);
  state.quizScores[0] = 1;
  assert.equal(api.moduleCanPass(state, 0), false);
  state.quizScores[0] = 2;
  assert.equal(api.moduleCanPass(state, 0), true);
});

test('runtime does not pretend to provide AI coaching, generated video or fake VR', () => {
  const js = fs.readFileSync(jsPath, 'utf8');
  assert.doesNotMatch(js, /Ask Course Coach|Course Coach|Enter VR|immersive-vr|requestSession\(/i);
  assert.match(js, /Visual recap · no audio/);
});

test('runtime contains no fake income guarantees or fabricated social proof', () => {
  const combined = fs.readFileSync(jsPath, 'utf8') + fs.readFileSync(cssPath, 'utf8');
  assert.doesNotMatch(combined, /guaranteed income|guaranteed revenue|fake testimonial/i);
});
