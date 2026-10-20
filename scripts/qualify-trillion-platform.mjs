import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const ROOT=process.cwd();
const LEVEL=process.argv.includes('--runtime')?'runtime':'source';
const OUT_DIR=path.join(ROOT,'build','qualification');
const REPORT_PATH=path.join(OUT_DIR,`trillion-platform-${LEVEL}.json`);

function walk(dir){if(!fs.existsSync(dir))return[];return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const full=path.join(dir,entry.name);return entry.isDirectory()?walk(full):[full];});}
function rel(file){return path.relative(ROOT,file).split(path.sep).join('/');}
function sha256(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function exists(file){return fs.existsSync(path.join(ROOT,file));}
function gitHead(){const result=spawnSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'});return result.status===0?String(result.stdout||'').trim():null;}
function fileBytes(dir,exclude=new Set()){return walk(dir).filter(file=>!exclude.has(file)).reduce((sum,file)=>sum+fs.statSync(file).size,0);}
function hashEntries(files){return[...new Set(files)].filter(file=>fs.existsSync(file)&&fs.statSync(file).isFile()).sort().map(file=>({file:rel(file),sha256:sha256(file),bytes:fs.statSync(file).size}));}

const criticalRoots=['platform','courses','downloads/r','workers','scripts','tests'];
const criticalExact=['package.json','wrangler.jsonc','wrangler.commercial.jsonc'];
const criticalFiles=[...criticalRoots.flatMap(root=>walk(path.join(ROOT,root))),...criticalExact.map(file=>path.join(ROOT,file))]
  .filter(file=>fs.existsSync(file)&&fs.statSync(file).isFile())
  .filter(file=>/\.(?:js|mjs|json|css|html|sh|py|jsonc)$/.test(file))
  .filter((file,index,all)=>all.indexOf(file)===index).sort();
const tests=walk(path.join(ROOT,'tests')).filter(file=>file.endsWith('.test.mjs')).sort();
const results=[];
const runtimeArtifacts=new Set();
let failed=false;

function record(name,ok,details={}){results.push({name,ok,...details});if(!ok)failed=true;process.stdout.write(`${ok?'PASS':'FAIL'} ${name}${details.message?` — ${details.message}`:''}\n`);}
function run(name,command,args,options={}){
  const started=Date.now();
  const result=spawnSync(command,args,{cwd:ROOT,encoding:'utf8',env:{...process.env,...(options.env||{})},maxBuffer:64*1024*1024});
  const ok=!result.error&&result.status===0;
  record(name,ok,{command:[command,...args].join(' '),exitCode:result.status,durationMs:Date.now()-started,stdout:String(result.stdout||'').slice(-12000),stderr:String(result.stderr||result.error?.message||'').slice(-12000)});
  return ok;
}
function runRuntimeProbe(name,envName){
  const command=String(process.env[envName]||'').trim();
  if(!command){record(name,false,{message:`${envName} is required for genuine runtime qualification`});return false;}
  const started=Date.now();
  const result=spawnSync(command,{cwd:ROOT,encoding:'utf8',env:process.env,shell:true,maxBuffer:64*1024*1024});
  const ok=!result.error&&result.status===0;
  record(name,ok,{command,exitCode:result.status,durationMs:Date.now()-started,stdout:String(result.stdout||'').slice(-12000),stderr:String(result.stderr||result.error?.message||'').slice(-12000)});
  return ok;
}

record('critical source files discovered',criticalFiles.length>30,{count:criticalFiles.length});
record('test files discovered',tests.length>15,{count:tests.length});
for(const file of criticalFiles.filter(file=>/\.(?:js|mjs)$/.test(file)))run(`syntax ${rel(file)}`,process.execPath,['--check',file]);
if(tests.length)run('node test suite',process.execPath,['--test',...tests]);

const mandatory=[
  'platform/progress/progress-sync.js','platform/tutor/tutor-controller.js','platform/tutor/webllm-provider.js','platform/voice/voice-session-controller.js',
  'platform/xr/xr-runtime.js','platform/xr/webxr-session.js','platform/video/video-ui.js','courses/xr/ai-business-starter-scene.js','courses/video/ai-business-starter-video-projects.js',
  'workers/access-session.js','workers/commercial-gate.js','workers/course-gate.js','workers/platform-gate.js','workers/course-products.js','workers/progress-api.js','workers/root-gate.js',
  'scripts/verify-deployed-platform.mjs','scripts/verify-video-runtime.mjs','scripts/release-qualified-platform.mjs','wrangler.commercial.jsonc',
];
for(const file of mandatory)record(`required ${file}`,exists(file));

if(LEVEL==='runtime'){
  const aiRoot=path.join(ROOT,'vendor','webllm','0.2.86');
  const aiManifestPath=path.join(aiRoot,'manifest.json');
  let aiManifest=null;try{aiManifest=JSON.parse(fs.readFileSync(aiManifestPath,'utf8'));}catch(_){}
  record('self-hosted AI manifest',Boolean(aiManifest));
  record('self-hosted AI engine/version',aiManifest?.selfHosted===true&&aiManifest?.engine==='webllm'&&aiManifest?.version==='0.2.86');
  record('self-hosted WebLLM browser bundle',fs.existsSync(path.join(aiRoot,'webllm.js'))&&fs.statSync(path.join(aiRoot,'webllm.js')).size>0);
  const aiPrefix='/vendor/webllm/0.2.86/';
  const modelBase=aiManifest?.model?.baseUrl?.startsWith(aiPrefix)?path.join(aiRoot,aiManifest.model.baseUrl.slice(aiPrefix.length)):'';
  const modelLib=aiManifest?.model?.modelLibUrl?.startsWith(aiPrefix)?path.join(aiRoot,aiManifest.model.modelLibUrl.slice(aiPrefix.length)):'';
  for(const name of ['mlc-chat-config.json','ndarray-cache.json','tokenizer.json','tokenizer_config.json'])record(`AI model ${name}`,Boolean(modelBase&&fs.existsSync(path.join(modelBase,name))&&fs.statSync(path.join(modelBase,name)).size>0));
  record('AI model WASM library',Boolean(modelLib&&fs.existsSync(modelLib)&&fs.statSync(modelLib).size>0));
  if(aiManifest){const actualPackageBytes=fileBytes(aiRoot,new Set([aiManifestPath]));record('AI package byte manifest matches',Number(aiManifest.packageBytes)===actualPackageBytes,{expected:aiManifest.packageBytes,actual:actualPackageBytes});record('AI package stays inside configured storage budget',actualPackageBytes<=Number(process.env.TRILLIONAI_MAX_AI_RUNTIME_BYTES||450000000),{bytes:actualPackageBytes});}
  for(const file of walk(aiRoot))runtimeArtifacts.add(file);

  const voiceRoot=path.join(ROOT,'vendor','sherpa-onnx','v1.13.8');
  const voiceManifestPath=path.join(voiceRoot,'manifest.json');
  let voiceManifest=null;try{voiceManifest=JSON.parse(fs.readFileSync(voiceManifestPath,'utf8'));}catch(_){}
  const voiceIdentity=voiceManifest?.selfHosted===true&&voiceManifest?.engine==='sherpa-onnx'&&voiceManifest?.version==='v1.13.8'&&voiceManifest?.engineCommit==='11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf'&&voiceManifest?.asrModelRevision==='d42f2d9f7ca24806fb667456a18a9f1b60f70d16'&&voiceManifest?.ttsModelRevision==='bd40e754cc2296745e9234cb6b9a7017186acdb3'&&voiceManifest?.asrModelLicense==='Apache-2.0'&&voiceManifest?.ttsModelLicense==='Apache-2.0';
  record('voice runtime manifest',voiceIdentity);
  const voiceRequired=[path.join(voiceRoot,'asr','sherpa-onnx-wasm-main-asr.js'),path.join(voiceRoot,'asr','sherpa-onnx-wasm-main-asr.wasm'),path.join(voiceRoot,'asr','sherpa-onnx-wasm-main-asr.data'),path.join(voiceRoot,'tts','sherpa-onnx-wasm-main-tts.js'),path.join(voiceRoot,'tts','sherpa-onnx-wasm-main-tts.wasm'),path.join(voiceRoot,'tts','sherpa-onnx-wasm-main-tts.data')];
  for(const file of voiceRequired)record(`voice runtime ${rel(file)}`,fs.existsSync(file)&&fs.statSync(file).size>0);
  for(const file of walk(voiceRoot))runtimeArtifacts.add(file);

  const videoRoot=path.join(ROOT,'build','course-videos','ai-business-starter');
  const manifestPath=path.join(videoRoot,'manifest.json');
  let manifest=null;try{manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));}catch(_){}
  record('video runtime manifest',Boolean(manifest));
  record('video render mode',manifest?.renderMode==='trillionai-motion-graphics-v1');
  record('video narration engine',manifest?.narrationEngine==='trillionai-local-kitten');
  record('eight video projects',Array.isArray(manifest?.videos)&&manifest.videos.length===8);
  if(fs.existsSync(manifestPath))runtimeArtifacts.add(manifestPath);
  const publicPrefix='/courses/video/ai-business-starter/';
  const localFrom=value=>value?.startsWith(publicPrefix)?path.join(videoRoot,value.slice(publicPrefix.length)):'';
  for(const item of manifest?.videos||[])for(const variant of ['lesson','short']){const media=item?.[variant];for(const[field,minBytes]of[['src',1024],['captions',1],['srt',1],['transcript',1]]){const file=localFrom(media?.[field]);record(`${field} ${item.id} ${variant}`,Boolean(file&&fs.existsSync(file)&&fs.statSync(file).size>=minBytes));if(file&&fs.existsSync(file))runtimeArtifacts.add(file);}}
  run('video media probe',process.execPath,['scripts/verify-video-runtime.mjs']);
  record('runtime artifact set discovered',runtimeArtifacts.size>70,{count:runtimeArtifacts.size});

  runRuntimeProbe('browser runtime probe','TRILLIONAI_BROWSER_RUNTIME_PROBE');
  runRuntimeProbe('real-device voice probe','TRILLIONAI_DEVICE_RUNTIME_PROBE');
  runRuntimeProbe('real-device immersive XR probe','TRILLIONAI_XR_DEVICE_PROBE');
}

fs.mkdirSync(OUT_DIR,{recursive:true});
const report={schema:'trillionai-qualification-v1',generatedAt:new Date().toISOString(),gitHead:gitHead(),level:LEVEL,node:process.version,platform:`${process.platform}-${process.arch}`,passed:!failed,results,sourceManifest:hashEntries(criticalFiles),...(LEVEL==='runtime'?{runtimeManifest:hashEntries([...runtimeArtifacts])}:{})};
const canonical=JSON.stringify(report);report.reportSha256=crypto.createHash('sha256').update(canonical).digest('hex');
fs.writeFileSync(REPORT_PATH,JSON.stringify(report,null,2)+'\n');
console.log(`Qualification report: ${REPORT_PATH}`);console.log(`Git revision: ${report.gitHead||'unavailable'}`);console.log(`Runtime artifacts: ${report.runtimeManifest?.length||0}`);console.log(`Report SHA-256: ${report.reportSha256}`);
process.exit(failed?1:0);
