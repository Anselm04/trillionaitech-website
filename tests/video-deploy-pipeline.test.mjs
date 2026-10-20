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

test('video deployment shards files above KV-safe threshold',()=>{
  assert.match(script,/20\*1024\*1024/);
  assert.match(script,/binary-meta:/);
  assert.match(script,/binary-chunk:/);
});
