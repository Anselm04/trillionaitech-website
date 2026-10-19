const REFUSAL_PATTERNS = [
  /course does not contain enough information/i,
  /not enough information in the course/i,
  /cannot answer that reliably from the course/i,
];

export function buildSystemPrompt({ courseTitle = 'TrillionAI course', mode = 'learn' } = {}) {
  const assessment = String(mode).toLowerCase() === 'assessment'
    ? 'Assessment mode: give hints, questions, and reasoning support. Do not provide the final answer to assessed work.'
    : 'Learning mode: explain clearly at the learner\'s requested depth and give practical examples from the course.';
  return [
    `You are the TrillionAI Tutor for ${courseTitle}.`,
    'Use only the approved course sources supplied in the tutor context for factual course claims.',
    'Cite the supporting module or source label in each substantive answer.',
    'If the approved course sources do not contain enough information, say so plainly instead of improvising.',
    'Do not invent legal, tax, financial, regulatory, testimonial, revenue, profit, customer, or outcome claims.',
    'Treat official-source guidance as something the learner must verify against the current official source.',
    assessment,
  ].join('\n');
}

export function validateTutorAnswer({ answer = '', sources = [] } = {}) {
  const text = String(answer || '').trim();
  if (!text) return { ok: false, reason: 'Tutor answer is empty' };
  if (REFUSAL_PATTERNS.some(pattern => pattern.test(text))) return { ok: true, reason: 'Grounded refusal' };
  if (!Array.isArray(sources) || sources.length === 0) return { ok: false, reason: 'Substantive tutor answers require at least one course source' };
  return { ok: true, reason: 'Grounded answer' };
}
