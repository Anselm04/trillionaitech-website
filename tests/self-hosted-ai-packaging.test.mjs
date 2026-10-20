import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const build = fs.readFileSync('scripts/build-self-hosted-webllm.sh','utf8');
const deploy = fs.readFileSync('scripts/deploy-self-hosted-webllm.mjs','utf8');
const provider = fs.readFileSync('platform/tutor/webllm-provider.js','utf8');

test('AI browser provider uses only same-origin runtime and model namespace',()=>{
  assert.match(provider,/\/vendor\/webllm\/\$\{WEBLLM_VERSION\}\/webllm\.js/);
  assert.match(provider,/isSelfHostedPath/);
  assert.doesNotMatch(provider,/cdn\.jsdelivr\.net|huggingface\.co/);
});

test('AI package build removes download cache and incomplete files before packaging',()=>{
  assert.match(build,/MODEL_DIR\}\/\.cache/);
  assert.match(build,/MODEL_DIR\}\/\.git/);
  assert.match(build,/\.incomplete/);
  assert.match(build,/MAX_BYTES/);
});

test('AI package pins immutable model provenance and enforces licence policy',()=>{
  assert.match(build,/TRILLIONAI_WEBLLM_MODEL_REVISION:-38f1bf9c80b1c005775c9308303530a6aaa87f09/);
  assert.match(build,/An immutable TRILLIONAI_WEBLLM_MODEL_REVISION is required/);
  assert.match(build,/revision != requested/);
  assert.match(build,/HfApi/);
  assert.match(build,/info\.sha/);
  assert.match(build,/MODEL_REVISION_RESOLVED/);
  assert.match(build,/modelRevision/);
  assert.match(build,/provenance\.json/);
  assert.match(build,/EXPECTED_MODEL_LICENSE/);
  assert.match(build,/Refusing to package/);
});

test('AI package reads canonical Hugging Face metadata and preserves inherited base-model licence evidence',()=>{
  assert.match(build,/card_data/);
  assert.match(build,/base_model/);
  assert.match(build,/baseModelRepository/);
  assert.match(build,/baseModelRevision/);
  assert.match(build,/licenseSourceRepository/);
  assert.match(build,/licenseSourceRevision/);
  assert.match(build,/MODEL-LICENSE\.txt/);
  assert.match(build,/hf_hub_download/);
  assert.match(build,/declares no base_model/);
  assert.match(build,/Base model has no licence metadata/);
});

test('AI deploy refuses unverified package identity, revision, licence or byte count',()=>{
  assert.match(deploy,/TRILLIONAI_WEBLLM_MODEL_REVISION/);
  assert.match(deploy,/40-character commit SHA/);
  assert.match(deploy,/modelRevision !== expectedRevision/);
  assert.match(deploy,/provenance\.revision !== expectedRevision/);
  assert.match(deploy,/model licence mismatch/i);
  assert.match(deploy,/licence provenance is incomplete/i);
  assert.match(deploy,/package byte manifest mismatch/i);
  assert.match(deploy,/MODEL-LICENSE\.txt/);
});

test('AI deployment shards large runtime files and publishes readiness manifest last',()=>{
  assert.match(deploy,/20 \* 1024 \* 1024/);
  assert.match(deploy,/binary-chunk:/);
  assert.match(deploy,/binary-meta:/);
  const assetLoop=deploy.indexOf('for (const file of files)');
  const manifestPut=deploy.indexOf('manifest.json`, manifestPath');
  assert.ok(assetLoop>=0&&manifestPut>assetLoop);
});

test('AI package records only protected same-origin model paths',()=>{
  assert.match(build,/baseUrl.*\/vendor\/webllm/);
  assert.match(build,/modelLibUrl.*\/vendor\/webllm/);
  assert.match(deploy,/protected same-origin paths/);
  assert.doesNotMatch(provider,/https:\/\//);
});
