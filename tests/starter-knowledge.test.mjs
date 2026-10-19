import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const path = 'courses/knowledge/ai-business-starter.json';

test('starter knowledge bundle exists and covers all eight modules', () => {
  assert.equal(fs.existsSync(path), true, 'knowledge bundle missing');
  const bundle = JSON.parse(fs.readFileSync(path, 'utf8'));
  assert.equal(bundle.courseId, 'ai-business-starter');
  assert.ok(bundle.title);
  assert.ok(bundle.version);
  assert.ok(Array.isArray(bundle.chunks));
  assert.ok(bundle.chunks.length >= 8);
  const modules = new Set(bundle.chunks.map(c => c.module).filter(Number.isInteger));
  assert.deepEqual([...modules].sort((a,b)=>a-b), [0,1,2,3,4,5,6,7]);
});

test('every chunk is attributable to approved course source', () => {
  const bundle = JSON.parse(fs.readFileSync(path, 'utf8'));
  for (const chunk of bundle.chunks) {
    assert.ok(chunk.id && chunk.title && chunk.text, `incomplete chunk ${chunk.id}`);
    assert.ok(chunk.sourceType, `missing source type for ${chunk.id}`);
    assert.ok(chunk.sourceLabel, `missing source label for ${chunk.id}`);
  }
});

test('bundle contains no unsupported income guarantees or fabricated testimonials', () => {
  const text = fs.readFileSync(path, 'utf8');
  assert.doesNotMatch(text, /guaranteed income|guaranteed revenue|guaranteed profit|fake testimonial|fabricated testimonial/i);
});
