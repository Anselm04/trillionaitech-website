import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/package-course-videos.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/render-course-videos.yml','utf8');

test('package is built only from manifest-approved lesson and short assets',()=>{
  assert.match(script,/for\(const variantName of \['lesson','short'\]\)/);
  assert.match(script,/for\(const field of \['src','captions','srt','transcript'\]\)/);
  assert.match(script,/refs\.size!==64/);
  assert.doesNotMatch(script,/frames|narration\/raw/);
});

test('artifact archives customer package rather than build intermediates',()=>{
  assert.match(workflow,/npm run package:videos/);
  assert.match(workflow,/\.build\/course-video-package\/ai-business-starter/);
  const archiveSection=workflow.slice(workflow.lastIndexOf('Archive generated customer media'));
  assert.doesNotMatch(archiveSection,/path:\s*build\/course-videos/);
});
