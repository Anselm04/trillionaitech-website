import { COURSE_PRODUCTS, STARTER_PAGE, grantsForPaymentLink, productCookieName, productForPaidPath, isProductLandingPage } from './course-products.js';

const ACCESS_SECONDS=60*60*24*180;
const ENTITLEMENT_V2_PREFIX='entitlement:v2:';
const LEGACY_STARTER_PREFIX='entitlement:starter:';
const STARTER_ASSETS=new Set([
  STARTER_PAGE,
  '/courses/starter-course.js','/courses/depth/starter-depth.js',
  '/courses/gold-standard-starter.js','/courses/gold-standard-starter.css','/courses/gold-standard-starter-visuals.css',
  '/assets/course-starter/customer-evidence-map.svg','/assets/course-starter/offer-engine.svg','/assets/course-starter/pricing-engine.svg',
]);
const SECURITY_HEADERS={'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-frame-options':'SAMEORIGIN','permissions-policy':'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()'};

function bytesToBase64Url(bytes){let binary='';for(const b of bytes)binary+=String.fromCharCode(b);return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');}
function base64UrlToString(value){const base64=value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=');return atob(base64);}
function bytesToHex(bytes){return Array.from(bytes).map(b=>b.toString(16).padStart(2,'0')).join('');}
async function hmacBytes(message,secret){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(message)));}
async function hmacBase64Url(message,secret){return bytesToBase64Url(await hmacBytes(message,secret));}
function timingSafeEqual(a,b){if(a.length!==b.length)return false;let out=0;for(let i=0;i<a.length;i++)out|=a.charCodeAt(i)^b.charCodeAt(i);return out===0;}

export async function createCommercialAccessToken({product,sessionId,now=Math.floor(Date.now()/1000)},secret){const payload=bytesToBase64Url(new TextEncoder().encode(JSON.stringify({p:product,s:sessionId,exp:now+ACCESS_SECONDS})));return `${payload}.${await hmacBase64Url(payload,secret)}`;}
export async function verifyCommercialAccessToken(token,product,secret,now=Math.floor(Date.now()/1000)){try{const[payload,signature]=String(token||'').split('.');if(!payload||!signature)return false;const expected=await hmacBase64Url(payload,secret);if(!timingSafeEqual(signature,expected))return false;const data=JSON.parse(base64UrlToString(payload));return data.p===product&&/^cs_(?:live|test)_[A-Za-z0-9]+$/.test(data.s||'')&&Number(data.exp)>=now;}catch(_){return false;}}
export function commercialCookieValue(request,name){const header=request.headers.get('cookie')||'';for(const part of header.split(';')){const[key,...rest]=part.trim().split('=');if(key===name)return rest.join('=');}return'';}
export async function verifyCommercialStripeSignature(payload,signatureHeader,signingSecret,now=Math.floor(Date.now()/1000)){if(!signatureHeader||!signingSecret)return false;const fields=signatureHeader.split(',').map(v=>v.trim());const timestamp=fields.find(v=>v.startsWith('t='))?.slice(2);const signatures=fields.filter(v=>v.startsWith('v1=')).map(v=>v.slice(3));if(!timestamp||!signatures.length||Math.abs(now-Number(timestamp))>300)return false;const expected=bytesToHex(await hmacBytes(`${timestamp}.${payload}`,signingSecret));return signatures.some(sig=>timingSafeEqual(sig,expected));}

