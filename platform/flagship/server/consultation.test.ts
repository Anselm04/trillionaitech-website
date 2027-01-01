import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {website} from './api.ts';
import {ConsultationCalendar} from './calendar.ts';

const slot={id:'visit',start:'2099-01-03T00:15:00.000Z',end:'2099-01-03T00:45:00.000Z'};
const request=()=>({slotId:slot.id,requestId:randomUUID(),name:'Test Visitor',email:'visitor@example.invalid',consent:true});
async function setup(t:import('node:test').TestContext, active=true) {
  const dir=mkdtempSync(join(tmpdir(),'appointment-'));
  const mailbox=join(dir,'mail');
  const cal=new ConsultationCalendar(join(dir,'calendar.sqlite'));
  cal.addSlot(slot);
  const api=website(undefined,undefined,undefined,active?cal:undefined,active?mailbox:undefined);
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  const address=api.address();
  assert.ok(address && typeof address!=='string');
  const origin='http://127.0.0.1:'+address.port;
  const url=origin+'/api/v1/consultation/';
  t.after(()=>{api.close();api.closeAllConnections();cal.close();rmSync(dir,{recursive:true,force:true});});
  const post=(path:string,body:unknown,headers={})=>fetch(url+path,{method:'POST',
    headers:{origin,'content-type':'application/json',...headers},
    body:typeof body==='string'?body:JSON.stringify(body)});
  const slots=()=>fetch(url+'slots');
  return {post,slots,cal,mailbox};
}
test('automatic answers work independently of a calendar and cannot create a booking',async t=>{
  const {post,slots,cal}=await setup(t,false);
  const ask=(message:string,context?:string)=>post('chat',{message,locale:'en',context});
  const first=await (await ask('I need a website for my business')).json();
  assert.equal(first.context,'website-development');
  assert.match(first.reply,/website/i);
  const next=await (await ask('What would it cost?',first.context)).json();
  assert.match(next.reply,/scope/i);
  assert.equal((await (await post('chat',{message:'Quisiera reservar una cita',locale:'es'})).json()).action,'book');
  assert.equal((await slots()).status,503);
  assert.equal((await post('book',request())).status,503);
  assert.equal(cal.slots().length,1);
});
test('only explicit unambiguous consent and a test recipient permit a booking',async t=>{
  const {post,slots,cal}=await setup(t);
  const body=request();
  const b=JSON.stringify(body);
  for(const item of [b.replace('"consent":true','"consent":false,"consent":true'),
    {...body,email:'visitor@example.org'}, {...body,email:'team@example.invalid'}, {...body,consent:1},
    {...body,consent:false},{...body,marketing:true},{...body,slotId:123}])
    assert.equal((await post('book',item)).status,422);
  assert.equal((await post('book',body,{origin:'https://foreign.invalid'})).status,403);
  assert.equal((await post('chat',{message:'book',locale:'en',consent:true})).status,422);
  assert.equal((await post('chat',{message:'a'.repeat(801),locale:'en'})).status,422);
  assert.equal((await post('chat','x'.repeat(14000))).status,413);
  assert.deepEqual(await (await slots()).json(),{slots:[slot],mode:'test'});
  assert.deepEqual(cal.slots(),[slot]);
});
test('restore a failed local delivery on retry, recover one booking and two isolated messages',async t=>{
  const {post,slots,mailbox}=await setup(t);
  const body=request();
  // Missing mail directory causes a genuine post-commit delivery failure.
  const first=await post('book',body);
  assert.equal(first.status,503);
  assert.deepEqual(await first.json(),{error:'unconfirmed'});
  assert.deepEqual((await (await slots()).json()).slots,[]);
  mkdirSync(mailbox,{mode:0o700});
  const retry=await post('book',body);
  assert.equal(retry.status,200);
  const result=await retry.json();
  assert.equal(result.confirmation,'local');
  assert.equal(result.mode,'test');
  assert.ok(result.ics.includes('UID:urn:uuid:'+result.receipt+'\r\n'));
  assert.equal((await (await post('book',body)).json()).receipt,result.receipt);
  assert.equal((await post('book',{...body,name:'Different'})).status,409);
  assert.equal((await post('book',request())).status,409);
  const inbox=join(mailbox,'new');
  const messages=readdirSync(inbox).map(file=>readFileSync(join(inbox,file),'utf8'));
  assert.equal(messages.length,2);
  for(const address of [body.email,'team@example.invalid']){
    const matches=messages.filter(m=>m.includes('To: '+address+'\r\n'));
    assert.equal(matches.length,1);
    assert.ok(matches[0].includes('Receipt: '+result.receipt+'\r\n'));
  }
});
