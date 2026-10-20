import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/deploy-course-videos.mjs','utf8');

test('video deployment uses protected course KV and publishes manifest last',()=>{
  assert.match(script,/--binding','COURSE_KV'/);
  const assetDeploy=script.indexOf('const deployed=approvedAssets.map(deployFile)');
  const manifestDeploy=script.indexOf('put(`${PUBLIC_PREFIX}manifest.json`,manifestPath)');
  assert.ok(assetDeploy>=0&&manifestDeploy>assetDeploy);
});

test('deployment derives customer files only from qualified manifest references',()=>{
  assert.match(script,/customerAssets\(manifest\)/);
  assert.match(script,/for\(const variantName of \['lesson','short'\]\)/);
  assert.match(script,/for\(const field of \['src','captions','srt','transcript'\]\)/);
  assert.match(script,/paths\.size!==64/);
  assert.doesNotMatch(script,/function walk\(/);
});

test('video deployment rejects path traversal and missing referenced files',()=>{
  assert.match(script,/relative\.includes\('\.\.'\)/);
  assert.match(script,/Video asset escapes build root/);
  assert.match(script,/Manifest-referenced video asset is missing/);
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
