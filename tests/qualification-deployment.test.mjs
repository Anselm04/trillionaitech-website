import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const config=fs.readFileSync('wrangler.qualification.jsonc','utf8');
const orchestrator=fs.readFileSync('scripts/deploy-qualification-staging.mjs','utf8');
const helper=fs.readFileSync('scripts/wrangler-target.mjs','utf8');
const platform=fs.readFileSync('scripts/deploy-platform-assets.mjs','utf8');
const ai=fs.readFileSync('scripts/deploy-self-hosted-webllm.mjs','utf8');
const voice=fs.readFileSync('scripts/deploy-local-voice-runtime.mjs','utf8');
const video=fs.readFileSync('scripts/deploy-course-videos.mjs','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));

test('qualification Wrangler config is isolated from production routes and origin',()=>{
  assert.match(config,/"name"\s*:\s*"trillion-ai-tech-qualification"/);
  assert.match(config,/workers\/qualification-gate\.js/);
  assert.match(config,/728843a9d24e4fd1a8c562cdd6122567/);
  assert.match(config,/"workers_dev"\s*:\s*true/);
  assert.doesNotMatch(config,/trillionaitech\.com/);
  assert.doesNotMatch(config,/"routes"|"route"|"ORIGIN"|course-backup/);
});

test('qualification deployment has a full runtime preflight before first mutation',()=>{
  const confirmation=orchestrator.indexOf('TRILLIONAI_QUALIFICATION_CONFIRM');
  const aiPreflight=orchestrator.indexOf('vendor/webllm/0.2.86/manifest.json');
  const voicePreflight=orchestrator.indexOf('vendor/sherpa-onnx/v1.13.8/manifest.json');
  const videoPreflight=orchestrator.indexOf('build/course-videos/ai-business-starter/manifest.json');
  const deploy=orchestrator.indexOf("run('npx',['wrangler','deploy'");
  assert.ok(confirmation>=0&&aiPreflight>confirmation&&voicePreflight>aiPreflight&&videoPreflight>voicePreflight&&deploy>videoPreflight);
  assert.match(orchestrator,/TRILLIONAI_WRANGLER_CONFIG:CONFIG/);
  assert.equal(pkg.scripts['deploy:qualification-staging'],'node scripts/deploy-qualification-staging.mjs');
});

test('all asset deployers accept the same explicit Wrangler config target',()=>{
  assert.match(helper,/TRILLIONAI_WRANGLER_CONFIG/);
  assert.match(helper,/--config/);
  for(const source of [platform,ai,voice,video]){
    assert.match(source,/wranglerArgs/);
    assert.match(source,/COURSE_KV/);
  }
});
