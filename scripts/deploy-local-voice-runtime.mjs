import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { wranglerArgs, selectedWranglerConfig } from './wrangler-target.mjs';

const version=process.env.SHERPA_VERSION||'v1.13.8';
const expectedCommit=process.env.TRILLIONAI_SHERPA_COMMIT||'11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf';
const expectedAsrRevision=process.env.TRILLIONAI_ASR_REVISION||'d42f2d9f7ca24806fb667456a18a9f1b60f70d16';
const expectedTtsRevision=process.env.TRILLIONAI_TTS_REVISION||'bd40e754cc2296745e9234cb6b9a7017186acdb3';
const expectedAsrRepo=process.env.TRILLIONAI_ASR_REPO||'csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17';
const expectedTtsRepo=process.env.TRILLIONAI_TTS_REPO||'csukuangfj/kitten-nano-en-v0_1-fp16';
const root=process.cwd();
const sourceRoot=path.join(root,'vendor','sherpa-onnx',version);
const stagingRoot=path.join(root,'.build','voice-kv-deploy',version);
const CHUNK_BYTES=20*1024*1024;
const manifestPath=path.join(sourceRoot,'manifest.json');
const provenancePath=path.join(sourceRoot,'provenance.json');
const ttsLicensePath=path.join(sourceRoot,'tts','MODEL-LICENSE.txt');
const asrReadmePath=path.join(sourceRoot,'asr','MODEL-README.md');

if(!fs.existsSync(sourceRoot))throw new Error(`Voice runtime is not built: ${sourceRoot}`);
for(const file of [manifestPath,provenancePath,ttsLicensePath,asrReadmePath])if(!fs.existsSync(file)||fs.statSync(file).size<=0)throw new Error(`Voice package evidence is missing: ${file}`);
for(const [name,value] of [['TRILLIONAI_SHERPA_COMMIT',expectedCommit],['TRILLIONAI_ASR_REVISION',expectedAsrRevision],['TRILLIONAI_TTS_REVISION',expectedTtsRevision]])if(!/^[0-9a-f]{40}$/i.test(value))throw new Error(`${name} must be an immutable 40-character revision`);

const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8'));
if(manifest.selfHosted!==true||manifest.engine!=='sherpa-onnx'||manifest.version!==version)throw new Error('Voice manifest identity does not match deployment target');
if(manifest.engineCommit!==expectedCommit||provenance.engineCommit!==expectedCommit)throw new Error(`Voice engine revision mismatch; expected ${expectedCommit}`);
if(manifest.asrModelRepository!==expectedAsrRepo||manifest.asrModelRevision!==expectedAsrRevision||provenance.asr?.repository!==expectedAsrRepo||provenance.asr?.revision!==expectedAsrRevision)throw new Error('ASR immutable snapshot provenance mismatch');
if(manifest.ttsModelRepository!==expectedTtsRepo||manifest.ttsModelRevision!==expectedTtsRevision||provenance.tts?.repository!==expectedTtsRepo||provenance.tts?.revision!==expectedTtsRevision)throw new Error('TTS immutable snapshot provenance mismatch');
if(manifest.asrModelLicense!=='Apache-2.0'||manifest.ttsModelLicense!=='Apache-2.0'||provenance.asr?.license!=='Apache-2.0'||provenance.tts?.license!=='Apache-2.0')throw new Error('Voice model licence provenance is not the approved Apache-2.0 policy');
if(provenance.asr?.licenseEvidence!=='asr/MODEL-README.md')throw new Error('ASR licence evidence path is invalid');
if(provenance.tts?.licenseFile!=='tts/MODEL-LICENSE.txt')throw new Error('TTS licence evidence path is invalid');
if(!/apache-2.0/i.test(fs.readFileSync(asrReadmePath,'utf8')))throw new Error('ASR model README does not contain expected Apache-2.0 licence metadata');
if(!/Apache License/i.test(fs.readFileSync(ttsLicensePath,'utf8')))throw new Error('TTS licence file does not contain the expected Apache licence');

