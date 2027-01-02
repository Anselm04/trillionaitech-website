import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createTestPlanCheckout, localCheckout } from './plan-checkout.ts';

const secret = 'sk_'+'test_'+'x'.repeat(24);
const id = 'price_fixture123';
const account = randomUUID();
const valid = {slug:'appforge',tier:'Starter',requestId:randomUUID()};
const config = {TRILLION_CHECKOUT_MODE:'test',STRIPE_TEST_SECRET_KEY:secret,
  STRIPE_TEST_PRICE_APPFORGE_STARTER:id,STRIPE_TEST_PRICE_MARKETING_STARTER:'price_fixture456'};
const sessionId = 'cs_test_fixture123';
const url = 'https://checkout.stripe.com/c/pay/'+sessionId+'#fixture';

function fake(cost=7900, changePrice={}, changeSession={}) {
  const calls: {path:string,init:RequestInit}[]=[];
  const send:typeof fetch=async (input,init={})=>{
    const path=String(input);
    calls.push({path,init});
    if (path.includes('/prices/')) return Response.json({object:'price',id,active:true,livemode:false,
      type:'recurring',currency:'usd',unit_amount:cost,billing_scheme:'per_unit',
      recurring:{interval:'month',interval_count:1,usage_type:'licensed'},...changePrice});
    const form = new URLSearchParams(String(init.body));
    return Response.json({object:'checkout.session',id:sessionId,url,livemode:false,
      expires_at:Math.floor(Date.now()/1000)+1800,status:'open',mode:'subscription',currency:'usd',
      client_reference_id:form.get('client_reference_id'),amount_subtotal:cost,amount_total:cost,...changeSession});
  };
  return {send,calls};
}

test('disabled, live keys, missing or duplicate price configuration cannot call Stripe', async()=>{
  const {send,calls}=fake();
  for(const env of [{},{...config,TRILLION_CHECKOUT_MODE:'live'},
    {...config,STRIPE_TEST_SECRET_KEY:secret.replace('test','live')},
    {...config,STRIPE_TEST_PRICE_APPFORGE_STARTER:undefined},
    {...config,STRIPE_TEST_PRICE_APPFORGE_STARTER:'price_bad/id'},
    {...config,STRIPE_TEST_PRICE_MARKETING_STARTER:id}]) {
    assert.equal((await createTestPlanCheckout(env,send)(valid,account)).status,503);
  }
  assert.equal(calls.length,0);
});

test('untrusted fields, free, contract, estimates and invalid identities are refused locally',async()=>{
  const {send,calls}=fake();
  const checkout=createTestPlanCheckout(config,send);
  assert.equal((await checkout(valid,'')).status,401);
  for(const input of [null,{},[],{...valid,price:id},{...valid,amount:1},{...valid,quantity:2},
    {...valid,accountId:account},{...valid,success_url:'https://example.invalid/'},
    {...valid,requestId:'x'.repeat(1024)},{...valid,slug:'__proto__'},
    {...valid,tier:'Free'},{...valid,tier:'Enterprise'},{...valid,tier:'starter'},
    ...['manager','education','testlab','audit','observability','trillionengine','trillionos-security']
      .map(slug=>({...valid,slug}))]) {
    assert.equal((await checkout(input,account)).status,400);
  }
  assert.equal(calls.length,0);
});

test('all seven allowed monthly subscriptions use their exact USD prices and fixed return URLs',async()=>{
  for(const [slug,tier,cost] of [['appforge','Starter',7900],['appforge','Builder',24900],
    ['appforge','Studio',69900],['marketing','Starter',14900],['marketing','Growth',49900],
    ['marketing','Agency',149900],['marketing','Enterprise',249900]] as const) {
    const {send,calls}=fake(cost);
    const env={TRILLION_CHECKOUT_MODE:'test',STRIPE_TEST_SECRET_KEY:secret,
      ['STRIPE_TEST_PRICE_'+slug.toUpperCase()+'_'+tier.toUpperCase()]:id};
    const result=await createTestPlanCheckout(env,send)({...valid,slug,tier},account);
    assert.deepEqual(result,{status:200,body:{url,testMode:true}});
    assert.deepEqual(calls.map(c=>c.path),['https://api.stripe.com/v1/prices/'+id,
      'https://api.stripe.com/v1/checkout/sessions']);
    for(const {init} of calls) {
      assert.equal(init.redirect,'error');
      assert.ok(init.signal);
      assert.ok(new Headers(init.headers).get('authorization')==='Bearer '+secret);
    }
    const post=calls[1].init;
    assert.equal(post.method,'POST');
    const fields=new URLSearchParams(String(post.body));
    assert.equal(fields.get('mode'),'subscription');
    assert.equal(fields.get('line_items[0][price]'),id);
    assert.equal(fields.get('line_items[0][quantity]'),'1');
    assert.equal(fields.get('success_url'),'http://127.0.0.1:8787/?checkout=test-return#/products/'+slug);
    assert.equal(fields.get('cancel_url'),'http://127.0.0.1:8787/?checkout=test-cancel#/products/'+slug);
    assert.ok(!String(post.body).includes(account));
  }
});

test('tampering or drift in supplier price prevents session creation',async()=>{
  for(const change of [{unit_amount:1},{currency:'nzd'},{active:false},{id:'price_other'},
      {livemode:true},{billing_scheme:'tiered'},{recurring:{interval:'year'}},{transform_quantity:{}}]) {
    const {send,calls}=fake(7900,change);
    assert.equal((await createTestPlanCheckout(config,send)(valid,account)).status,503);
    assert.equal(calls.length,1);
  }
});

