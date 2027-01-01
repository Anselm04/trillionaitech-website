import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const render=fs.readFileSync('scripts/render-course-videos.mjs','utf8');
const narrator=fs.readFileSync('scripts/render-local-narration.py','utf8');
const workflow=fs.readFileSync('.github/workflows/render-course-videos.yml','utf8');

test('video narration uses local Kitten via sherpa-onnx with no paid speech API',()=>{
  assert.match(narrator,/OfflineTtsKittenModelConfig/);
  assert.match(narrator,/model\.fp16\.onnx/);
  assert.match(narrator,/voices\.bin/);
  assert.doesNotMatch(`${render}\n${narrator}`,/api\.openai\.com|elevenlabs|deepgram|azure_speech|GOOGLE_APPLICATION_CREDENTIALS/i);
});

test('captions and spoken narration are compiled from the same scene narration text',()=>{
  assert.match(render,/withNarration/);
  assert.match(render,/narration:String\(scene\.narration\|\|scene\.body\|\|scene\.title\)/);
  assert.match(render,/buildCaptionCues\(project\.scenes\)/);
  assert.match(render,/text:scene\.narration/);
});

test('build refuses to truncate narration that exceeds its teaching scene',()=>{
  assert.match(render,/Narration is too long/);
  assert.match(render,/Shorten the narration instead of truncating speech/);
});

test('rendered MP4 must contain local AAC narration',()=>{
  assert.match(render,/codec_name==='aac'/);
  assert.match(workflow,/select_streams a:0/);
  assert.match(workflow,/trillionai-local-kitten/);
});
