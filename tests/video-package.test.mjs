import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/package-course-videos.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/render-course-videos.yml','utf8');

test('package is built only from manifest-approved lesson and short assets',()=>{
  assert.match(script,/for\(const variantName of \['lesson','short'\]\)/);
  assert.match(script,/for\(const field of \['src','captions','srt','transcript'\]\)/);
  assert.match(script,/refs\.size!==64/);
  assert.match(script,/media\.length!==16/);
  assert.doesNotMatch(script,/narration\/raw/);
});

test('packager independently verifies real H.264 AAC media, duration and geometry',()=>{
  assert.match(script,/ffprobe/);
  assert.match(script,/codec_name!=='h264'/);
  assert.match(script,/codec_name!=='aac'/);
  assert.match(script,/\[1920,1080\]/);
  assert.match(script,/\[1080,1920\]/);
  assert.match(script,/duration<=1/);
  assert.match(script,/Video duration drift/);
});

test('artifact archives customer package rather than build intermediates',()=>{
  assert.match(workflow,/npm run package:videos/);
  assert.match(workflow,/\.build\/course-video-package\/ai-business-starter/);
  const archiveSection=workflow.slice(workflow.lastIndexOf('Archive generated customer media'));
  assert.doesNotMatch(archiveSection,/path:\s*build\/course-videos/);
});
