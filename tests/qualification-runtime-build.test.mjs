import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const script=fs.readFileSync('scripts/build-qualification-runtimes.mjs','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));

test('runtime build preflight requires the complete local toolchain',()=>{
  for(const tool of ['node','npm','npx','git','python3','curl','emcc','ffmpeg','ffprobe','rsvg-convert'])assert.match(script,new RegExp(`requireCommand\\('${tool}'`));
  for(const module of ['huggingface_hub','sherpa_onnx','soundfile'])assert.match(script,new RegExp(module));
  assert.equal(pkg.scripts['check:qualification-build-machine'],'node scripts/build-qualification-runtimes.mjs --check');
});

test('runtime build order is AI then voice then narrated video then package verification',()=>{
  const ai=script.indexOf("run('npm',['run','build:ai-runtime'])");
  const voice=script.indexOf("run('npm',['run','build:voice-runtime'])");
  const render=script.indexOf("run('npm',['run','render:videos']");
  const pack=script.indexOf("run('npm',['run','package:videos'])");
  const verify=script.indexOf("run('npm',['run','verify:video-runtime'])");
  assert.ok(ai>=0&&voice>ai&&render>voice&&pack>render&&verify>pack);
  assert.equal(pkg.scripts['build:qualification-runtimes'],'node scripts/build-qualification-runtimes.mjs');
});

test('runtime build command never deploys or mutates production infrastructure',()=>{
  assert.doesNotMatch(script,/wrangler|release:deploy|deploy:qualification|deploy:ai-runtime|deploy:voice-runtime|deploy:videos/);
  assert.match(script,/No production deployment was performed/);
});
