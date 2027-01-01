import { cookieValue, verifyAccessToken } from './course-gate.js';
import { COURSE_PRODUCTS, productCookieName } from './course-products.js';

const PREFIX='progress:v1:';
const MAX_BODY_BYTES=32*1024;
const JSON_HEADERS={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};

function knownProduct(product){return product==='starter'||Boolean(COURSE_PRODUCTS[product]);}
function base64UrlDecode(value){const base64=String(value||'').replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(String(value||'').length/4)*4,'=');return atob(base64);}
function tokenSessionId(token){try{const payload=String(token||'').split('.')[0];const parsed=JSON.parse(base64UrlDecode(payload));return /^cs_(?:live|test)_[A-Za-z0-9]+$/.test(parsed?.s||'')?parsed.s:null;}catch(_){return null;}}
async function sessionHash(sessionId){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sessionId));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function progressKey(product,sessionId){return `${PREFIX}${product}:${await sessionHash(sessionId)}`;}

function cleanCompleted(value){const out={};if(!value||typeof value!=='object')return out;for(const[key,done]of Object.entries(value)){const i=Number(key);if(Number.isInteger(i)&&i>=0&&i<100&&done===true)out[String(i)]=true;}return out;}
function cleanScores(value){const out={};if(!value||typeof value!=='object')return out;for(const[key,score]of Object.entries(value)){const i=Number(key),n=Number(score);if(Number.isInteger(i)&&i>=0&&i<100&&Number.isInteger(n)&&n>=0&&n<=100)out[String(i)]=n;}return out;}
export function sanitizeProgress(value={}){return{version:1,completed:cleanCompleted(value.completed),quizScores:cleanScores(value.quizScores),challengeComplete:value.challengeComplete===true};}
export function mergeProgress(existing={},incoming={}){const a=sanitizeProgress(existing),b=sanitizeProgress(incoming),completed={...a.completed,...b.completed},quizScores={...a.quizScores};for(const[key,score]of Object.entries(b.quizScores))quizScores[key]=Math.max(Number(quizScores[key]||0),Number(score)||0);return{version:1,completed,quizScores,challengeComplete:a.challengeComplete||b.challengeComplete};}

async function authorise(request,env,product){if(!env.ACCESS_SIGNING_SECRET||!knownProduct(product))return null;const token=cookieValue(request,productCookieName(product));if(!token||!(await verifyAccessToken(token,product,env.ACCESS_SIGNING_SECRET)))return null;const sessionId=tokenSessionId(token);return sessionId?{sessionId,key:await progressKey(product,sessionId)}:null;}
function json(body,status=200){return new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});}

export async function handleProgressRequest(request,env,product){
  if(!knownProduct(product))return json({error:'unknown_course'},404);
  const auth=await authorise(request,env,product);
  if(!auth)return json({error:'purchase_access_required'},401);
  if(request.method==='GET'||request.method==='HEAD'){
    let stored=null;try{stored=await env.COURSE_KV.get(auth.key,{type:'json'});}catch(_){}
    const payload={schema:'trillionai-course-progress-v1',product,progress:sanitizeProgress(stored?.progress||stored||{}),updatedAt:stored?.updatedAt||null};
    return request.method==='HEAD'?new Response(null,{status:200,headers:JSON_HEADERS}):json(payload);
  }
  if(request.method!=='PUT'&&request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{...JSON_HEADERS,Allow:'GET, HEAD, PUT, POST'}});
  const length=Number(request.headers.get('content-length')||0);if(length>MAX_BODY_BYTES)return json({error:'payload_too_large'},413);
  let raw;try{const text=await request.text();if(new TextEncoder().encode(text).byteLength>MAX_BODY_BYTES)return json({error:'payload_too_large'},413);raw=JSON.parse(text||'{}');}catch(_){return json({error:'invalid_json'},400);}
  let current=null;try{current=await env.COURSE_KV.get(auth.key,{type:'json'});}catch(_){}
  const merged=mergeProgress(current?.progress||current||{},raw?.progress||raw||{});
  const record={schema:'trillionai-course-progress-v1',product,progress:merged,updatedAt:new Date().toISOString()};
  await env.COURSE_KV.put(auth.key,JSON.stringify(record));
  return json(record);
}

export const progressInternals={knownProduct,tokenSessionId,progressKey,authorise,MAX_BODY_BYTES};
