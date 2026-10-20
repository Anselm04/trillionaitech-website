import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html','utf8');
const ui = fs.readFileSync('platform/voice/voice-ui.js','utf8');
const worker = fs.readFileSync('workers/course-gate.js','utf8');

test('paid course wires voice UI and stylesheet exactly once', () => {
  assert.equal((html.match(/platform\/voice\/voice-ui\.js/g)||[]).length,1);
  assert.equal((html.match(/platform\/voice\/voice\.css/g)||[]).length,1);
});

test('voice capture begins only from explicit Start voice action', () => {
  assert.match(ui,/Start voice/);
  assert.match(ui,/data-voice-start/);
  assert.doesNotMatch(ui,/bootVoice[\s\S]{0,800}\.start\(\)/);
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

test('all voice assets stay behind starter entitlement', () => {
  for (const path of ['/platform/voice/voice-ui.js','/platform/voice/voice.css','/platform/voice/voice-session-controller.js','/platform/voice/microphone.js','/platform/voice/voice-provider.js','/platform/voice/local-stt-provider.js','/platform/voice/local-tts-provider.js','/platform/voice/vad-provider.js']) {
    assert.match(worker,new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),`${path} must be protected`);
  }
});
