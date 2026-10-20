import { cookieValue, verifyAccessToken } from './course-gate.js';
import { COURSE_PRODUCTS, productCookieName } from './course-products.js';

export function knownProduct(product){return product==='starter'||Boolean(COURSE_PRODUCTS[product]);}
function base64UrlDecode(value){const text=String(value||'');const base64=text.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(text.length/4)*4,'=');return atob(base64);}
export function tokenSessionId(token){try{const payload=String(token||'').split('.')[0];const parsed=JSON.parse(base64UrlDecode(payload));return /^cs_(?:live|test)_[A-Za-z0-9]+$/.test(parsed?.s||'')?parsed.s:null;}catch(_){return null;}}
export async function sessionHash(sessionId){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sessionId));return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');}
export async function authoriseProductRequest(request,env,product){
  if(!env.ACCESS_SIGNING_SECRET||!knownProduct(product))return null;
  const token=cookieValue(request,productCookieName(product));
  if(!token||!(await verifyAccessToken(token,product,env.ACCESS_SIGNING_SECRET)))return null;
  const sessionId=tokenSessionId(token);if(!sessionId)return null;
  return{product,sessionId,sessionHash:await sessionHash(sessionId)};
}
