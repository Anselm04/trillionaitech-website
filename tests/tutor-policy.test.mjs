import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSystemPrompt, validateTutorAnswer } from '../platform/tutor/tutor-policy.js';

test('system prompt requires grounding and source attribution', () => {
  const prompt = buildSystemPrompt({ courseTitle: 'AI Business Starter Kit', mode: 'learn' });
  assert.match(prompt, /approved course sources/i);
  assert.match(prompt, /cite|source|module/i);
  assert.match(prompt, /do not invent/i);
});

test('assessment mode requires hints instead of answer dumping', () => {
  const prompt = buildSystemPrompt({ courseTitle: 'AI Business Starter Kit', mode: 'assessment' });
  assert.match(prompt, /hint/i);
  assert.match(prompt, /do not provide the final answer/i);
});

test('substantive answers require sources', () => {
  const result = validateTutorAnswer({ answer: 'Contribution equals selling price minus variable cost.', sources: [] });
  assert.equal(result.ok, false);
  assert.match(result.reason, /source/i);
});

test('unsupported-course refusal may pass without sources', () => {
  const result = validateTutorAnswer({ answer: 'The course does not contain enough information to answer that reliably.', sources: [] });
  assert.equal(result.ok, true);
});
