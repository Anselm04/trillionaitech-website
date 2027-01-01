let sequence = 0;

export function createTutorRequest({ question, context = '', learnerState = {}, mode = 'learn' } = {}) {
  const cleanQuestion = String(question || '').trim();
  if (!cleanQuestion) throw new Error('Tutor question is required');
  sequence += 1;
  return {
    id: `tutor-${Date.now()}-${sequence}`,
    question: cleanQuestion,
    context: String(context || ''),
    learnerState: learnerState && typeof learnerState === 'object' ? { ...learnerState } : {},
    mode: String(mode || 'learn'),
  };
}

export function assertTutorProvider(provider) {
  for (const method of ['isAvailable', 'stream', 'dispose']) {
    if (typeof provider?.[method] !== 'function') throw new TypeError(`Tutor provider missing ${method}()`);
  }
  return provider;
}
