import { handlePlatformAssetHealth } from './runtime-readiness.js';

const COOKIE='tat_qualification_access';
const ACCESS_SECONDS=60*60*6;
const SECURITY_HEADERS={
  'x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer',
  'x-frame-options':'DENY',
  'x-robots-tag':'noindex, nofollow, noarchive',
  'permissions-policy':'camera=(), microphone=(self), geolocation=(), xr-spatial-tracking=(self)',
};

function typeFor(path){
  if(path.endsWith('.html'))return'text/html; charset=utf-8';
  if(path.endsWith('.css'))return'text/css; charset=utf-8';
  if(path.endsWith('.js')||path.endsWith('.mjs'))return'application/javascript; charset=utf-8';
  if(path.endsWith('.json'))return'application/json; charset=utf-8';
  if(path.endsWith('.svg'))return'image/svg+xml; charset=utf-8';
  if(path.endsWith('.vtt'))return'text/vtt; charset=utf-8';
  if(path.endsWith('.srt'))return'application/x-subrip; charset=utf-8';
  if(path.endsWith('.txt')||path.endsWith('.md'))return'text/plain; charset=utf-8';
  if(path.endsWith('.mp4'))return'video/mp4';
  if(path.endsWith('.webm'))return'video/webm';
  if(path.endsWith('.wasm'))return'application/wasm';
  if(/\.(?:data|onnx|bin)$/.test(path))return'application/octet-stream';
  return'application/octet-stream';
}
function isBinary(path){return /\.(?:wasm|data|onnx|bin|mp4|webm)$/.test(path);}
function binaryMetadataKey(path){return`binary-meta:${path}`;}
function cookieValue(request,name){for(const part of (request.headers.get('cookie')||'').split(';')){const[key,...rest]=part.trim().split('=');if(key===name)return rest.join('=');}return'';}
function safeEqual(a,b){a=String(a||'');b=String(b||'');if(a.length!==b.length)return false;let out=0;for(let i=0;i<a.length;i++)out|=a.charCodeAt(i)^b.charCodeAt(i);return out===0;}
function base64Url(bytes){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');}
async function hmac(message,secret){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return base64Url(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(message))));}
async function createSession(secret,now=Math.floor(Date.now()/1000)){const payload=base64Url(new TextEncoder().encode(JSON.stringify({exp:now+ACCESS_SECONDS})));return`${payload}.${await hmac(payload,secret)}`;}
async function verifySession(token,secret,now=Math.floor(Date.now()/1000)){try{const[payload,sig]=String(token||'').split('.');if(!payload||!sig||!safeEqual(sig,await hmac(payload,secret)))return false;const raw=payload.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(payload.length/4)*4,'=');const data=JSON.parse(atob(raw));return Number(data.exp)>=now;}catch(_){return false;}}
function parseRange(header,size){const match=/^bytes=(\d*)-(\d*)$/.exec(String(header||'').trim());if(!match||(!match[1]&&!match[2]))return null;let start,end;if(!match[1]){const suffix=Number(match[2]);if(!Number.isInteger(suffix)||suffix<=0)return null;start=Math.max(0,size-suffix);end=size-1;}else{start=Number(match[1]);end=match[2]?Number(match[2]):size-1;if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=size||end<start)return null;end=Math.min(size-1,end);}return{start,end};}
function headers(path){return new Headers({...SECURITY_HEADERS,'content-type':typeFor(path),'cache-control':'private, no-store, max-age=0'});}

