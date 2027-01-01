import { COURSE_PRODUCTS, STARTER_PAGE, productCookieName } from '../workers/course-products.js';

const BASE = String(process.env.TRILLIONAI_BASE_URL || 'https://trillionaitech.com').replace(/\/$/, '');
const STARTER_COOKIE = String(process.env.TRILLIONAI_COURSE_COOKIE || '').trim();
const EXPECTED_AI_REVISION='38f1bf9c80b1c005775c9308303530a6aaa87f09';
const EXPECTED_SHERPA_COMMIT='11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf';
const EXPECTED_ASR_REVISION='d42f2d9f7ca24806fb667456a18a9f1b60f70d16';
const EXPECTED_TTS_REVISION='bd40e754cc2296745e9234cb6b9a7017186acdb3';

function parseJsonEnv(name) {
  const raw=String(process.env[name]||'').trim();
  if(!raw)return {};
  try { const parsed=JSON.parse(raw); return parsed && typeof parsed==='object' ? parsed : {}; }
  catch (_) { console.error(`${name} must be valid JSON`); process.exit(2); }
}

const PRODUCT_COOKIES=parseJsonEnv('TRILLIONAI_PRODUCT_COOKIES_JSON');
const PRODUCT_SESSIONS=parseJsonEnv('TRILLIONAI_PRODUCT_SESSION_IDS_JSON');
if(STARTER_COOKIE)PRODUCT_COOKIES.starter=STARTER_COOKIE;

const checks=[];
let failed=false;
function record(name,ok,details={}){
  checks.push({name,ok,...details});
  if(!ok)failed=true;
  console.log(`${ok?'PASS':'FAIL'} ${name}${details.message?` — ${details.message}`:''}`);
}
function cookieHeader(product,value){return `${productCookieName(product)}=${value}`;}
async function request(path,{cookie='',range=null}={}){
  const headers={};
  if(cookie)headers.cookie=cookie;
  if(range)headers.range=range;
  return fetch(`${BASE}${path}`,{method:'GET',headers,redirect:'manual'});
}
function cookieFromSetCookie(header,name){
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return new RegExp(`(?:^|,\\s*)${escaped}=([^;,]+)`).exec(header||'')?.[1]||'';
}

const commercialProducts={starter:{id:'starter',page:STARTER_PAGE,assets:[STARTER_PAGE]},...COURSE_PRODUCTS};
for(const product of Object.values(commercialProducts)){
  const denied=await request(product.page);
  record(`unauthorised denied ${product.id} landing`,denied.status===401,{status:denied.status});

  const sessionId=String(PRODUCT_SESSIONS[product.id]||'').trim();
  if(sessionId){
    const handoff=await request(`${product.page}?session_id=${encodeURIComponent(sessionId)}`);
    const setCookie=handoff.headers.get('set-cookie')||'';
    const expectedName=productCookieName(product.id);
    const issued=cookieFromSetCookie(setCookie,expectedName);
    record(`session handoff redirects ${product.id}`,handoff.status===303&&handoff.headers.get('location')===`${BASE}${product.page}`,{status:handoff.status});
    record(`session handoff mints ${product.id} cookie`,Boolean(issued));
    if(issued)PRODUCT_COOKIES[product.id]=issued;
    if(product.id==='bundle')for(const grant of product.grants)record(`bundle handoff mints ${grant} cookie`,Boolean(cookieFromSetCookie(setCookie,productCookieName(grant))));
  }

  const cookie=String(PRODUCT_COOKIES[product.id]||'').trim();
  if(cookie)for(const asset of product.assets){
    const allowed=await request(asset,{cookie:cookieHeader(product.id,cookie)});
    record(`authorised loads ${product.id} ${asset}`,allowed.status===200,{status:allowed.status});
  }
}

if(!PRODUCT_COOKIES.starter){
  console.error('TRILLIONAI_COURSE_COOKIE (or starter in TRILLIONAI_PRODUCT_COOKIES_JSON / TRILLIONAI_PRODUCT_SESSION_IDS_JSON) is required for full multimodal production verification.');
  process.exit(2);
}
const starterCookie=cookieHeader('starter',PRODUCT_COOKIES.starter);

const protectedPaths=[
  '/downloads/r/7f9c2a4e8b61-starter.html','/courses/knowledge/ai-business-starter.json',
  '/platform/tutor/tutor-ui.js','/platform/tutor/runtime-probe.html',
  '/platform/voice/voice-ui.js','/platform/voice/runtime-probe.html',
  '/platform/xr/xr-runtime.js','/platform/xr/runtime-probe.html','/courses/xr/ai-business-starter-scene.js',
  '/platform/video/video-ui.js','/platform/video/runtime-probe.html',
  '/vendor/webllm/0.2.86/manifest.json','/vendor/webllm/0.2.86/webllm.js',
];
for(const path of protectedPaths){
  const denied=await request(path);
  record(`unauthorised denied ${path}`,denied.status===401,{status:denied.status});
  const allowed=await request(path,{cookie:starterCookie});
  record(`authorised loads ${path}`,allowed.status===200,{status:allowed.status});
}

