import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html','utf8');
const ui = fs.readFileSync('platform/voice/voice-ui.js','utf8');
const bootstrap = fs.readFileSync('platform/voice/voice-runtime-bootstrap.js','utf8');
const runtime = fs.readFileSync('platform/voice/sherpa-local-runtime.js','utf8');
const worker = fs.readFileSync('workers/course-gate.js','utf8');

test('paid course wires voice UI, bootstrap and stylesheet exactly once', () => {
  assert.equal((html.match(/platform\/voice\/voice-ui\.js/g)||[]).length,1);
  assert.equal((html.match(/platform\/voice\/voice-runtime-bootstrap\.js/g)||[]).length,1);
  assert.equal((html.match(/platform\/voice\/voice\.css/g)||[]).length,1);
});

test('voice capture begins only from explicit Start voice action', () => {
  assert.match(ui,/Start voice/);
  assert.match(ui,/data-voice-start/);
  assert.doesNotMatch(bootstrap,/getUserMedia/);
  assert.doesNotMatch(runtime,/navigator\.mediaDevices\.getUserMedia/);
});

test('voice UI has honest unsupported/runtime-unavailable states', () => {
  assert.match(ui,/Microphone unavailable/);
  assert.match(ui,/Local voice engine is not installed yet/);
  assert.match(ui,/text tutor remains available/i);
});

test('voice uses the existing grounded tutor bridge', () => {
  assert.match(ui,/TRILLIONAI_TUTOR_BRIDGE/);
  assert.doesNotMatch(ui,/createTutorController\(/);
});

test('voice UI binds only once even if boot is attempted again', () => {
  assert.match(ui,/dataset\.voiceBound/);
  assert.match(ui,/voiceBound === ['"]true['"]/);
});

test('headset or microphone device change ends active voice safely and requires explicit restart', () => {
  assert.match(ui,/devicechange/);
  assert.match(ui,/Audio device changed/);
  assert.match(ui,/session\?\.stop\(\)/);
});

test('complete voice namespace and self-hosted runtime stay behind starter entitlement', () => {
  assert.match(worker,/path\.startsWith\('\/platform\/voice\/'\)/);
  assert.match(worker,/path\.startsWith\('\/vendor\/sherpa-onnx\/'\)/);
});
