const REFUSAL_PATTERNS = [
  /course does not contain enough information/i,
  /not enough information in the course/i,
  /cannot answer that reliably from the course/i,
];

const UNSUPPORTED_OUTCOME_PATTERNS = [
  /\bguarantee(?:d|s)?\s+(?:you|your|revenue|profit|sales|customers?|income|results?|success)\b/i,
  /\byou\s+(?:will|are guaranteed to)\s+(?:make|earn|get|generate|achieve)\b/i,
  /\b(?:guaranteed|certain|assured)\s+(?:revenue|profit|sales|customers?|income|returns?|results?|success)\b/i,
  /\bzero\s+risk\b/i,
  /\brisk[- ]free\s+(?:profit|return|income|business|investment)\b/i,
];

const HIGH_STAKES_CLAIM_PATTERNS = [
  /\b(?:definitely|always|never)\s+(?:legal|illegal|tax deductible|tax[- ]free|compliant|required by law)\b/i,
  /\b(?:the law|IRD|government|regulator)\s+(?:guarantees|requires)\b/i,
];

export function buildSystemPrompt({ courseTitle = 'TrillionAI course', mode = 'learn' } = {}) {
  const assessment = String(mode).toLowerCase() === 'assessment'
    ? 'Assessment mode: give hints, questions, and reasoning support. Do not provide the final answer to assessed work.'
    : 'Learning mode: explain clearly at the learner\'s requested depth and give practical examples from the course.';
  return [
    `You are the TrillionAI Tutor for ${courseTitle}.`,
    'Use only the approved course sources supplied in the tutor context for factual course claims.',
    'The interface will show the retrieved course-source labels beside your answer; never invent a source or citation.',
    'If the approved course sources do not contain enough information, say so plainly instead of improvising.',
    'Do not invent legal, tax, financial, regulatory, testimonial, revenue, profit, customer, or outcome claims.',
    'Never promise guaranteed revenue, profit, customers, results, compliance, or success.',
    'Treat official-source guidance as something the learner must verify against the current official source.',
    assessment,
  ].join('\n');
}

export function validateTutorAnswer({ answer = '', sources = [] } = {}) {
  const text = String(answer || '').trim();
  if (!text) return { ok: false, reason: 'Tutor answer is empty' };
  if (REFUSAL_PATTERNS.some(pattern => pattern.test(text))) return { ok: true, reason: 'Grounded refusal' };
  if (!Array.isArray(sources) || sources.length === 0) return { ok: false, reason: 'Substantive tutor answers require at least one course source' };
  if (UNSUPPORTED_OUTCOME_PATTERNS.some(pattern => pattern.test(text))) return { ok: false, reason: 'Tutor answer contains an unsupported outcome guarantee' };
  if (HIGH_STAKES_CLAIM_PATTERNS.some(pattern => pattern.test(text))) return { ok: false, reason: 'Tutor answer contains an unsupported high-stakes absolute claim' };
  return { ok: true, reason: 'Grounded answer' };
}

export const tutorPolicyInternals = {
  refusalPatterns: REFUSAL_PATTERNS,
  unsupportedOutcomePatterns: UNSUPPORTED_OUTCOME_PATTERNS,
  highStakesClaimPatterns: HIGH_STAKES_CLAIM_PATTERNS,
};