const healthResponse=await request('/api/platform-asset-health');
let health=null;
try{health=healthResponse.ok?await healthResponse.json():null;}catch(_){}
record('platform asset health endpoint loads',healthResponse.status===200&&health?.schema==='trillionai-platform-asset-health-v2',{status:healthResponse.status,schema:health?.schema});
const readiness=health?.assetReadiness||{};
for(const key of ['page','knowledge','tutor','aiRuntime','voice','xr','video'])record(`platform asset health ${key}`,readiness[key]===true);
record('platform health exposes readiness booleans only',Object.values(readiness).every(value=>typeof value==='boolean'));

const aiManifestResponse=await request('/vendor/webllm/0.2.86/manifest.json',{cookie:starterCookie});
let aiManifest=null;
try{aiManifest=aiManifestResponse.ok?await aiManifestResponse.json():null;}catch(_){}
record('self-hosted AI manifest loads',aiManifestResponse.status===200&&aiManifest?.selfHosted===true,{status:aiManifestResponse.status});
record('AI engine is pinned WebLLM',aiManifest?.engine==='webllm'&&aiManifest?.version==='0.2.86'&&aiManifest?.modelRevision===EXPECTED_AI_REVISION);
record('AI model licence is approved',String(aiManifest?.modelLicense||'').toLowerCase()==='apache-2.0');
record('AI model is same-origin protected',typeof aiManifest?.model?.baseUrl==='string'&&aiManifest.model.baseUrl.startsWith('/vendor/webllm/')&&typeof aiManifest?.model?.modelLibUrl==='string'&&aiManifest.model.modelLibUrl.startsWith('/vendor/webllm/'));
if(aiManifest?.model?.modelLibUrl){
  const denied=await request(aiManifest.model.modelLibUrl,{range:'bytes=0-1023'});
  record('unauthorised AI model library denied',denied.status===401,{status:denied.status});
  const allowed=await request(aiManifest.model.modelLibUrl,{cookie:starterCookie,range:'bytes=0-1023'});
  record('authorised AI model library is retrievable',[200,206].includes(allowed.status),{status:allowed.status});
}else record('authorised AI model library is retrievable',false,{message:'AI manifest has no model library path'});

const voiceManifestResponse=await request('/vendor/sherpa-onnx/v1.13.8/manifest.json',{cookie:starterCookie});
let voiceManifest=null;
try{voiceManifest=voiceManifestResponse.ok?await voiceManifestResponse.json():null;}catch(_){}
record('self-hosted voice manifest loads',voiceManifestResponse.status===200&&voiceManifest?.selfHosted===true,{status:voiceManifestResponse.status});
record('voice engine is pinned sherpa-onnx',voiceManifest?.engine==='sherpa-onnx'&&voiceManifest?.version==='v1.13.8'&&voiceManifest?.engineCommit===EXPECTED_SHERPA_COMMIT);
record('voice ASR snapshot is pinned',voiceManifest?.asrModelRevision===EXPECTED_ASR_REVISION&&voiceManifest?.asrModelLicense==='Apache-2.0');
record('voice TTS snapshot is pinned',voiceManifest?.ttsModelRevision===EXPECTED_TTS_REVISION&&voiceManifest?.ttsModelLicense==='Apache-2.0');
record('voice runtime is English pilot pack',voiceManifest?.asrLanguage==='en'&&voiceManifest?.ttsLanguage==='en');

const videoManifestResponse=await request('/courses/video/ai-business-starter/manifest.json',{cookie:starterCookie});
let videoManifest=null;
try{videoManifest=videoManifestResponse.ok?await videoManifestResponse.json():null;}catch(_){}
record('narrated video manifest loads',videoManifestResponse.status===200,{status:videoManifestResponse.status});
record('video manifest proves motion graphics',videoManifest?.renderMode==='trillionai-motion-graphics-v1');
record('video manifest proves local narration',videoManifest?.narrationEngine==='trillionai-local-kitten');
record('video manifest contains eight lessons',Array.isArray(videoManifest?.videos)&&videoManifest.videos.length===8);
const firstVideo=videoManifest?.videos?.[0]?.lesson?.src;
if(firstVideo){
  const denied=await request(firstVideo,{range:'bytes=0-1023'});
  record('unauthorised MP4 range denied',denied.status===401,{status:denied.status});
  const ranged=await request(firstVideo,{cookie:starterCookie,range:'bytes=0-1023'});
  const bytes=ranged.status===206?new Uint8Array(await ranged.arrayBuffer()):new Uint8Array();
  record('authorised MP4 supports HTTP byte ranges',ranged.status===206&&bytes.length>0&&bytes.length<=1024,{status:ranged.status,bytes:bytes.length,contentRange:ranged.headers.get('content-range')});
}else record('authorised MP4 supports HTTP byte ranges',false,{message:'video manifest did not provide first lesson source'});

const result={schema:'trillionai-deployed-verification-v3',generatedAt:new Date().toISOString(),baseUrl:BASE,passed:!failed,expected:{aiRevision:EXPECTED_AI_REVISION,sherpaCommit:EXPECTED_SHERPA_COMMIT,asrRevision:EXPECTED_ASR_REVISION,ttsRevision:EXPECTED_TTS_REVISION},checks};
console.log(JSON.stringify(result,null,2));
process.exit(failed?1:0);