async function authorised(request,env){
  if(!env.QUALIFICATION_SECRET)return false;
  const header=request.headers.get('x-trillionai-qualification');
  if(header&&safeEqual(header,env.QUALIFICATION_SECRET))return true;
  return verifySession(cookieValue(request,COOKIE),env.QUALIFICATION_SECRET);
}
async function unlock(request,env,url){
  if(!env.QUALIFICATION_SECRET)return new Response('Qualification access unavailable',{status:503,headers:SECURITY_HEADERS});
  const token=url.searchParams.get('token')||'';
  if(!safeEqual(token,env.QUALIFICATION_SECRET))return new Response('Not found',{status:404,headers:SECURITY_HEADERS});
  const next=url.searchParams.get('next')||'/';
  const safeNext=next.startsWith('/')&&!next.startsWith('//')?next:'/';
  const session=await createSession(env.QUALIFICATION_SECRET);
  const destination=new URL(safeNext,url.origin);
  const responseHeaders=new Headers({...SECURITY_HEADERS,location:destination.toString(),'cache-control':'no-store'});
  responseHeaders.append('set-cookie',`${COOKIE}=${session}; Path=/; Max-Age=${ACCESS_SECONDS}; HttpOnly; Secure; SameSite=Strict`);
  return new Response(null,{status:303,headers:responseHeaders});
}
async function chunked(request,env,path,metadata){
  const count=Number(metadata?.chunkCount||0),size=Number(metadata?.size||0),prefix=String(metadata?.chunkPrefix||'');
  if(!Number.isInteger(count)||count<=0||!Number.isFinite(size)||size<=0||!prefix)return null;
  const out=headers(path);out.set('content-type',metadata.contentType||typeFor(path));out.set('content-length',String(size));out.set('accept-ranges','none');
  if(request.method==='HEAD')return new Response(null,{status:200,headers:out});
  let index=0;
  return new Response(new ReadableStream({async pull(controller){if(index>=count){controller.close();return;}const value=await env.COURSE_KV.get(`${prefix}:${index}`,{type:'arrayBuffer'});if(value===null){controller.error(new Error(`Missing qualification binary chunk ${index}`));return;}controller.enqueue(new Uint8Array(value));index+=1;}}),{status:200,headers:out});
}
async function directBinary(request,env,path){
  const body=await env.COURSE_KV.get(path,{type:'arrayBuffer'});if(body===null)return null;
  const bytes=new Uint8Array(body),out=headers(path);out.set('accept-ranges','bytes');
  const requested=request.headers.get('range');
  if(requested){const range=parseRange(requested,bytes.byteLength);if(!range){out.set('content-range',`bytes */${bytes.byteLength}`);return new Response(null,{status:416,headers:out});}const slice=bytes.slice(range.start,range.end+1);out.set('content-range',`bytes ${range.start}-${range.end}/${bytes.byteLength}`);out.set('content-length',String(slice.byteLength));return new Response(request.method==='HEAD'?null:slice,{status:206,headers:out});}
  out.set('content-length',String(bytes.byteLength));return new Response(request.method==='HEAD'?null:bytes,{status:200,headers:out});
}
async function serveKv(request,env,path){
  if(isBinary(path)){
    let metadata=null;try{metadata=await env.COURSE_KV.get(binaryMetadataKey(path),{type:'json'});}catch(_){}
    if(metadata){const response=await chunked(request,env,path,metadata);if(response)return response;}
    const direct=await directBinary(request,env,path);if(direct)return direct;
    return new Response('Qualification asset unavailable',{status:404,headers:SECURITY_HEADERS});
  }
  const body=await env.COURSE_KV.get(path);if(body===null)return new Response('Qualification asset unavailable',{status:404,headers:SECURITY_HEADERS});
  return new Response(request.method==='HEAD'?null:body,{status:200,headers:headers(path)});
}

export default{async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==='/__qualification/unlock'&&request.method==='GET')return unlock(request,env,url);
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{...SECURITY_HEADERS,allow:'GET, HEAD'}});
  if(!(await authorised(request,env)))return new Response('Not found',{status:404,headers:SECURITY_HEADERS});
  if(path==='/api/platform-asset-health')return handlePlatformAssetHealth(request,env);
  if(path==='/')return new Response('TrillionAI qualification environment',{status:200,headers:{...SECURITY_HEADERS,'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
  return serveKv(request,env,path);
}};

export const qualificationGateInternals={authorised,createSession,verifySession,parseRange,serveKv};
