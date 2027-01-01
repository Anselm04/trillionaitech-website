import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sourceFiles = [
  path.join(root, 'courses/starter-course.js'),
  path.join(root, 'courses/depth/starter-depth.js'),
];

const sandbox = { window: {}, console };
vm.createContext(sandbox);
for (const file of sourceFiles) {
  if (fs.existsSync(file)) vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
}

const course = sandbox.window.TRILLIONAI_COURSE;
if (!course || !Array.isArray(course.modules) || course.modules.length !== 8) {
  throw new Error('Expected approved starter course with exactly eight modules');
}

const join = value => Array.isArray(value)
  ? value.map(item => typeof item === 'string' ? item : JSON.stringify(item)).join('\n')
  : (value == null ? '' : String(value));

const moduleText = module => [
  ['Objective', module.objective],
  ['Finished output', module.finished],
  ['Why it matters', module.why],
  ['Concepts', module.concepts],
  ['Terminology', module.terminology],
  ['Steps', module.steps],
  ['Worked example', module.example],
  ['Exercise', module.exercise],
  ['Expected result', module.expected],
  ['Verification', module.verification],
  ['Pass criteria', module.pass],
  ['Fail criteria', module.fail],
  ['Common mistakes', module.mistakes],
  ['Troubleshooting', module.troubleshooting],
  ['Security', module.security],
  ['Costs', module.costs],
  ['Alternatives', module.alternatives],
  ['Checklist', module.checklist],
].filter(([, value]) => value != null).map(([label, value]) => `${label}:\n${join(value)}`).join('\n\n');

const chunks = course.modules.map((module, index) => ({
  id: `starter-module-${index + 1}`,
  module: index,
  title: module.title,
  text: moduleText(module),
  sourceType: 'course-module',
  sourceLabel: `Module ${index + 1} — ${module.title}`,
  sourceUrl: '/downloads/r/7f9c2a4e8b61-starter.html',
}));

chunks.unshift({
  id: 'starter-course-scope',
  module: null,
  title: 'Course promise, output and limitations',
  text: [course.promise, course.finishedOutput, course.limitations].filter(Boolean).join('\n\n'),
  sourceType: 'course-front-matter',
  sourceLabel: 'AI Business Starter Kit — course scope and limitations',
  sourceUrl: '/downloads/r/7f9c2a4e8b61-starter.html',
});

const bundle = {
  courseId: 'ai-business-starter',
  title: course.name,
  version: course.verifiedDate || new Date().toISOString().slice(0, 10),
  generatedFrom: ['courses/starter-course.js', 'courses/depth/starter-depth.js'],
  chunks,
};

const output = path.join(root, 'courses/knowledge/ai-business-starter.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(bundle, null, 2) + '\n');
console.log(`Wrote ${chunks.length} grounded chunks to ${path.relative(root, output)}`);
