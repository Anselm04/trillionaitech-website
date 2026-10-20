import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const deploy=fs.readFileSync('scripts/deploy-local-voice-runtime.mjs','utf8');
const build=fs.readFileSync('scripts/build-local-voice-runtime.sh','utf8');

test('voice build pins exact Sherpa source and immutable model snapshots',()=>{
  assert.match(build,/11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf/);
  assert.match(build,/d42f2d9f7ca24806fb667456a18a9f1b60f70d16/);
  assert.match(build,/bd40e754cc2296745e9234cb6b9a7017186acdb3/);
  assert.match(build,/snapshot_download/);
  assert.match(build,/api\.model_info/);
  assert.match(build,/revision mismatch/);
  assert.match(build,/git checkout --detach/);
  assert.match(build,/git rev-parse HEAD/);
  assert.doesNotMatch(build,/releases\/download\/asr-models/);
  assert.doesNotMatch(build,/releases\/download\/tts-models/);
});

test('voice build requires real licence evidence and writes provenance',()=>{
  assert.match(build,/MODEL-LICENSE\.txt/);
  assert.match(build,/MODEL-README\.md/);
  assert.match(build,/Apache License/);
  assert.match(build,/apache-2\.0/);
  assert.match(build,/provenance\.json/);
  assert.match(build,/licenseEvidence/);
  assert.doesNotMatch(build,/MODEL-LICENSE.*\|\| true/);
});

test('voice deploy refuses stale engine/model revisions, licence or missing runtime assets',()=>{
  assert.match(deploy,/TRILLIONAI_SHERPA_COMMIT/);
  assert.match(deploy,/TRILLIONAI_ASR_REVISION/);
  assert.match(deploy,/TRILLIONAI_TTS_REVISION/);
  assert.match(deploy,/Voice engine revision mismatch/);
  assert.match(deploy,/ASR immutable snapshot provenance mismatch/);
  assert.match(deploy,/TTS immutable snapshot provenance mismatch/);
  assert.match(deploy,/Voice model licence provenance/);
  assert.match(deploy,/Required voice runtime asset missing/);
});

test('voice runtime publishes readiness manifest only after all model/runtime files',()=>{
  const fileLoop=deploy.indexOf('for(const file of files)');
  const manifestPut=deploy.indexOf('manifest.json`,manifestPath');
  assert.ok(fileLoop>=0,'runtime asset loop must exist');
  assert.ok(manifestPut>fileLoop,'manifest must publish after all runtime assets');
  assert.match(deploy,/filter\(file=>file!==manifestPath\)/);
});

test('large local voice binaries remain sharded below Cloudflare KV value limit',()=>{
  assert.match(deploy,/20\*1024\*1024/);
  assert.match(deploy,/binary-chunk:/);
  assert.match(deploy,/binary-meta:/);
});
