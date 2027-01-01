import test from 'node:test';
import assert from 'node:assert/strict';
import { createFFmpegEncoder } from '../platform/video/ffmpeg-encoder.js';

test('builds a real mp4 encode command without paid APIs',()=>{
  const encoder=createFFmpegEncoder({binary:'ffmpeg'});
  const job=encoder.build({concatFile:'scenes.txt',output:'lesson.mp4',width:1920,height:1080,fps:30});
  assert.equal(job.command,'ffmpeg');
  assert.ok(job.args.includes('libx264'));
  assert.ok(job.args.includes('lesson.mp4'));
  assert.doesNotMatch(job.args.join(' '),/heygen|openai|elevenlabs/i);
});

test('supports vertical derivative dimensions',()=>{
  const encoder=createFFmpegEncoder();
  const job=encoder.build({concatFile:'scenes.txt',output:'short.mp4',width:1080,height:1920,fps:30});
  assert.match(job.args.join(' '),/1080:1920/);
});
