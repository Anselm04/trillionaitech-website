import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const REPORT = path.join(ROOT, 'build', 'qualification', 'trillion-platform-runtime.json');
const DEPLOY = process.argv.includes('--deploy');
const EXPECTED_AI_REVISION = process.env.TRILLIONAI_WEBLLM_MODEL_REVISION || '38f1bf9c80b1c005775c9308303530a6aaa87f09';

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
function verifyManifest(entries, kind) {
  if (!Array.isArray(entries) || !entries.length) fail(`qualification ${kind} manifest is missing`);
  for (const entry of entries) {
    const file = path.join(ROOT, entry.file);
    if (!fs.existsSync(file)) fail(`qualified ${kind} file disappeared: ${entry.file}`);
    const stat=fs.statSync(file);
    if (!stat.isFile()) fail(`qualified ${kind} path is no longer a file: ${entry.file}`);
    if (Number(entry.bytes)!==stat.size) fail(`qualified ${kind} file size changed after testing: ${entry.file}`);
    if (sha256(file) !== entry.sha256) fail(`qualified ${kind} changed after testing: ${entry.file}`);
  }
}
function requiredProbe(report,name) {
  const result=Array.isArray(report.results)?report.results.find(item=>item?.name===name):null;
  if(!result||result.ok!==true)fail(`required runtime evidence did not pass: ${name}`);
  return result;
}

if (!fs.existsSync(REPORT)) fail('runtime qualification report is missing; run npm run qualify:runtime first');
let report;
try { report = JSON.parse(fs.readFileSync(REPORT, 'utf8')); } catch (_) { fail('runtime qualification report is invalid JSON'); }
if (report.schema !== 'trillionai-qualification-v1') fail('unexpected qualification schema');
if (report.level !== 'runtime') fail('source-only qualification is not sufficient for production release');
if (report.passed !== true) fail('runtime qualification did not pass');

const suppliedHash = String(report.reportSha256 || '');
const canonicalReport = { ...report };
delete canonicalReport.reportSha256;
const calculatedHash = crypto.createHash('sha256').update(JSON.stringify(canonicalReport)).digest('hex');
if (!suppliedHash || suppliedHash !== calculatedHash) fail('qualification report integrity hash does not match');

verifyManifest(report.sourceManifest,'source');
verifyManifest(report.runtimeManifest,'runtime artifact');

const browserProbe=requiredProbe(report,'browser runtime probe');
requiredProbe(report,'real-device voice probe');
const browserEvidence=String(browserProbe.stdout||'');
if(!browserEvidence.includes('trillionai-ai-browser-verification-v1'))fail('browser runtime probe did not emit TrillionAI AI verification evidence');
if(!browserEvidence.includes('"passed": true')&&!browserEvidence.includes('"passed":true'))fail('browser runtime probe evidence does not prove a passing AI completion');
if(!browserEvidence.includes(EXPECTED_AI_REVISION))fail(`browser runtime probe did not prove AI model revision ${EXPECTED_AI_REVISION}`);

const currentHead = gitHead();
if (report.gitHead && currentHead && report.gitHead !== currentHead) fail(`qualification was produced for ${report.gitHead}, but current revision is ${currentHead}`);

console.log(`Runtime qualification accepted: ${suppliedHash}`);
console.log(`Qualified source files: ${report.sourceManifest.length}`);
console.log(`Qualified runtime artifacts: ${report.runtimeManifest.length}`);
console.log(`Verified AI browser model revision: ${EXPECTED_AI_REVISION}`);
if (!DEPLOY) {
  console.log('Release dry-run passed. Use --deploy only when production publication is intended.');
  process.exit(0);
}

if (process.env.TRILLIONAI_RELEASE_CONFIRM !== 'YES') {
  fail('set TRILLIONAI_RELEASE_CONFIRM=YES for an intentional production release');
}

// Security boundary first. Then publish customer/platform text assets. Self-hosted
// AI, voice and video packages each publish their readiness manifest only after
// every dependency is uploaded successfully, so partial features stay invisible.
run('npx', ['wrangler', 'deploy']);
run(process.execPath, ['scripts/deploy-platform-assets.mjs']);
run(process.execPath, ['scripts/deploy-self-hosted-webllm.mjs']);
run(process.execPath, ['scripts/deploy-local-voice-runtime.mjs']);
run(process.execPath, ['scripts/deploy-course-videos.mjs']);
console.log('Qualified TrillionAI platform release completed.');
