import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script = fs.readFileSync('scripts/deploy-local-voice-runtime.mjs', 'utf8');

test('voice runtime publishes readiness manifest only after all model/runtime files', () => {
  const fileLoop = script.indexOf('for (const file of files)');
  const manifestPut = script.indexOf('manifest.json`, manifestPath');
  assert.ok(fileLoop >= 0, 'runtime asset loop must exist');
  assert.ok(manifestPut > fileLoop, 'manifest must publish after all runtime assets');
  assert.match(script, /filter\(file => file !== manifestPath\)/);
});

test('large local voice binaries remain sharded below Cloudflare KV value limit', () => {
  assert.match(script, /20 \* 1024 \* 1024/);
  assert.match(script, /binary-chunk:/);
  assert.match(script, /binary-meta:/);
});
