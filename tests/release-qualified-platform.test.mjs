import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const release=fs.readFileSync('scripts/release-qualified-platform.mjs','utf8');
const deployAssets=fs.readFileSync('scripts/deploy-platform-assets.mjs','utf8');

test('release requires passing runtime qualification and intact report hash',()=>{
  assert.match(release,/trillion-platform-runtime\.json/);
  assert.match(release,/report\.level !== 'runtime'/);
  assert.match(release,/report\.passed !== true/);
  assert.match(release,/reportSha256/);
});

test('release verifies exact source and runtime artifact hashes and sizes',()=>{
  assert.match(release,/verifyManifest\(report\.sourceManifest,'source'\)/);
  assert.match(release,/verifyManifest\(report\.runtimeManifest,'runtime artifact'\)/);
  assert.match(release,/entry\.bytes/);
  assert.match(release,/sha256\(file\)/);
  assert.match(release,/changed after testing/);
});

test('release requires successful AI voice XR local video and protected browser video evidence',()=>{
  assert.match(release,/requiredProbe\(report,'browser runtime probe'\)/);
  assert.match(release,/requiredProbe\(report,'real-device voice probe'\)/);
  assert.match(release,/requiredProbe\(report,'real-device immersive XR probe'\)/);
  assert.match(release,/requiredProbe\(report,'video media probe'\)/);
  assert.match(release,/requiredProbe\(report,'deployed browser video probe'\)/);
  assert.match(release,/trillionai-ai-browser-verification-v1/);
  assert.match(release,/EXPECTED_AI_REVISION/);
  assert.match(release,/trillionai-voice-device-verification-v1/);
  assert.match(release,/EXPECTED_SHERPA_COMMIT/);
  assert.match(release,/EXPECTED_ASR_REVISION/);
  assert.match(release,/EXPECTED_TTS_REVISION/);
  assert.match(release,/microphone/);
  assert.match(release,/bargeIn/);
  assert.match(release,/trillionai-xr-device-verification-v1/);
  assert.match(release,/immersiveSession/);
  assert.match(release,/controllerSelection/);
  assert.match(release,/tutorContextBridge/);
  assert.match(release,/trillionai-video-runtime-verification-v1/);
  assert.match(release,/trillionai-motion-graphics-v1/);
  assert.match(release,/trillionai-local-kitten/);
  assert.match(release,/videoCodec/);
  assert.match(release,/audioCodec/);
  assert.match(release,/trillionai-video-browser-verification-v1/);
  assert.match(release,/lessonDecoded/);
  assert.match(release,/shortDecoded/);
  assert.match(release,/videoCount/);
});

test('release refuses accidental production publication without explicit confirmation',()=>{
  assert.match(release,/TRILLIONAI_RELEASE_CONFIRM/);
  assert.match(release,/=== 'YES'/);
});

test('security Worker deploys before text assets AI voice and video in that order',()=>{
  const worker=release.indexOf("run('npx', ['wrangler', 'deploy'])");
  const assets=release.indexOf('scripts/deploy-platform-assets.mjs');
  const ai=release.indexOf('scripts/deploy-self-hosted-webllm.mjs');
  const voice=release.indexOf('scripts/deploy-local-voice-runtime.mjs');
  const video=release.indexOf('scripts/deploy-course-videos.mjs');
  assert.ok(worker>=0&&assets>worker&&ai>assets&&voice>ai&&video>voice);
});

test('platform asset deployer derives all paid-course pages and scripts from entitlement registry',()=>{
  assert.match(deployAssets,/PAID_COURSE_ASSETS/);
  assert.match(deployAssets,/workers\/course-products\.js/);
  assert.match(deployAssets,/missingPaid/);
  assert.match(deployAssets,/COURSE_KV/);
  for(const expected of ['platform/tutor','platform/voice','platform/xr','platform/video','courses/knowledge','courses/xr','downloads/r/7f9c2a4e8b61-starter.html'])assert.match(deployAssets,new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});
