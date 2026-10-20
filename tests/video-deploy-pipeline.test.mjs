import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/deploy-course-videos.mjs','utf8');

test('video deployment uses protected course KV and publishes manifest last',()=>{
  assert.match(script,/--binding','COURSE_KV'/);
  const assetDeploy=script.indexOf('const deployed=files.map(deployFile)');
  const manifestDeploy=script.indexOf("put('/courses/video/ai-business-starter/manifest.json'");
  assert.ok(assetDeploy>=0&&manifestDeploy>assetDeploy);
});

test('video deployment shards non-video files above KV-safe threshold',()=>{
  assert.match(script,/20\*1024\*1024/);
  assert.match(script,/binary-meta:/);
  assert.match(script,/binary-chunk:/);
});

test('MP4 files must stay direct and range-playable instead of using chunked model delivery',()=>{
  assert.match(script,/publicPath\.endsWith\('\.mp4'\).*size>CHUNK_BYTES/);
  assert.match(script,/Video exceeds.*direct-playback budget/);
  const mp4Guard=script.indexOf("publicPath.endsWith('.mp4')");
  const chunkPrefix=script.indexOf('const prefix=`binary-chunk:');
  assert.ok(mp4Guard>=0&&chunkPrefix>mp4Guard,'MP4 size guard must execute before chunk creation');
});
