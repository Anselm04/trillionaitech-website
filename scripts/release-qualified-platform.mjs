import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const REPORT = path.join(ROOT, 'build', 'qualification', 'trillion-platform-runtime.json');
const DEPLOY = process.argv.includes('--deploy');
const EXPECTED_AI_REVISION = process.env.TRILLIONAI_WEBLLM_MODEL_REVISION || '38f1bf9c80b1c005775c9308303530a6aaa87f09';
const EXPECTED_SHERPA_COMMIT = process.env.TRILLIONAI_SHERPA_COMMIT || '11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf';
const EXPECTED_ASR_REVISION = process.env.TRILLIONAI_ASR_REVISION || 'd42f2d9f7ca24806fb667456a18a9f1b60f70d16';
const EXPECTED_TTS_REVISION = process.env.TRILLIONAI_TTS_REVISION || 'bd40e754cc2296745e9234cb6b9a7017186acdb3';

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
function requireRevision(name,value){if(!/^[0-9a-f]{40}$/i.test(value))fail(`${name} must be an immutable 40-character revision`);}
function provesPass(evidence,label){if(!evidence.includes('"passed": true')&&!evidence.includes('"passed":true'))fail(`${label} evidence does not prove a passing qualification`);}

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
const voiceProbe=requiredProbe(report,'real-device voice probe');
const xrProbe=requiredProbe(report,'real-device immersive XR probe');
const videoProbe=requiredProbe(report,'video media probe');
const videoBrowserProbe=requiredProbe(report,'deployed browser video probe');

const browserEvidence=String(browserProbe.stdout||'');
if(!browserEvidence.includes('trillionai-ai-browser-verification-v1'))fail('browser runtime probe did not emit TrillionAI AI verification evidence');
provesPass(browserEvidence,'browser runtime probe');
if(!browserEvidence.includes(EXPECTED_AI_REVISION))fail(`browser runtime probe did not prove AI model revision ${EXPECTED_AI_REVISION}`);

for(const [name,value] of [['TRILLIONAI_SHERPA_COMMIT',EXPECTED_SHERPA_COMMIT],['TRILLIONAI_ASR_REVISION',EXPECTED_ASR_REVISION],['TRILLIONAI_TTS_REVISION',EXPECTED_TTS_REVISION]])requireRevision(name,value);
const voiceEvidence=String(voiceProbe.stdout||'');
if(!voiceEvidence.includes('trillionai-voice-device-verification-v1'))fail('real-device voice probe did not emit structured TrillionAI voice evidence');
provesPass(voiceEvidence,'real-device voice');
for(const expected of [EXPECTED_SHERPA_COMMIT,EXPECTED_ASR_REVISION,EXPECTED_TTS_REVISION])if(!voiceEvidence.includes(expected))fail(`real-device voice evidence is not bound to expected runtime provenance: ${expected}`);
for(const proof of ['"microphone": true','"tts": true','"bargeIn": true'])if(!voiceEvidence.includes(proof)&&!voiceEvidence.includes(proof.replace(': ',':')))fail(`real-device voice evidence is missing ${proof}`);

const xrEvidence=String(xrProbe.stdout||'');
if(!xrEvidence.includes('trillionai-xr-device-verification-v1'))fail('real-device XR probe did not emit structured TrillionAI XR evidence');
provesPass(xrEvidence,'real-device XR');
for(const proof of ['"immersiveSession": true','"referenceSpace": true','"controllerSelection": true','"tutorContextBridge": true'])if(!xrEvidence.includes(proof)&&!xrEvidence.includes(proof.replace(': ',':')))fail(`real-device XR evidence is missing ${proof}`);

const videoEvidence=String(videoProbe.stdout||'');
if(!videoEvidence.includes('trillionai-video-runtime-verification-v1'))fail('video media probe did not emit structured TrillionAI video evidence');
provesPass(videoEvidence,'video media probe');
for(const proof of ['"renderMode": "trillionai-motion-graphics-v1"','"narrationEngine": "trillionai-local-kitten"','"videos": 16','"videoCodec": "h264"','"audioCodec": "aac"'])if(!videoEvidence.includes(proof)&&!videoEvidence.includes(proof.replace(': ',':')))fail(`video media evidence is missing ${proof}`);

const videoBrowserEvidence=String(videoBrowserProbe.stdout||'');
if(!videoBrowserEvidence.includes('trillionai-video-browser-verification-v1'))fail('deployed browser video probe did not emit structured browser playback evidence');
provesPass(videoBrowserEvidence,'deployed browser video');
for(const proof of ['"lessonDecoded": true','"shortDecoded": true','"captions": true','"transcript": true','"videoCount": 8'])if(!videoBrowserEvidence.includes(proof)&&!videoBrowserEvidence.includes(proof.replace(': ',':')))fail(`deployed browser video evidence is missing ${proof}`);

const currentHead = gitHead();
if (report.gitHead && currentHead && report.gitHead !== currentHead) fail(`qualification was produced for ${report.gitHead}, but current revision is ${currentHead}`);

console.log(`Runtime qualification accepted: ${suppliedHash}`);
console.log(`Qualified source files: ${report.sourceManifest.length}`);
console.log(`Qualified runtime artifacts: ${report.runtimeManifest.length}`);
console.log(`Verified AI browser model revision: ${EXPECTED_AI_REVISION}`);
console.log(`Verified voice runtime: Sherpa ${EXPECTED_SHERPA_COMMIT}; ASR ${EXPECTED_ASR_REVISION}; TTS ${EXPECTED_TTS_REVISION}`);
console.log('Verified immersive XR device execution and tutor-context bridge.');
console.log('Verified 16 H.264/AAC narrated course videos with captions/transcripts and protected browser decoding.');
if (!DEPLOY) {
  console.log('Release dry-run passed. Use --deploy only when production publication is intended.');
  process.exit(0);
}

if (process.env.TRILLIONAI_RELEASE_CONFIRM !== 'YES') fail('set TRILLIONAI_RELEASE_CONFIRM=YES for an intentional production release');

run('npx', ['wrangler', 'deploy']);
run(process.execPath, ['scripts/deploy-platform-assets.mjs']);
run(process.execPath, ['scripts/deploy-self-hosted-webllm.mjs']);
run(process.execPath, ['scripts/deploy-local-voice-runtime.mjs']);
run(process.execPath, ['scripts/deploy-course-videos.mjs']);
console.log('Qualified TrillionAI platform release completed.');