function productForPath(path){if(STARTER_ASSETS.has(path))return'starter';return productForPaidPath(path);}
function landingPage(path,product){return product==='starter'?path===STARTER_PAGE:isProductLandingPage(path,product);}
function typeFor(path){if(path.endsWith('.html'))return'text/html; charset=utf-8';if(path.endsWith('.css'))return'text/css; charset=utf-8';if(path.endsWith('.js')||path.endsWith('.mjs'))return'application/javascript; charset=utf-8';if(path.endsWith('.svg'))return'image/svg+xml; charset=utf-8';return'text/plain; charset=utf-8';}
function purchaseRequired(){return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Purchase required — TrillionAI Tech</title></head><body><main><h1>Purchase required</h1><p>This course is available to verified purchasers.</p></main></body></html>',{status:401,headers:{...SECURITY_HEADERS,'content-type':'text/html; charset=utf-8','cache-control':'no-store'}});}
async function serveKv(request,env,path){const body=await env.COURSE_KV.get(path);if(body===null)return new Response('Course asset unavailable',{status:502,headers:{...SECURITY_HEADERS,'cache-control':'no-store'}});return new Response(request.method==='HEAD'?null:body,{status:200,headers:{...SECURITY_HEADERS,'content-type':typeFor(path),'cache-control':'private, no-store, max-age=0','x-robots-tag':'noindex, nofollow, noarchive'}});}

async function recordEntitlement(request,env){
  if(!env.STRIPE_WEBHOOK_SECRET)return new Response('Webhook unavailable',{status:503});
  const payload=await request.text();
  if(!(await verifyCommercialStripeSignature(payload,request.headers.get('stripe-signature'),env.STRIPE_WEBHOOK_SECRET)))return new Response('Invalid signature',{status:400});
  let event;try{event=JSON.parse(payload);}catch(_){return new Response('Invalid JSON',{status:400});}
  if(!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type))return new Response('ok',{status:200});
  const session=event.data?.object||{};
  if(session.payment_status!=='paid'||!/^cs_(?:live|test)_[A-Za-z0-9]+$/.test(session.id||''))return new Response('ok',{status:200});
  const products=grantsForPaymentLink(session.payment_link);
  if(!products.length)return new Response('ok',{status:200});
  const record={version:2,products,payment_link:session.payment_link,created:event.created||Math.floor(Date.now()/1000)};
  await env.COURSE_KV.put(`${ENTITLEMENT_V2_PREFIX}${session.id}`,JSON.stringify(record));
  if(products.includes('starter'))await env.COURSE_KV.put(`${LEGACY_STARTER_PREFIX}${session.id}`,JSON.stringify({product:'starter',payment_link:session.payment_link,created:record.created}));
  return new Response('ok',{status:200});
}

async function loadEntitlement(env,sessionId){
  if(!/^cs_(?:live|test)_[A-Za-z0-9]+$/.test(sessionId||''))return null;
  for(let attempt=0;attempt<4;attempt++){
    let value=null;try{value=await env.COURSE_KV.get(`${ENTITLEMENT_V2_PREFIX}${sessionId}`,{type:'json'});}catch(_){}
    if(value&&Array.isArray(value.products))return value;
    if(attempt<3)await new Promise(resolve=>setTimeout(resolve,400));
  }
  if(await env.COURSE_KV.get(`${LEGACY_STARTER_PREFIX}${sessionId}`))return{version:1,products:['starter']};
  return null;
}

async function serveProtected(request,env,url,path,product){
  if(!env.ACCESS_SIGNING_SECRET)return new Response('Course access unavailable',{status:503,headers:{...SECURITY_HEADERS,'cache-control':'no-store'}});
  const sessionId=landingPage(path,product)?url.searchParams.get('session_id'):null;
  if(sessionId){
    const entitlement=await loadEntitlement(env,sessionId);
    if(!entitlement?.products?.includes(product))return purchaseRequired();
    const clean=new URL(request.url);clean.searchParams.delete('session_id');
    const headers=new Headers({Location:clean.toString(),'cache-control':'no-store',...SECURITY_HEADERS});
    for(const grantedProduct of entitlement.products){const token=await createCommercialAccessToken({product:grantedProduct,sessionId},env.ACCESS_SIGNING_SECRET);headers.append('set-cookie',`${productCookieName(grantedProduct)}=${token}; Path=/; Max-Age=${ACCESS_SECONDS}; HttpOnly; Secure; SameSite=Lax`);}
    return new Response(null,{status:303,headers});
  }
  const token=commercialCookieValue(request,productCookieName(product));
  if(!(await verifyCommercialAccessToken(token,product,env.ACCESS_SIGNING_SECRET)))return purchaseRequired();
  return serveKv(request,env,path);
}

export default{async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==='/api/stripe-webhook'){if(request.method!=='POST')return new Response('Method not allowed',{status:405,headers:{Allow:'POST'}});return recordEntitlement(request,env);}
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405,headers:{Allow:'GET, HEAD',...SECURITY_HEADERS}});
  const product=productForPath(path);
  if(product)return serveProtected(request,env,url,path,product);
  return env.ORIGIN.fetch(request);
}};

export const commercialGateInternals={STARTER_ASSETS,productForPath,loadEntitlement,recordEntitlement,serveProtected};
