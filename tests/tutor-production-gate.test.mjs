import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(path, 'utf8');
const html = read('downloads/r/7f9c2a4e8b61-starter.html');
const ui = read('platform/tutor/tutor-ui.js');
const webllm = read('platform/tutor/webllm-provider.js');
const guide = read('platform/tutor/course-guide-provider.js');
const worker = read('workers/course-gate.js');
const workflow = read('.github/workflows/gold-standard-starter.yml');
const quality = `${read('courses/COURSE_QUALITY_STANDARD.md')}\n${read('courses/AI_TUTOR_QUALITY_STANDARD.md')}`;
const bundle = JSON.parse(read('courses/knowledge/ai-business-starter.json'));

test('production course ships a non-empty grounded tutor knowledge bundle', () => {
  assert.equal(bundle.courseId, 'ai-business-starter');
  assert.ok(bundle.chunks.length >= 9);
  assert.ok(bundle.chunks.every(chunk => String(chunk.sourceLabel || '').trim().length > 0));
});

test('paid course wires the production tutor once', () => {
  assert.equal((html.match(/platform\/tutor\/tutor-ui\.js/g) || []).length, 1);
  assert.equal((html.match(/platform\/tutor\/tutor\.css/g) || []).length, 1);
});

test('local AI runtime is loaded lazily and no paid AI provider is required', () => {
  assert.match(webllm, /import\(WEBLLM_ESM_URL\)/);
  assert.match(webllm, /@mlc-ai\/web-llm/);
  assert.doesNotMatch(`${ui}\n${webllm}`, /OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|api\.openai\.com|api\.anthropic\.com/i);
});

test('fallback is explicitly a Course Guide and never masquerades as AI', () => {
  assert.match(guide, /kind:\s*['"]course-guide['"]/);
  assert.match(ui, /Grounded Course Guide response\. This is not being presented as AI\./);
  assert.match(ui, /result\.kind === ['"]course-guide['"]/);
});

test('answers expose course source labels to the learner', () => {
  assert.match(ui, /sourceLabel/);
  assert.match(ui, /Course sources used/);
});

test('tutor knowledge and runtime stay inside paid-course access control', () => {
  for (const path of [
    '/courses/knowledge/ai-business-starter.json',
    '/platform/capabilities.js',
    '/platform/tutor/tutor-ui.js',
    '/platform/tutor/webllm-provider.js',
  ]) {
    assert.ok(worker.includes(`['${path}', 'starter']`), `${path} must be protected`);
  }
});

test('Gold Standard workflow runs the tutor production gate', () => {
  assert.match(workflow, /tutor-production-gate\.test\.mjs/);
  assert.match(workflow, /starter-tutor-ui\.test\.mjs/);
});

test('quality standard forbids simulated tutor capability', () => {
  assert.match(quality, /must not be marketed or labelled as AI/i);
  assert.match(quality, /genuine model-backed/i);
});