test('unexpected responses and network failures disclose neither credentials nor unsafe redirects',async()=>{
  for(const change of [{livemode:true},{amount_total:1},{status:'expired'},{expires_at:0},
      {client_reference_id:'other'},{url:url.replace('stripe.com','stripe.com.invalid')},
      {url:url.replace('https:','http:')},{url:url.replace('fixture123','other456')}]) {
    const {send}=fake(7900,{},change);
    assert.deepEqual(await createTestPlanCheckout(config,send)(valid,account),
      {status:502,body:{error:'checkout_unavailable'}});
  }
  const fail:typeof fetch=async()=>{throw new Error(secret)};
  assert.deepEqual(await createTestPlanCheckout(config,fail)(valid,account),
    {status:502,body:{error:'checkout_unavailable'}});
});

test('bounded idempotency collapses concurrent replays and separates accounts',async()=>{
  const {send,calls}=fake();
  const checkout=createTestPlanCheckout(config,send);
  const responses=await Promise.all(Array.from({length:10},()=>checkout(valid,account)));
  assert.ok(responses.every(r=>r.status===200));
  assert.equal((await checkout({...valid,slug:'marketing'},account)).status,409);
  assert.equal((await checkout(valid,account)).status,200);
  assert.equal(calls.length,2);
  await createTestPlanCheckout(config,send)(valid,account);
  await checkout(valid,randomUUID());
  const keys=calls.filter(c=>c.init.method==='POST').map(c=>new Headers(c.init.headers).get('idempotency-key'));
  assert.equal(keys.length,3);
  assert.match(keys[0]!,/^trillion-test-[0-9a-f]{64}$/);
  assert.equal(keys[0],keys[1]);
  assert.notEqual(keys[1],keys[2]);
});

import { website } from './api.ts';
import { once } from 'node:events';

test('test HTTP adapter binds a trusted account, blocks cross-site requests, handles duplicates and limits retries', async t => {
  const {send,calls}=fake();
  const origin='https://trillionaitech.com';
  const settings={
    authenticate:async (req:import('node:http').IncomingMessage) =>
      req.headers.cookie==='authenticated=fixture' ? account : null,
    start:createTestPlanCheckout(config,send),
  };
  const server=website(undefined,origin,undefined,undefined,undefined,undefined,settings);
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close()});
  const address=server.address();
  assert(address && typeof address !== 'string');
  const target='http://127.0.0.1:'+address.port+'/api/v1/checkout/sessions';
  const headers={origin,'content-type':'application/json',cookie:'authenticated=fixture'};
  const submit=(body=JSON.stringify(valid),more={})=>fetch(target,{method:'POST',body,headers:{...headers,...more}});
  assert.equal((await fetch(target)).status,405);
  assert.equal((await submit(undefined,{origin:'https://example.invalid'})).status,403);
  assert.equal((await submit(undefined,{cookie:''})).status,401);
  assert.equal((await submit(undefined,{'content-type':'text/plain'})).status,415);
  assert.equal((await submit('{"slug":"marketing",'+JSON.stringify(valid).slice(1))).status,400);
  assert.equal((await submit(JSON.stringify({...valid,accountId:account}))).status,400);
  assert.equal((await submit('x'.repeat(13000))).status,413);
  assert.equal(calls.length,0);
  for (let i=0;i<5;i++) {
    const result=await submit();
    assert.equal(result.status,200);
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.deepEqual(await result.json(),{url,testMode:true});
  }
  assert.equal((await submit()).status,429);
  assert.equal(calls.length,2);
});

test('the public preview composition cannot initiate a transaction', async t=>{
  const server=website();
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close()});
  const address=server.address();
  assert(address && typeof address!=='string');
  const res=await fetch('http://127.0.0.1:'+address.port+'/api/v1/checkout/sessions',
    {method:'POST',body:JSON.stringify(valid)});
  assert.equal(res.status,503);
  assert.equal((await res.json()).error,'checkout_closed');
});

test('only the authenticated loopback operator can initiate a sandbox session',async()=>{
  const {send,calls}=fake();
  const password=randomUUID();
  const env={...config,FLAGSHIP_ORIGIN:'http://127.0.0.1:8787',TRILLION_LOCAL_REHEARSAL_PASSWORD:password};
  const headers={host:'127.0.0.1:8787',authorization:'Basic '+Buffer.from('operator:'+password).toString('base64')};
  const req=(h:object={},ip='127.0.0.1')=>({socket:{remoteAddress:ip},headers:{...headers,...h}} as import('node:http').IncomingMessage);
  assert.throws(()=>localCheckout({...env,FLAGSHIP_ORIGIN:'https://trillionaitech.com'},send));
  assert.throws(()=>localCheckout({...env,TRILLION_LOCAL_REHEARSAL_PASSWORD:''},send));
  const local=localCheckout(env,send);
  assert(!local.operator(req({authorization:''})));
  assert(!local.operator(req({host:'other.invalid'})));
  assert(!local.operator(req({'x-forwarded-for':'other'})));
  assert(!local.operator(req({},'192.0.2.20')));
  const acct=await local.authenticate(req());
  assert(acct);
  assert.equal((await local.start(valid,acct)).status,200);
  assert.equal(calls.length,2);
});
