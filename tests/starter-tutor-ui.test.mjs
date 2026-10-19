import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync('downloads/r/7f9c2a4e8b61-starter.html', 'utf8');
const ui = fs.readFileSync('platform/tutor/tutor-ui.js', 'utf8');

test('starter course wires tutor module and stylesheet exactly once', () => {
  assert.equal((html.match(/platform\/tutor\/tutor-ui\.js/g) || []).length, 1);
  assert.equal((html.match(/platform\/tutor\/tutor\.css/g) || []).length, 1);
  assert.match(html, /type="module"[^>]+tutor-ui\.js/);
});

test('course-guide fallback is labeled honestly rather than AI', () => {
  assert.match(ui, /course-guide/);
  assert.match(ui, /Course Guide/);
  assert.match(ui, /Local AI Tutor/);
  assert.doesNotMatch(ui, /kind\s*===\s*['"]course-guide['"][^\n]+AI Tutor/);
});

test('UI renders source labels and workbook sharing defaults off', () => {
  assert.match(ui, /sourceLabel/);
  assert.match(ui, /Share current workbook note/);
  assert.match(ui, /type="checkbox"/);
  assert.doesNotMatch(ui, /type="checkbox"[^>]+checked/);
});
