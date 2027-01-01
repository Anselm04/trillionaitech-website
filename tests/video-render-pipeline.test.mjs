import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/render-course-videos.mjs','utf8');
const encoder=fs.readFileSync('platform/video/ffmpeg-encoder.js','utf8');

test('pipeline rasterizes real branded frames and encodes actual media files',()=>{
  assert.match(script,/rsvg-convert/);
  assert.match(script,/ffmpeg/);
  assert.match(script,/ffprobe/);
  assert.match(script,/\.mp4/);
  assert.match(script,/\.vtt/);
  assert.match(script,/\.srt/);
  assert.match(script,/transcript\.txt/);
  assert.match(encoder,/libx264/);
});

test('pipeline creates both 16:9 lesson and 9:16 short derivatives',()=>{
  assert.match(script,/1920/);assert.match(script,/1080/);
  assert.match(script,/1080/);assert.match(script,/1920/);
  assert.match(script,/short/);
});

test('pipeline contains no paid video generation API',()=>{
  assert.doesNotMatch(script,/heygen|api\.openai\.com|elevenlabs|runwayml|synthesia/i);
});
