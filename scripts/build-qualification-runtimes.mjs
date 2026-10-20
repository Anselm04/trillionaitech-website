import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT=process.cwd();
const CHECK_ONLY=process.argv.includes('--check');

function run(command,args,{capture=false,env={}}={}){
  const result=spawnSync(command,args,{cwd:ROOT,encoding:'utf8',stdio:capture?'pipe':'inherit',env:{...process.env,...env},maxBuffer:64*1024*1024});
  if(result.error||result.status!==0){
    const detail=String(result.stderr||result.error?.message||'').trim();
    throw new Error(`${command} ${args.join(' ')} failed${detail?`: ${detail}`:''}`);
  }
  return String(result.stdout||'');
}
function requireCommand(command,args=['--version']){run(command,args,{capture:true});process.stdout.write(`PASS tool ${command}\n`);}
function requirePythonImports(){
  run('python3',['-c','import huggingface_hub, sherpa_onnx, soundfile; print("python runtime dependencies ok")'],{capture:true});
  process.stdout.write('PASS Python huggingface_hub + sherpa_onnx + soundfile\n');
}
function requireFile(file,label=file){const full=path.join(ROOT,file);if(!fs.existsSync(full)||!fs.statSync(full).isFile())throw new Error(`${label} is missing: ${file}`);}
function resolveTtsModelDir(){
  const configured=String(process.env.TRILLIONAI_TTS_MODEL_DIR||'').trim();
  if(configured)return path.resolve(configured);
  const candidates=[
    path.join(ROOT,'.build','voice-models','tts','kitten-nano-en-v0_1-fp16'),
    path.join(ROOT,'.build','voice-models','tts'),
  ];
  for(const candidate of candidates){
    if(fs.existsSync(path.join(candidate,'model.fp16.onnx'))&&fs.existsSync(path.join(candidate,'voices.bin'))&&fs.existsSync(path.join(candidate,'tokens.txt'))&&fs.existsSync(path.join(candidate,'espeak-ng-data')))return candidate;
  }
  throw new Error('Pinned Kitten TTS model directory was not produced by the voice build');
}

try{
  requireCommand('node',['--version']);
  requireCommand('npm',['--version']);
  requireCommand('npx',['--version']);
  requireCommand('git',['--version']);
  requireCommand('python3',['--version']);
  requireCommand('curl',['--version']);
  requireCommand('emcc',['--version']);
  requireCommand('ffmpeg',['-version']);
  requireCommand('ffprobe',['-version']);
  requireCommand('rsvg-convert',['--version']);
  requirePythonImports();
  requireFile('package.json');
  requireFile('scripts/build-self-hosted-webllm.sh');
  requireFile('scripts/build-local-voice-runtime.sh');
  requireFile('scripts/render-course-videos.mjs');
  requireFile('scripts/verify-video-runtime.mjs');
  if(CHECK_ONLY){console.log('Runtime build-machine preflight passed.');process.exit(0);}

  console.log('Building pinned self-hosted AI runtime...');
  run('npm',['run','build:ai-runtime']);
  console.log('Building pinned self-hosted voice runtime...');
  run('npm',['run','build:voice-runtime']);
  const ttsModelDir=resolveTtsModelDir();
  console.log(`Rendering course videos with local Kitten TTS from ${ttsModelDir}...`);
  run('npm',['run','render:videos'],{env:{TRILLIONAI_TTS_MODEL_DIR:ttsModelDir}});
  run('npm',['run','package:videos']);
  run('npm',['run','verify:video-runtime']);
  console.log('Built AI, voice, and narrated video runtime artifacts. No production deployment was performed.');
}catch(error){
  console.error(`RUNTIME BUILD BLOCKED: ${error.message}`);
  process.exit(1);
}
