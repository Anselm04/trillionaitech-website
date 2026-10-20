import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto=webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const gate=await import('../workers/platform-gate.js');
const courseGate=await import('../workers/course-gate.js');
const products=await import('../workers/course-products.js');

function makeEnv(secret='access-secret',webhookSecret='whsec-test'){
  const store=new Map();
  return {
    store,
    ACCESS_SIGNING_SECRET:secret,
    STRIPE_WEBHOOK_SECRET:webhookSecret,
    COURSE_KV:{
      async get(key,options){
        const value=store.has(key)?store.get(key):null;
        if(value==null)return null;
        if(options?.type==='json')return typeof value==='string'?JSON.parse(value):value;
        if(options?.type==='arrayBuffer')return value instanceof ArrayBuffer?value:new TextEncoder().encode(String(value)).buffer;
        return typeof value==='string'?value:JSON.stringify(value);
      },
      async put(key,value){store.set(key,value);},
    },
    ORIGIN:{async fetch(){return new Response('origin');}},
  };
}

async function stripeSignature(payload,secret,timestamp=Math.floor(Date.now()/1000)){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${payload}`)));
  const signature=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  return `t=${timestamp},v1=${signature}`;
}

async function postPaidEvent(env,{sessionId='cs_test_ENTITLE1',paymentLink}){
  const payload=JSON.stringify({
    type:'checkout.session.completed',created:Math.floor(Date.now()/1000),
    data:{object:{id:sessionId,payment_status:'paid',payment_link:paymentLink}},
  });
  const signature=await stripeSignature(payload,env.STRIPE_WEBHOOK_SECRET);
  return gate.default.fetch(new Request('https://example.com/api/stripe-webhook',{method:'POST',headers:{'stripe-signature':signature},body:payload}),env);
}

test('paid-course registry maps every product page and bundle grants all included courses',()=>{
  const expected=['bundle','offer-pricing','digital-launch','content-planner','automation-audit','growth-90day','prompt-systems'];
  for(const id of expected){
    const product=products.COURSE_PRODUCTS[id];
    assert.ok(product);
    assert.equal(products.productForPaidPath(product.page),id);
    for(const asset of product.assets)assert.equal(products.productForPaidPath(asset),id);
  }
  const bundle=products.COURSE_PRODUCTS.bundle.grants;
  for(const id of ['starter',...expected])assert.ok(bundle.includes(id),id);
});

test('bundle webhook records universal grants and legacy Starter entitlement',async()=>{
  const env=makeEnv();
  const paymentLink=products.COURSE_PRODUCTS.bundle.paymentLinks[0];
  const response=await postPaidEvent(env,{paymentLink});
  assert.equal(response.status,200);
  const record=JSON.parse(env.store.get('entitlement:v2:cs_test_ENTITLE1'));
  assert.ok(record.products.includes('bundle'));
  assert.ok(record.products.includes('starter'));
  assert.ok(record.products.includes('prompt-systems'));
  assert.ok(env.store.has('entitlement:starter:cs_test_ENTITLE1'));
});

test('bundle landing mints signed cookies for all granted products and strips session id',async()=>{
  const env=makeEnv();
  const paymentLink=products.COURSE_PRODUCTS.bundle.paymentLinks[0];
  await postPaidEvent(env,{paymentLink});
  env.store.set(products.COURSE_PRODUCTS.bundle.page,'bundle html');
  const page=products.COURSE_PRODUCTS.bundle.page;
  const response=await gate.default.fetch(new Request(`https://example.com${page}?session_id=cs_test_ENTITLE1`),env);
  assert.equal(response.status,303);
  assert.equal(response.headers.get('location'),`https://example.com${page}`);
  const cookies=response.headers.get('set-cookie')||'';
  assert.match(cookies,/tat_course_bundle=/);
  assert.match(cookies,/tat_course_offer_pricing=/);
  assert.match(cookies,/tat_course_prompt_systems=/);
  assert.match(cookies,/tat_starter_access=/);
});

test('individual purchase grants only its own protected page and scripts',async()=>{
  const env=makeEnv();
  const product=products.COURSE_PRODUCTS['offer-pricing'];
  await postPaidEvent(env,{paymentLink:product.paymentLinks[0],sessionId:'cs_test_OFFER1'});
  env.store.set(product.page,'offer html');
  env.store.set('/courses/offer-pricing-course.js','offer source');
  const landing=await gate.default.fetch(new Request(`https://example.com${product.page}?session_id=cs_test_OFFER1`),env);
  assert.equal(landing.status,303);
  const setCookie=landing.headers.get('set-cookie')||'';
  const match=/tat_course_offer_pricing=([^;,]+)/.exec(setCookie);
  assert.ok(match);
  const allowed=await gate.default.fetch(new Request('https://example.com/courses/offer-pricing-course.js',{headers:{cookie:`tat_course_offer_pricing=${match[1]}`}}),env);
  assert.equal(allowed.status,200);
  assert.equal(await allowed.text(),'offer source');
  const denied=await gate.default.fetch(new Request('https://example.com/downloads/r/63ad9e7c4f12-digital-launch.html',{headers:{cookie:`tat_course_offer_pricing=${match[1]}`}}),env);
  assert.equal(denied.status,401);
});

test('manually signed wrong-product token cannot cross course boundaries',async()=>{
  const env=makeEnv();
  const token=await courseGate.createAccessToken({product:'offer-pricing',sessionId:'cs_test_WRONG',now:Math.floor(Date.now()/1000)},env.ACCESS_SIGNING_SECRET);
  env.store.set(products.COURSE_PRODUCTS['digital-launch'].page,'launch html');
  const response=await gate.default.fetch(new Request(`https://example.com${products.COURSE_PRODUCTS['digital-launch'].page}`,{headers:{cookie:`tat_course_digital_launch=${token}`}}),env);
  assert.equal(response.status,401);
});
