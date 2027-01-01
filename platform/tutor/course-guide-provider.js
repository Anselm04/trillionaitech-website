export function createCourseGuideProvider() {
  return {
    kind: 'course-guide',
    async isAvailable() { return true; },
    async stream(request, handlers = {}) {
      const source = request.sources?.[0];
      const answer = source
        ? `I can guide you to ${source.sourceLabel || source.title}. ${String(source.text || '').split(/\n|\. /)[0]}. Open that section for the full lesson and worked steps.`
        : 'I could not find enough matching information in this course. Try asking about the current module, or open the module contents and choose the topic you want help with.';
      handlers.onToken?.(answer);
      handlers.onComplete?.(answer);
      return answer;
    },
    async cancel() {},
    async dispose() {},
  };
}
