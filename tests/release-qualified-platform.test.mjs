import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const release = fs.readFileSync('scripts/release-qualified-platform.mjs', 'utf8');
const deployAssets = fs.readFileSync('scripts/deploy-platform-assets.mjs', 'utf8');

test('release requires a passing runtime qualification report and integrity hash', () => {
  assert.match(release, /trillion-platform-runtime\.json/);
  assert.match(release, /report\.level !== 'runtime'/);
  assert.match(release, /report\.passed !== true/);
  assert.match(release, /reportSha256/);
  assert.match(release, /qualified source changed after testing/);
});

test('release refuses accidental production publication without explicit confirmation', () => {
  assert.match(release, /TRILLIONAI_RELEASE_CONFIRM/);
  assert.match(release, /=== 'YES'/);
});

test('security Worker deploys before text assets, AI, voice and video in that order', () => {
  const worker = release.indexOf("run('npx', ['wrangler', 'deploy'])");
  const assets = release.indexOf("scripts/deploy-platform-assets.mjs");
  const ai = release.indexOf("scripts/deploy-self-hosted-webllm.mjs");
  const voice = release.indexOf("scripts/deploy-local-voice-runtime.mjs");
  const video = release.indexOf("scripts/deploy-course-videos.mjs");
  assert.ok(worker >= 0 && assets > worker && ai > assets && voice > ai && video > voice);
});

test('platform asset deployer includes tutor voice XR video and protected course surfaces', () => {
  for (const expected of ['platform/tutor','platform/voice','platform/xr','platform/video','courses/knowledge','courses/xr','downloads/r/7f9c2a4e8b61-starter.html']) {
    assert.match(deployAssets, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(deployAssets, /COURSE_KV/);
});
