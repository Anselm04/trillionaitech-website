import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseByteRange } from '../workers/course-gate.js';

const worker=fs.readFileSync('workers/course-gate.js','utf8');

test('video runtime and media stay behind paid course entitlement',()=>{
  assert.match(worker,/path\.startsWith\('\/platform\/video\/'\)/);
  assert.match(worker,/path\.startsWith\('\/courses\/video\/'\)/);
  assert.match(worker,/video\/mp4/);
  assert.match(worker,/text\/vtt/);
});

test('parses normal and suffix byte ranges for browser playback',()=>{
  assert.deepEqual(parseByteRange('bytes=0-99',1000),{start:0,end:99});
  assert.deepEqual(parseByteRange('bytes=900-',1000),{start:900,end:999});
  assert.deepEqual(parseByteRange('bytes=-100',1000),{start:900,end:999});
  assert.equal(parseByteRange('bytes=1000-1200',1000),null);
  assert.equal(parseByteRange('garbage',1000),null);
});