fs.rmSync(stagingRoot,{recursive:true,force:true});
fs.mkdirSync(stagingRoot,{recursive:true});

function runWrangler(args){const resolved=wranglerArgs(args);const result=spawnSync('npx',['wrangler',...resolved],{cwd:root,stdio:'inherit'});if(result.error||result.status!==0)throw result.error||new Error(`Wrangler failed: wrangler ${resolved.join(' ')}`);}
function put(key,file){runWrangler(['kv','key','put',key,'--path',file,'--binding','COURSE_KV','--remote']);}
function contentType(publicPath){if(publicPath.endsWith('.js')||publicPath.endsWith('.mjs'))return'application/javascript; charset=utf-8';if(publicPath.endsWith('.json'))return'application/json; charset=utf-8';if(publicPath.endsWith('.txt')||publicPath.endsWith('.md'))return'text/plain; charset=utf-8';if(publicPath.endsWith('.wasm'))return'application/wasm';if(/\.(data|onnx|bin)$/.test(publicPath))return'application/octet-stream';return'application/octet-stream';}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const full=path.join(dir,entry.name);return entry.isDirectory()?walk(full):[full];});}
function deployFile(file){
  const relative=path.relative(sourceRoot,file).split(path.sep).join('/');
  const publicPath=`/vendor/sherpa-onnx/${version}/${relative}`;
  const size=fs.statSync(file).size;
  if(size<=CHUNK_BYTES){put(publicPath,file);return'direct';}
  const digest=crypto.createHash('sha256').update(publicPath).digest('hex').slice(0,24);
  const prefix=`binary-chunk:${digest}`;
  const fileStage=path.join(stagingRoot,digest);fs.mkdirSync(fileStage,{recursive:true});
  const handle=fs.openSync(file,'r');let offset=0,index=0;
  try{while(offset<size){const length=Math.min(CHUNK_BYTES,size-offset);const buffer=Buffer.allocUnsafe(length);if(fs.readSync(handle,buffer,0,length,offset)!==length)throw new Error(`Short read: ${file}`);const chunkPath=path.join(fileStage,`chunk-${index}.bin`);fs.writeFileSync(chunkPath,buffer);put(`${prefix}:${index}`,chunkPath);offset+=length;index+=1;}}finally{fs.closeSync(handle);}
  const metadata={version:1,publicPath,size,chunkBytes:CHUNK_BYTES,chunkCount:index,chunkPrefix:prefix,contentType:contentType(publicPath)};
  const metadataPath=path.join(fileStage,'metadata.json');fs.writeFileSync(metadataPath,JSON.stringify(metadata));put(`binary-meta:${publicPath}`,metadataPath);return'chunked';
}

const requiredRuntime=[
  'asr/sherpa-onnx-wasm-main-asr.js','asr/sherpa-onnx-wasm-main-asr.wasm','asr/sherpa-onnx-wasm-main-asr.data',
  'tts/sherpa-onnx-wasm-main-tts.js','tts/sherpa-onnx-wasm-main-tts.wasm','tts/sherpa-onnx-wasm-main-tts.data',
];
for(const relative of requiredRuntime){const file=path.join(sourceRoot,...relative.split('/'));if(!fs.existsSync(file)||fs.statSync(file).size<=0)throw new Error(`Required voice runtime asset missing: ${relative}`);}

const files=walk(sourceRoot).filter(file=>file!==manifestPath).sort();
let direct=0,chunked=0;
for(const file of files){const mode=deployFile(file);if(mode==='direct')direct+=1;else chunked+=1;}
put(`/vendor/sherpa-onnx/${version}/manifest.json`,manifestPath);
const target=selectedWranglerConfig()||'default production config';
console.log(`Deployed TrillionAI voice runtime ${version} via ${target}: ${direct} direct files, ${chunked} sharded files; Sherpa ${expectedCommit}; ASR ${expectedAsrRevision}; TTS ${expectedTtsRevision}; readiness manifest published last.`);
