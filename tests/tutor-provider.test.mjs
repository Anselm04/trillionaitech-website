import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorRequest } from '../platform/tutor/tutor-provider.js';

test('creates a provider-neutral tutor request', () => {
  const request = createTutorRequest({ question: 'Explain contribution margin', context: 'SOURCE: Module 4', learnerState: { moduleIndex: 3 }, mode: 'learn' });
  assert.equal(request.question, 'Explain contribution margin');
  assert.equal(request.context, 'SOURCE: Module 4');
  assert.equal(request.mode, 'learn');
  assert.equal(request.learnerState.moduleIndex, 3);
  assert.ok(request.id.startsWith('tutor-'));
});

test('rejects empty questions', () => {
  assert.throws(() => createTutorRequest({ question: '  ', context: '' }), /question/i);
});
