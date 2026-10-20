import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source=fs.readFileSync('workers/root-gate.js','utf8');
const wrangler=fs.readFileSync('wrangler.jsonc','utf8');

test('production worker entrypoint is the TrillionAI root gateway',()=>{
  assert.match(wrangler,/"main"\s*:\s*"workers\/root-gate\.js"/);
});

test('root gateway owns provenance-bound platform readiness before delegating',()=>{
  assert.match(source,/PLATFORM_HEALTH='\/api\/platform-asset-health'/);
  assert.match(source,/handlePlatformAssetHealth/);
  const health=source.indexOf('url.pathname===PLATFORM_HEALTH');
  const delegate=source.indexOf('platformGate.fetch');
  assert.ok(health>=0&&delegate>health);
});

test('root gateway intercepts product progress API before delegating',()=>{
  assert.match(source,/PROGRESS_PREFIX='\/api\/course-progress\/'/);
  const route=source.indexOf('url.pathname.startsWith(PROGRESS_PREFIX)');
  const delegate=source.indexOf('platformGate.fetch');
  assert.ok(route>=0&&delegate>route);
  assert.match(source,/handleProgressRequest/);
});

test('root gateway rejects malformed nested product paths',()=>{
  assert.match(source,/product\.includes\('\/'\)/);
  assert.match(source,/unknown_course/);
});
