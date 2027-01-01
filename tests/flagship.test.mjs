import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { website } from '../platform/flagship/server/api.ts';
const origin='http://127.0.0.1:8787';
const requestId=randomUUID(), receipt=randomUUID();
const valid={product:'appforge',requestId,email:'buyer@example.invalid',brief:'Build a booking system',reply:true,marketing:false};
async function start(t,store){
  const s=website(store,origin);
  s.listen(0,'127.0.0.1');await once(s,'listening');
  t.after(()=>s.close());
  const url='http://127.0.0.1:'+s.address().port+'/api/v1/';
  return {get:(headers)=>fetch(url+'catalogue',{headers}),post:(data={},more={})=>fetch(url+'enquiries',{
    method:'POST',headers:{origin,'content-type':'application/json',...more},body:JSON.stringify({...valid,...data})})};
}
test('Studio route order, no sales or collection by default, cache revalidation',async t=>{
  const {get,post}=await start(t);
  const r=await get(), c=await r.json();
  assert.equal(c.version,1);
  assert.equal(c.checkout,false);assert.equal(c.acceptingEnquiries,false);
  assert.deepEqual(c.products.map(p=>p.slug),'appforge marketing manager testlab trillionengine audit observability education trillionos-security'.split(' '));
  assert.deepEqual(c.products.filter(x=>x.stage==='planned').map(x=>x.slug),['trillionengine','education']);
  assert.equal((await get({'if-none-match':r.headers.get('etag')})).status,304);
  assert.equal((await post()).status,503);
});
test('consent, schema, origin, size and product enforced before storage',async t=>{
  let calls=0;const {post}=await start(t,async()=>{calls++;return receipt});
  assert.equal((await post({},{origin:'https://unrelated.invalid'})).status,403);
  assert.equal((await post({},{'content-type':'text/plain'})).status,415);
  for(const data of [{reply:false},{product:'unknown'},{marketing:'true'},{price:0}])
    assert.equal((await post(data)).status,422);
  assert.equal((await post({brief:'a'.repeat(13000)})).status,413);
  assert.equal(calls,0);
});
test('same request ID reaches store and retry conflict is distinct from failure',async t=>{
  const seen=[];
  const {post}=await start(t,async lead=>{seen.push(lead);if(seen.length===3)return null;
    if(seen.length===4)throw Error('private failure');return receipt;});
  for(let i=0;i<2;i++){
    const r=await post();assert.equal(r.status,202);
    assert.deepEqual(await r.json(),{receipt,status:'recorded'});
  }
  assert.deepEqual(seen,[valid,valid]);
  assert.equal((await post({brief:'Change this brief'})).status,409);
  const r=await post();assert.equal(r.status,503);
  assert.deepEqual(await r.json(),{error:'unconfirmed'});
});
test('burst cannot exceed five requests by spoofing proxy headers',async t=>{
  let calls=0;const {post}=await start(t,async()=>{calls++;return receipt;});
  const results=await Promise.all(Array.from({length:30},(_,i)=>post({requestId:randomUUID()},{'x-forwarded-for':'10.1.1.'+i})));
  assert.equal(calls,5);assert.equal(results.filter(x=>x.status===429).length,25);
});
test('Flutter same-origin host serves only the build directory',async t=>{
  const {mkdtemp,writeFile,symlink,rm}=await import('node:fs/promises');
  const {tmpdir}=await import('node:os');
  const {join}=await import('node:path');
  const root=await mkdtemp(join(tmpdir(),'flagship-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(join(root,'index.html'),'test fixture');
  await symlink(new URL('../platform/flagship/catalogue.json',import.meta.url),join(root,'outside.json'));
  const s=website(undefined,undefined,root);s.listen(0,'127.0.0.1');await once(s,'listening');
  t.after(()=>s.close());
  const base='http://127.0.0.1:'+s.address().port;
  assert.equal(await (await fetch(base+'/')).text(),'test fixture');
  for(const path of ['/outside.json','/api/v1/nope','/server/main.ts','/%2e%2e%2Fcatalogue.json','/.env','/%zz']){
    assert.equal((await fetch(base+path)).status,404);
  }
});
