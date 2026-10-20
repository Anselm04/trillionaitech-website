import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const REPORT = path.join(ROOT, 'build', 'qualification', 'trillion-platform-runtime.json');
const DEPLOY = process.argv.includes('--deploy');

function sha256(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function fail(message) { console.error(`RELEASE BLOCKED: ${message}`); process.exit(1); }
function run(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
  if (result.error || result.status !== 0) throw result.error || new Error(`${command} ${args.join(' ')} failed`);
}
function gitHead() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 ? String(result.stdout || '').trim() : null;
}

if (!fs.existsSync(REPORT)) fail('runtime qualification report is missing; run npm run qualify:runtime first');
let report;
try { report = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch (_) { fail('runtime qualification report is invalid JSON'); }
if (report.schema !== 'trillionai-qualification-v1') fail('unexpected qualification schema');
if (report.level !== 'runtime') fail('source-only qualification is not sufficient for production release');
if (report.passed !== true) fail('runtime qualification did not pass');
if (!Array.isArray(report.sourceManifest) || !report.sourceManifest.length) fail('qualification source manifest is missing');

const suppliedHash = String(report.reportSha256 || '');
const canonicalReport = { ...report };
delete canonicalReport.reportSha256;
const calculatedHash = crypto.createHash('sha256').update(JSON.stringify(canonicalReport)).digest('hex');
if (!suppliedHash || suppliedHash !== calculatedHash) fail('qualification report integrity hash does not match');

for (const entry of report.sourceManifest) {
  const file = path.join(ROOT, entry.file);
  if (!fs.existsSync(file)) fail(`qualified source file disappeared: ${entry.file}`);
  if (sha256(file) !== entry.sha256) fail(`qualified source changed after testing: ${entry.file}`);
}

const currentHead = gitHead();
if (report.gitHead && currentHead && report.gitHead !== currentHead) fail(`qualification was produced for ${report.gitHead}, but current revision is ${currentHead}`);

console.log(`Runtime qualification accepted: ${suppliedHash}`);
console.log(`Qualified source files: ${report.sourceManifest.length}`);
if (!DEPLOY) {
  console.log('Release dry-run passed. Use --deploy only when production publication is intended.');
  process.exit(0);
}

if (process.env.TRILLIONAI_RELEASE_CONFIRM !== 'YES') {
  fail('set TRILLIONAI_RELEASE_CONFIRM=YES for an intentional production release');
}

// Security boundary first: the new Worker must protect every future namespace
// before any new course/XR/video asset is uploaded. Then publish customer text
// assets. Voice/video readiness manifests are intentionally published last by
// their own deployers, preventing partially uploaded features from becoming live.
run('npx', ['wrangler', 'deploy']);
run(process.execPath, ['scripts/deploy-platform-assets.mjs']);
run(process.execPath, ['scripts/deploy-local-voice-runtime.mjs']);
run(process.execPath, ['scripts/deploy-course-videos.mjs']);
console.log('Qualified TrillionAI platform release completed.');
