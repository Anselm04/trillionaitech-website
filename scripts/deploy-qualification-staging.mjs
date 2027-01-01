import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT=process.cwd();
const CONFIG='wrangler.qualification.jsonc';

function fail(message){console.error(`QUALIFICATION DEPLOY BLOCKED: ${message}`);process.exit(1);}
function requireFile(file,label=file){const full=path.join(ROOT,file);if(!fs.existsSync(full)||!fs.statSync(full).isFile()||fs.statSync(full).size<=0)fail(`${label} is missing: ${file}`);return full;}
function readJson(file,label=file){try{return JSON.parse(fs.readFileSync(requireFile(file,label),'utf8'));}catch(error){fail(`${label} is invalid JSON: ${error.message}`);}}
function run(command,args,env={}){const result=spawnSync(command,args,{cwd:ROOT,stdio:'inherit',env:{...process.env,...env}});if(result.error||result.status!==0)throw result.error||new Error(`${command} ${args.join(' ')} failed`);}

if(process.env.TRILLIONAI_QUALIFICATION_CONFIRM!=='YES')fail('set TRILLIONAI_QUALIFICATION_CONFIRM=YES for an intentional staging qualification deployment');
requireFile(CONFIG,'qualification Wrangler config');
requireFile('workers/qualification-gate.js');
requireFile('workers/runtime-readiness.js');

const ai=readJson('vendor/webllm/0.2.86/manifest.json','AI runtime manifest');
if(ai?.selfHosted!==true||ai?.engine!=='webllm'||ai?.modelRevision!=='38f1bf9c80b1c005775c9308303530a6aaa87f09')fail('AI runtime has not been built at the qualified immutable revision');
const voice=readJson('vendor/sherpa-onnx/v1.13.8/manifest.json','voice runtime manifest');
if(voice?.selfHosted!==true||voice?.engineCommit!=='11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf'||voice?.asrModelRevision!=='d42f2d9f7ca24806fb667456a18a9f1b60f70d16'||voice?.ttsModelRevision!=='bd40e754cc2296745e9234cb6b9a7017186acdb3')fail('voice runtime has not been built at the qualified immutable revisions');
const video=readJson('build/course-videos/ai-business-starter/manifest.json','video runtime manifest');
if(video?.renderMode!=='trillionai-motion-graphics-v1'||video?.narrationEngine!=='trillionai-local-kitten'||!Array.isArray(video?.videos)||video.videos.length!==8)fail('video runtime has not been fully rendered and packaged');

const targetEnv={TRILLIONAI_WRANGLER_CONFIG:CONFIG};
console.log('Qualification preflight passed. Deploying only to isolated Workers.dev + qualification KV.');
run('npx',['wrangler','deploy','--config',CONFIG]);
run(process.execPath,['scripts/deploy-platform-assets.mjs'],targetEnv);
run(process.execPath,['scripts/deploy-self-hosted-webllm.mjs'],targetEnv);
run(process.execPath,['scripts/deploy-local-voice-runtime.mjs'],targetEnv);
run(process.execPath,['scripts/deploy-course-videos.mjs'],targetEnv);
console.log('Isolated qualification staging deployment completed. Production routes were not modified.');
