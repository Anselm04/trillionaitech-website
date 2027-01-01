import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const gate=await import('../workers/commercial-gate.js');
const products=await import('../workers/course-products.js');
const source=fs.readFileSync('workers/commercial-gate.js','utf8');
const config=fs.readFileSync('wrangler.commercial.jsonc','utf8');
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));

function env(){
  const store=new Map();
  return{store,ACCESS_SIGNING_SECRET:'access-secret',STRIPE_WEBHOOK_SECRET:'whsec-test',COURSE_KV:{async get(key,options){const value=store.has(key)?store.get(key):null;if(value==null)return null;if(options?.type==='json')return typeof value==='string'?JSON.parse(value):value;return typeof value==='string'?value:JSON.stringify(value);},async put(key,value){store.set(key,value);}},ORIGIN:{async fetch(){return new Response('origin',{status:200});}}};
}
async function signature(payload,secret,timestamp=Math.floor(Date.now()/1000)){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${payload}`)));return`t=${timestamp},v1=${[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('')}`;}
async function webhook(e,{session='cs_test_COMMERCIAL1',paymentLink}){const payload=JSON.stringify({type:'checkout.session.completed',created:Math.floor(Date.now()/1000),data:{object:{id:session,payment_status:'paid',payment_link:paymentLink}}});return gate.default.fetch(new Request('https://example.com/api/stripe-webhook',{method:'POST',headers:{'stripe-signature':await signature(payload,e.STRIPE_WEBHOOK_SECRET)},body:payload}),e);}

test('commercial worker excludes unqualified multimodal runtime routes',()=>{
  for(const path of ['/vendor/webllm/','/vendor/sherpa-onnx/','/platform/voice/','/platform/xr/','/platform/video/','/courses/xr/','/courses/video/'])assert.doesNotMatch(source,new RegExp(path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
});

test('commercial deployment target is reproducible from source control',()=>{
  assert.match(config,/workers\/commercial-gate\.js/);
  assert.match(config,/trillion-ai-tech-website/);
  assert.equal(pkg.scripts['deploy:commercial-gate'],'npx wrangler deploy --config wrangler.commercial.jsonc');
});

test('specialist purchase creates v2 entitlement and unlocks only that product',async()=>{
  const e=env();const product=products.COURSE_PRODUCTS['offer-pricing'];
  assert.equal((await webhook(e,{paymentLink:product.paymentLinks[0]})).status,200);
  e.store.set(product.page,'offer page');
  const landing=await gate.default.fetch(new Request(`https://example.com${product.page}?session_id=cs_test_COMMERCIAL1`),e);
  assert.equal(landing.status,303);
  const cookie=/tat_course_offer_pricing=([^;,]+)/.exec(landing.headers.get('set-cookie')||'')?.[1];assert.ok(cookie);
  const allowed=await gate.default.fetch(new Request(`https://example.com${product.page}`,{headers:{cookie:`tat_course_offer_pricing=${cookie}`}}),e);
  assert.equal(allowed.status,200);
  assert.equal(await allowed.text(),'offer page');
  const wrong=products.COURSE_PRODUCTS['digital-launch'].page;
  assert.equal((await gate.default.fetch(new Request(`https://example.com${wrong}`,{headers:{cookie:`tat_course_offer_pricing=${cookie}`}}),e)).status,401);
});

test('bundle handoff mints every granted product cookie',async()=>{
  const e=env();const bundle=products.COURSE_PRODUCTS.bundle;
  await webhook(e,{paymentLink:bundle.paymentLinks[0],session:'cs_test_BUNDLECOMMERCIAL'});e.store.set(bundle.page,'bundle');
  const response=await gate.default.fetch(new Request(`https://example.com${bundle.page}?session_id=cs_test_BUNDLECOMMERCIAL`),e);
  assert.equal(response.status,303);
  const cookies=response.headers.get('set-cookie')||'';
  for(const grant of bundle.grants)assert.match(cookies,new RegExp(`${products.productCookieName(grant)}=`));
  assert.ok(e.store.has('entitlement:starter:cs_test_BUNDLECOMMERCIAL'));
});

test('legacy Starter entitlement remains accepted',async()=>{
  const e=env();e.store.set('entitlement:starter:cs_test_LEGACY','{"product":"starter"}');e.store.set(products.STARTER_PAGE,'starter page');
  const response=await gate.default.fetch(new Request(`https://example.com${products.STARTER_PAGE}?session_id=cs_test_LEGACY`),e);
  assert.equal(response.status,303);
  assert.match(response.headers.get('set-cookie')||'',/tat_starter_access=/);
});
