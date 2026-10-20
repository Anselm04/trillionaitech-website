import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const deploy=fs.readFileSync('scripts/deploy-local-voice-runtime.mjs','utf8');
const build=fs.readFileSync('scripts/build-local-voice-runtime.sh','utf8');

test('voice build pins exact Sherpa source and requires trusted archive SHA-256 values',()=>{
  assert.match(build,/11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf/);
  assert.match(build,/TRILLIONAI_ASR_ARCHIVE_SHA256/);
  assert.match(build,/TRILLIONAI_TTS_ARCHIVE_SHA256/);
  assert.match(build,/64-character SHA-256/);
  assert.match(build,/sha256sum/);
  assert.match(build,/Archive SHA-256 mismatch/);
  assert.match(build,/git checkout --detach/);
  assert.match(build,/git rev-parse HEAD/);
});

test('voice build requires real Kitten licence evidence and writes provenance',()=>{
  assert.match(build,/MODEL-LICENSE\.txt/);
  assert.match(build,/TTS archive missing \$\{required\}/);
  assert.match(build,/Apache License/);
  assert.match(build,/provenance\.json/);
  assert.match(build,/licenseEvidence/);
  assert.doesNotMatch(build,/MODEL-LICENSE.*\|\| true/);
});

test('voice deploy refuses stale source, archives, licence or missing runtime assets',()=>{
  assert.match(deploy,/TRILLIONAI_SHERPA_COMMIT/);
  assert.match(deploy,/TRILLIONAI_ASR_ARCHIVE_SHA256/);
  assert.match(deploy,/TRILLIONAI_TTS_ARCHIVE_SHA256/);
  assert.match(deploy,/Voice engine revision mismatch/);
  assert.match(deploy,/ASR archive provenance mismatch/);
  assert.match(deploy,/TTS archive provenance mismatch/);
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
