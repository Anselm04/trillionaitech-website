import courseGate, { createAccessToken, verifyAccessToken, verifyStripeSignature, cookieValue, binaryMetadataKey, parseByteRange } from './course-gate.js';
import { productForPaidPath, grantsForPaymentLink, productCookieName, isProductLandingPage } from './course-products.js';

const STARTER_COOKIE = 'tat_starter_access';
const WEBLLM_PREFIX = '/vendor/webllm/';
const ENTITLEMENT_V2_PREFIX = 'entitlement:v2:';
const LEGACY_STARTER_PREFIX = 'entitlement:starter:';
const ACCESS_SECONDS = 60 * 60 * 24 * 180;
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()',
};

function typeFor(path) {
  if (path.endsWith('.html')) return 'text/html; charset=utf-8';
  if (path.endsWith('.css')) return 'text/css; charset=utf-8';
  if (path.endsWith('.js') || path.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (path.endsWith('.json')) return 'application/json; charset=utf-8';
  if (path.endsWith('.wasm')) return 'application/wasm';
  if (/\.(?:bin|data|onnx)$/.test(path)) return 'application/octet-stream';
  if (path.endsWith('.txt') || path.endsWith('.md')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}
function isBinary(path) { return /\.(?:wasm|bin|data|onnx)$/.test(path); }
function headersFor(path) {
  return new Headers({ ...SECURITY_HEADERS, 'content-type':typeFor(path), 'cache-control':'private, no-store, max-age=0', 'x-robots-tag':'noindex, nofollow, noarchive' });
}
function purchaseRequired() {
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Purchase required — TrillionAI Tech</title></head><body><main><h1>Purchase required</h1><p>This course is available to verified purchasers. If you have just paid, use the page Stripe redirected you to.</p></main></body></html>', { status:401, headers:{...SECURITY_HEADERS,'content-type':'text/html; charset=utf-8','cache-control':'no-store'} });
}

async function recordCourseEntitlements(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response('Webhook unavailable',{status:503});
  const payload=await request.text();
  const valid=await verifyStripeSignature(payload,request.headers.get('stripe-signature'),env.STRIPE_WEBHOOK_SECRET);
  if(!valid)return new Response('Invalid signature',{status:400});
  let event;
  try{event=JSON.parse(payload);}catch(_){return new Response('Invalid JSON',{status:400});}
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return new Response('ok',{status:200});
  const session=event.data?.object||{};
  if(session.payment_status!=='paid'||!/^cs_(?:live|test)_[A-Za-z0-9]+$/.test(session.id||''))return new Response('ok',{status:200});
  const products=grantsForPaymentLink(session.payment_link);
  if(!products.length)return new Response('ok',{status:200});
  const record={version:2,products,payment_link:session.payment_link,created:event.created||Math.floor(Date.now()/1000)};
  await env.COURSE_KV.put(`${ENTITLEMENT_V2_PREFIX}${session.id}`,JSON.stringify(record));
  if(products.includes('starter')){
    await env.COURSE_KV.put(`${LEGACY_STARTER_PREFIX}${session.id}`,JSON.stringify({product:'starter',payment_link:session.payment_link,created:record.created}));
  }
  return new Response('ok',{status:200});
}

async function loadEntitlement(env,sessionId){
  if(!/^cs_(?:live|test)_[A-Za-z0-9]+$/.test(sessionId||''))return null;
  for(let attempt=0;attempt<4;attempt++){
    let value=null;
    try{value=await env.COURSE_KV.get(`${ENTITLEMENT_V2_PREFIX}${sessionId}`,{type:'json'});}catch(_){}
    if(value&&Array.isArray(value.products))return value;
    if(attempt<3)await new Promise(resolve=>setTimeout(resolve,400));
  }
  return null;
}

async function servePaidCourseProduct(request,env,url,path,product){
  if(!env.ACCESS_SIGNING_SECRET)return new Response('Course access unavailable',{status:503,headers:{...SECURITY_HEADERS,'cache-control':'no-store'}});
  const sessionId=isProductLandingPage(path,product)?url.searchParams.get('session_id'):null;
  if(sessionId){
    const entitlement=await loadEntitlement(env,sessionId);
    if(!entitlement?.products?.includes(product))return purchaseRequired();
    const clean=new URL(request.url);clean.searchParams.delete('session_id');
    const headers=new Headers({Location:clean.toString(),'cache-control':'no-store',...SECURITY_HEADERS});
    for(const grantedProduct of entitlement.products){
      const token=await createAccessToken({product:grantedProduct,sessionId},env.ACCESS_SIGNING_SECRET);
      headers.append('set-cookie',`${productCookieName(grantedProduct)}=${token}; Path=/; Max-Age=${ACCESS_SECONDS}; HttpOnly; Secure; SameSite=Lax`);
    }
    return new Response(null,{status:303,headers});
  }
  const token=cookieValue(request,productCookieName(product));
  if(!(await verifyAccessToken(token,product,env.ACCESS_SIGNING_SECRET)))return purchaseRequired();
  return serveKv(request,env,path,true);
}

async function serveChunked(request, env, path, metadata) {
  const count=Number(metadata?.chunkCount||0),size=Number(metadata?.size||0),prefix=String(metadata?.chunkPrefix||'');
  if(!Number.isInteger(count)||count<=0||!Number.isFinite(size)||size<=0||!prefix)return null;
  const headers=headersFor(path);headers.set('content-type',metadata.contentType||typeFor(path));headers.set('content-length',String(size));headers.set('accept-ranges','none');
  if(request.method==='HEAD')return new Response(null,{status:200,headers});
  let index=0;
  const stream=new ReadableStream({async pull(controller){if(index>=count){controller.close();return;}const chunk=await env.COURSE_KV.get(`${prefix}:${index}`,{type:'arrayBuffer'});if(chunk===null){controller.error(new Error(`Missing self-hosted AI chunk ${index}`));return;}controller.enqueue(new Uint8Array(chunk));index+=1;}});
  return new Response(stream,{status:200,headers});
}
function serveDirectBinary(request,path,body){
  const bytes=new Uint8Array(body),size=bytes.byteLength,headers=headersFor(path);headers.set('accept-ranges','bytes');
  const requested=request.headers.get('range');
  if(requested){const range=parseByteRange(requested,size);if(!range){headers.set('content-range',`bytes */${size}`);headers.set('content-length','0');return new Response(null,{status:416,headers});}const slice=bytes.slice(range.start,range.end+1);headers.set('content-range',`bytes ${range.start}-${range.end}/${size}`);headers.set('content-length',String(slice.byteLength));return new Response(request.method==='HEAD'?null:slice,{status:206,headers});}
  headers.set('content-length',String(size));return new Response(request.method==='HEAD'?null:bytes,{status:200,headers});
}
async function serveProtectedWebLLM(request,env,path){
  if(!env.ACCESS_SIGNING_SECRET)return new Response('Course access unavailable',{status:503,headers:SECURITY_HEADERS});
  const token=cookieValue(request,STARTER_COOKIE);if(!(await verifyAccessToken(token,'starter',env.ACCESS_SIGNING_SECRET)))return purchaseRequired();
  if(isBinary(path)){const metadata=await env.COURSE_KV.get(binaryMetadataKey(path),{type:'json'});if(metadata){const chunked=await serveChunked(request,env,path,metadata);if(chunked)return chunked;}const body=await env.COURSE_KV.get(path,{type:'arrayBuffer'});if(body===null)return new Response('AI asset unavailable',{status:502,headers:SECURITY_HEADERS});return serveDirectBinary(request,path,body);}
  const body=await env.COURSE_KV.get(path);if(body===null)return new Response('AI asset unavailable',{status:502,headers:SECURITY_HEADERS});return new Response(request.method==='HEAD'?null:body,{status:200,headers:headersFor(path)});
}

async function serveKv(request,env,path,isProtected){
  const binary=isBinary(path);
  if(binary){const metadata=await env.COURSE_KV.get(binaryMetadataKey(path),{type:'json'});if(metadata){const response=await serveChunked(request,env,path,metadata);if(response)return response;}const body=await env.COURSE_KV.get(path,{type:'arrayBuffer'});if(body===null)return new Response('Course asset unavailable',{status:502,headers:SECURITY_HEADERS});return serveDirectBinary(request,path,body);}
  const body=await env.COURSE_KV.get(path);if(body===null)return new Response('Course asset unavailable',{status:502,headers:SECURITY_HEADERS});const headers=headersFor(path);if(!isProtected)headers.set('cache-control','public, max-age=300');return new Response(request.method==='HEAD'?null:body,{status:200,headers});
}
async function exists(env,key){return(await env.COURSE_KV.get(key))!==null;}
async function binaryExists(env,key){if(await env.COURSE_KV.get(key,{type:'arrayBuffer'})!==null)return true;let metadata=null;try{metadata=await env.COURSE_KV.get(binaryMetadataKey(key),{type:'json'});}catch(_){}const count=Number(metadata?.chunkCount||0),prefix=String(metadata?.chunkPrefix||'');if(!Number.isInteger(count)||count<=0||!prefix)return false;const[first,last]=await Promise.all([env.COURSE_KV.get(`${prefix}:0`,{type:'arrayBuffer'}),env.COURSE_KV.get(`${prefix}:${count-1}`,{type:'arrayBuffer'})]);return first!==null&&last!==null;}
async function aiReady(env){let manifest=null;try{manifest=await env.COURSE_KV.get('/vendor/webllm/0.2.86/manifest.json',{type:'json'});}catch(_){}if(manifest?.selfHosted!==true||manifest?.engine!=='webllm'||manifest?.version!=='0.2.86')return false;const prefix='/vendor/webllm/0.2.86/',base=manifest?.model?.baseUrl,lib=manifest?.model?.modelLibUrl;if(typeof base!=='string'||!base.startsWith(prefix)||typeof lib!=='string'||!lib.startsWith(prefix))return false;const required=['/vendor/webllm/0.2.86/webllm.js',`${base}/mlc-chat-config.json`,`${base}/ndarray-cache.json`,`${base}/tokenizer.json`,`${base}/tokenizer_config.json`];const text=await Promise.all(required.map(key=>exists(env,key)));return text.every(Boolean)&&await binaryExists(env,lib);}
async function voiceReady(env){let manifest=null;try{manifest=await env.COURSE_KV.get('/vendor/sherpa-onnx/v1.13.8/manifest.json',{type:'json'});}catch(_){}if(manifest?.selfHosted!==true||manifest?.engine!=='sherpa-onnx'||manifest?.version!=='v1.13.8')return false;const base='/vendor/sherpa-onnx/v1.13.8';const text=await Promise.all([`${base}/asr/sherpa-onnx-wasm-main-asr.js`,`${base}/tts/sherpa-onnx-wasm-main-tts.js`].map(key=>exists(env,key)));const binaries=await Promise.all([`${base}/asr/sherpa-onnx-wasm-main-asr.wasm`,`${base}/asr/sherpa-onnx-wasm-main-asr.data`,`${base}/tts/sherpa-onnx-wasm-main-tts.wasm`,`${base}/tts/sherpa-onnx-wasm-main-tts.data`].map(key=>binaryExists(env,key)));return text.every(Boolean)&&binaries.every(Boolean);}
async function assetHealth(env){const[page,knowledge,tutor,aiRuntime,voice,xrRuntime,xrScene]=await Promise.all([exists(env,'/downloads/r/7f9c2a4e8b61-starter.html'),exists(env,'/courses/knowledge/ai-business-starter.json'),exists(env,'/platform/tutor/tutor-ui.js'),aiReady(env),voiceReady(env),exists(env,'/platform/xr/xr-runtime.js'),exists(env,'/courses/xr/ai-business-starter-scene.js')]);let video=false;try{const manifest=await env.COURSE_KV.get('/courses/video/ai-business-starter/manifest.json',{type:'json'});video=manifest?.renderMode==='trillionai-motion-graphics-v1'&&manifest?.narrationEngine==='trillionai-local-kitten'&&Array.isArray(manifest?.videos)&&manifest.videos.length===8;}catch(_){}return{page,knowledge,tutor,aiRuntime,voice,xr:xrRuntime&&xrScene,video};}

export default{async fetch(request,env){const url=new URL(request.url),path=url.pathname;
  if(path==='/api/stripe-webhook'){if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});return recordCourseEntitlements(request,env);}
  if(path==='/api/platform-asset-health'){if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD',...SECURITY_HEADERS}});const assets=await assetHealth(env),body=JSON.stringify({schema:'trillionai-platform-asset-health-v1',assetReadiness:assets});return new Response(request.method==='HEAD'?null:body,{status:200,headers:{...SECURITY_HEADERS,'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});}
  if(request.method!=='GET'&&request.method!=='HEAD')return courseGate.fetch(request,env);
  const paidProduct=productForPaidPath(path);if(paidProduct)return servePaidCourseProduct(request,env,url,path,paidProduct);
  if(path.startsWith(WEBLLM_PREFIX))return serveProtectedWebLLM(request,env,path);
  return courseGate.fetch(request,env);
}};

export const platformGateInternals={assetHealth,aiReady,voiceReady,binaryExists,serveProtectedWebLLM,recordCourseEntitlements,loadEntitlement,servePaidCourseProduct};
