const AI_VERSION='0.2.86';
const AI_REVISION='38f1bf9c80b1c005775c9308303530a6aaa87f09';
const SHERPA_VERSION='v1.13.8';
const SHERPA_COMMIT='11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf';
const ASR_REVISION='d42f2d9f7ca24806fb667456a18a9f1b60f70d16';
const TTS_REVISION='bd40e754cc2296745e9234cb6b9a7017186acdb3';

function binaryMetadataKey(path){return `binary-meta:${path}`;}
async function exists(env,key){return (await env.COURSE_KV.get(key))!==null;}
async function binaryExists(env,key){
  if(await env.COURSE_KV.get(key,{type:'arrayBuffer'})!==null)return true;
  let metadata=null;
  try{metadata=await env.COURSE_KV.get(binaryMetadataKey(key),{type:'json'});}catch(_){}
  const count=Number(metadata?.chunkCount||0),prefix=String(metadata?.chunkPrefix||'');
  if(!Number.isInteger(count)||count<=0||!prefix)return false;
  const[first,last]=await Promise.all([
    env.COURSE_KV.get(`${prefix}:0`,{type:'arrayBuffer'}),
    env.COURSE_KV.get(`${prefix}:${count-1}`,{type:'arrayBuffer'}),
  ]);
  return first!==null&&last!==null;
}

async function aiReady(env){
  const manifestKey=`/vendor/webllm/${AI_VERSION}/manifest.json`;
  let manifest=null;
  try{manifest=await env.COURSE_KV.get(manifestKey,{type:'json'});}catch(_){}
  if(manifest?.selfHosted!==true||manifest?.engine!=='webllm'||manifest?.version!==AI_VERSION)return false;
  if(manifest?.modelRevision!==AI_REVISION||String(manifest?.modelLicense||'').toLowerCase()!=='apache-2.0')return false;
  const prefix=`/vendor/webllm/${AI_VERSION}/`,base=manifest?.model?.baseUrl,lib=manifest?.model?.modelLibUrl;
  if(typeof base!=='string'||!base.startsWith(prefix)||typeof lib!=='string'||!lib.startsWith(prefix))return false;
  if(manifest?.model?.id!=='SmolLM2-135M-Instruct-q0f16-MLC')return false;
  const required=[
    `${prefix}webllm.js`,`${prefix}provenance.json`,`${prefix}MODEL-LICENSE.txt`,
    `${base}/mlc-chat-config.json`,`${base}/ndarray-cache.json`,`${base}/tokenizer.json`,`${base}/tokenizer_config.json`,
  ];
  const text=await Promise.all(required.map(key=>exists(env,key)));
  return text.every(Boolean)&&await binaryExists(env,lib);
}

async function voiceReady(env){
  const base=`/vendor/sherpa-onnx/${SHERPA_VERSION}`;
  let manifest=null;
  try{manifest=await env.COURSE_KV.get(`${base}/manifest.json`,{type:'json'});}catch(_){}
  if(manifest?.selfHosted!==true||manifest?.engine!=='sherpa-onnx'||manifest?.version!==SHERPA_VERSION)return false;
  if(manifest?.engineCommit!==SHERPA_COMMIT||manifest?.asrModelRevision!==ASR_REVISION||manifest?.ttsModelRevision!==TTS_REVISION)return false;
  if(manifest?.asrModelLicense!=='Apache-2.0'||manifest?.ttsModelLicense!=='Apache-2.0')return false;
  const textKeys=[
    `${base}/provenance.json`,`${base}/asr/sherpa-onnx-wasm-main-asr.js`,`${base}/tts/sherpa-onnx-wasm-main-tts.js`,
    `${base}/asr/MODEL-README.md`,`${base}/tts/MODEL-LICENSE.txt`,
  ];
  const binaryKeys=[
    `${base}/asr/sherpa-onnx-wasm-main-asr.wasm`,`${base}/asr/sherpa-onnx-wasm-main-asr.data`,
    `${base}/tts/sherpa-onnx-wasm-main-tts.wasm`,`${base}/tts/sherpa-onnx-wasm-main-tts.data`,
  ];
  const[text,binaries]=await Promise.all([
    Promise.all(textKeys.map(key=>exists(env,key))),
    Promise.all(binaryKeys.map(key=>binaryExists(env,key))),
  ]);
  return text.every(Boolean)&&binaries.every(Boolean);
}

async function videoReady(env){
  let manifest=null;
  try{manifest=await env.COURSE_KV.get('/courses/video/ai-business-starter/manifest.json',{type:'json'});}catch(_){}
  if(manifest?.renderMode!=='trillionai-motion-graphics-v1'||manifest?.narrationEngine!=='trillionai-local-kitten'||!Array.isArray(manifest?.videos)||manifest.videos.length!==8)return false;
  for(const item of manifest.videos){
    for(const variantName of ['lesson','short']){
      const variant=item?.[variantName];
      if(!variant?.src||!variant?.captions||!variant?.srt||!variant?.transcript)return false;
      if(!(await binaryExists(env,variant.src)))return false;
      for(const key of [variant.captions,variant.srt,variant.transcript])if(!(await exists(env,key)))return false;
    }
  }
  return true;
}

export async function platformAssetReadiness(env){
  const[page,knowledge,tutor,aiRuntime,voice,xrRuntime,xrScene,xrProbe,voiceProbe,videoProbe,video]=await Promise.all([
    exists(env,'/downloads/r/7f9c2a4e8b61-starter.html'),
    exists(env,'/courses/knowledge/ai-business-starter.json'),
    exists(env,'/platform/tutor/tutor-ui.js'),
    aiReady(env),voiceReady(env),
    exists(env,'/platform/xr/xr-runtime.js'),
    exists(env,'/courses/xr/ai-business-starter-scene.js'),
    exists(env,'/platform/xr/runtime-probe.html'),
    exists(env,'/platform/voice/runtime-probe.html'),
    exists(env,'/platform/video/runtime-probe.html'),
    videoReady(env),
  ]);
  return{page,knowledge,tutor,aiRuntime,voice,xr:xrRuntime&&xrScene&&xrProbe,video:video&&videoProbe};
}

export async function handlePlatformAssetHealth(request,env){
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD'}});
  const assetReadiness=await platformAssetReadiness(env);
  const body=JSON.stringify({schema:'trillionai-platform-asset-health-v2',assetReadiness});
  return new Response(request.method==='HEAD'?null:body,{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}

export const runtimeReadinessInternals={aiReady,voiceReady,videoReady,binaryExists,AI_REVISION,SHERPA_COMMIT,ASR_REVISION,TTS_REVISION};
