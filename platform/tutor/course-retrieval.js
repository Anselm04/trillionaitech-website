const STOP = new Set(['the','and','for','with','that','this','from','into','your','you','how','what','why','when','where','which','are','can','does','about','have','will','should','would']);

function terms(value) {
  return [...new Set(String(value || '').toLowerCase().match(/[a-z0-9]+/g)?.filter(t => t.length > 2 && !STOP.has(t)) || [])];
}

export function rankChunks(bundle, query, { moduleIndex, limit = 5 } = {}) {
  const queryTerms = terms(query);
  if (!queryTerms.length || !Array.isArray(bundle?.chunks)) return [];
  return bundle.chunks
    .map((chunk, order) => {
      const haystack = terms(`${chunk.title || ''} ${chunk.text || ''} ${chunk.sourceLabel || ''}`);
      const set = new Set(haystack);
      let score = queryTerms.reduce((sum, term) => sum + (set.has(term) ? 3 : haystack.some(v => v.startsWith(term) || term.startsWith(v)) ? 1 : 0), 0);
      if (Number.isInteger(moduleIndex) && chunk.module === moduleIndex) score += 1.5;
      return { chunk, score, order };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, Math.max(1, limit))
    .map(item => item.chunk);
}

export function buildTutorContext({ chunks = [], learnerContext = '', maxChars = 12000 } = {}) {
  const limit = Math.max(0, Number(maxChars) || 0);
  if (!limit) return '';
  const parts = [];
  if (learnerContext) parts.push(`LEARNER CONTEXT\n${String(learnerContext)}`);
  for (const chunk of chunks) {
    parts.push(`SOURCE: ${chunk.sourceLabel || chunk.title || 'Course source'}\n${chunk.text || ''}`);
  }
  return parts.join('\n\n').slice(0, limit);
}
