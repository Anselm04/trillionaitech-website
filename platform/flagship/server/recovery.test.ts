import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {copyFileSync,mkdtempSync,mkdirSync,readFileSync,readdirSync,renameSync,rmSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {test, type TestContext} from 'node:test';
import {website} from './api.ts';
import {ConsultationCalendar} from './calendar.ts';
import {deliverTestConfirmation,prepareTestInbox,recoverConfirmations} from './confirmation.ts';

const slot={id:'last',start:'2099-03-02T01:00:00.000Z',end:'2099-03-02T01:30:00.000Z'};
const visitor=()=>({slotId:slot.id,requestId:randomUUID(),name:'Example',email:'qa@example.invalid',consent:true as const});
function setup(t:TestContext){
  const root=mkdtempSync(join(tmpdir(),'booking-recovery-'));
  const path=join(root,'calendar.sqlite'), inbox=join(root,'inbox');
  const calendar=new ConsultationCalendar(path);
  calendar.addSlot(slot);
  const db=new DatabaseSync(path);
  t.after(()=>{db.close();calendar.close();rmSync(root,{recursive:true,force:true});});
  return {path,calendar,inbox,db};
}

test('a booking and pending confirmation commit together or neither survives',t=>{
  const {calendar,db,inbox}=setup(t);
  db.exec("CREATE TRIGGER refuse BEFORE INSERT ON consultation_mail BEGIN SELECT RAISE(ABORT, 'storage'); END;");
  const request=visitor();
  assert.throws(()=>calendar.book(request,inbox),/storage/);
  assert.deepEqual(calendar.slots(),[slot]);
  db.exec('DROP TRIGGER refuse');
  const booked=calendar.book(request);
  assert.deepEqual(calendar.book(request,inbox),booked);
  assert.equal(db.prepare('SELECT count(*) n FROM consultation_mail').get()?.n,0,
    'disabled bookings must not be silently enrolled on replay');
});

test('restart recovers the final slot and inbox without waiting for the visitor to retry',async t=>{
  const {calendar,db,path,inbox}=setup(t);
  const api=website(undefined,undefined,undefined,calendar,inbox);
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(()=>{api.close();api.closeAllConnections();});
  const addr=api.address();
  assert.ok(addr && typeof addr!=='string');
  const origin='http://127.0.0.1:'+addr.port;
  const post=(body:object)=>fetch(origin+'/api/v1/consultation/book',{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  const requests=[visitor(),{...visitor(),email:'other@example.invalid'}];
  const results=await Promise.all(requests.map(post));
  const winner=results.findIndex(r=>r.status===503);
  assert.notEqual(winner,-1);
  assert.deepEqual(await results[winner]!.json(),{error:'unconfirmed'});
  assert.equal(results[1-winner]!.status,409);
  assert.deepEqual(await results[1-winner]!.json(),{error:'unavailable'});
  const stored=db.prepare('SELECT receipt,email,consent_at FROM consultations WHERE request_id=?')
    .get(requests[winner]!.requestId)!;
  assert.ok(stored.consent_at);
  assert.equal(stored.email,requests[winner]!.email);

  const reader=new ConsultationCalendar(path);
  t.after(()=>reader.close());
  mkdirSync(inbox,{mode:0o700});
  const other=inbox+'-wrong';
  mkdirSync(other,{mode:0o700});
  assert.deepEqual(recoverConfirmations(reader,other),{saved:0,failed:0});
  assert.deepEqual(readdirSync(other),[]);
  assert.deepEqual(recoverConfirmations(reader,inbox),{saved:1,failed:0});
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:0});
  const replay=await (await post(requests[winner]!)).json();
  assert.equal(replay.receipt,stored.receipt);
  assert.equal(replay.confirmation,'local');
  assert.equal((await post({...requests[winner],name:'Another'})).status,409);
  const dir=join(inbox,'new');
  const messages=readdirSync(dir).map(file=>readFileSync(join(dir,file),'utf8'));
  assert.equal(messages.length,2);
  for(const address of [stored.email,'team@example.invalid']){
    const matches=messages.filter(m=>m.includes('To: '+address+'\r\n'));
    assert.equal(matches.length,1);
    assert.ok(matches[0]!.includes('Receipt: '+stored.receipt+'\r\n'));
  }
  const body=messages.find(m=>m.includes('text/calendar'))!.split('Content-Transfer-Encoding: base64\r\n\r\n')[1]!;
  assert.equal(Buffer.from(body.split('\r\n--')[0]!,'base64').toString(),replay.ics);
});

test('a partial mail write cannot be mistaken for a completed notification',t=>{
  const {calendar,inbox,db}=setup(t);
  const booking=calendar.book(visitor(),inbox);
  mkdirSync(inbox,{mode:0o700});
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:1,failed:0});
  const dir=join(inbox,'new');
  const file=join(dir,readdirSync(dir)[0]!);
  const original=readFileSync(file);
  const journal=new DatabaseSync(join(inbox,'.test-delivery.sqlite'));
  try{journal.exec('DELETE FROM delivered');}finally{journal.close();}
  db.exec('UPDATE consultation_mail SET saved=0');
  writeFileSync(file,'partial');
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:1});
  assert.equal(readFileSync(file,'utf8'),'partial');
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:0},'back off after failure');
  writeFileSync(file,original);
  db.exec('UPDATE consultation_mail SET due=0');
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:1,failed:0});
  assert.equal(readdirSync(dir).length,2);
  assert.equal(db.prepare('SELECT saved FROM consultation_mail WHERE receipt=?').get(booking.receipt)?.saved,1);
});

test('duplicate messages in new and cur or multiple cur flags block recovery',t=>{
  const {calendar,inbox,db}=setup(t);
  calendar.book(visitor(),inbox);
  mkdirSync(inbox,{mode:0o700});
  assert.equal(recoverConfirmations(calendar,inbox).saved,1);
  const journal=new DatabaseSync(join(inbox,'.test-delivery.sqlite'));
  try{journal.exec('DELETE FROM delivered');}finally{journal.close();}
  db.exec('UPDATE consultation_mail SET saved=0');
  const key=readdirSync(join(inbox,'new'))[0]!;
  const file=join(inbox,'new',key), copy=join(inbox,'cur',key+':2,S');
  copyFileSync(file,copy);
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:1});
  renameSync(file,join(inbox,'cur',key+':2,F'));
  db.exec('UPDATE consultation_mail SET due=0');
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:1});
  unlinkSync(copy);
  db.exec('UPDATE consultation_mail SET due=0');
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:1,failed:0});
});

test('a partial publication binds the original recipient, slot and timestamp before retry',t=>{
  const {inbox}=setup(t);
  mkdirSync(inbox,{mode:0o700});
  prepareTestInbox(inbox);
  const booking={...slot,receipt:randomUUID()}, email='first@example.invalid';
  const stamp='2026-12-20T10:15:00.000Z', dir=join(inbox,'new');
  const key=createHash('sha256').update(JSON.stringify([booking.receipt,'team@example.invalid'])).digest('hex').slice(0,40);
  const team=join(dir,key);
  writeFileSync(team,'partial',{mode:0o600});
  assert.throws(()=>deliverTestConfirmation(inbox,booking,email,stamp),/unconfirmed/);
  unlinkSync(team);
  assert.throws(()=>deliverTestConfirmation(inbox,booking,'second@example.invalid',stamp),/conflict/);
  assert.throws(()=>deliverTestConfirmation(inbox,{...booking,id:'changed'},email,stamp),/conflict/);
  assert.throws(()=>deliverTestConfirmation(inbox,booking,email,'2026-12-21T10:15:00.000Z'),/conflict/);
  assert.equal(readdirSync(dir).length,1);
  deliverTestConfirmation(inbox,booking,email);
  assert.equal(readdirSync(dir).length,2);
  for(const file of readdirSync(dir)){
    assert.match(readFileSync(join(dir,file),'utf8'),/Date: Sun, 20 Dec 2026 10:15:00 \+0000/);
  }
});

test('recovering a failed team alert never reissues a consumed customer message',t=>{
  const {calendar,path,db,inbox}=setup(t);
  mkdirSync(inbox,{mode:0o700});
  prepareTestInbox(inbox);
  const request=visitor(), booking=calendar.book(request,inbox);
  const key=(to:string)=>createHash('sha256').update(JSON.stringify([booking.receipt,to])).digest('hex').slice(0,40);
  const dir=join(inbox,'new'), team=join(dir,key('team@example.invalid'));
  writeFileSync(team,'partial',{mode:0o600});
  assert.deepEqual(recoverConfirmations(calendar,inbox),{saved:0,failed:1});
  const customer=join(dir,key(request.email));
  assert.match(readFileSync(customer,'utf8'),/To: qa@example\.invalid\r\n/);
  unlinkSync(customer); // A Maildir reader consumed it during the team outage.
  unlinkSync(team);
  db.exec('UPDATE consultation_mail SET due=0');
  const reader=new ConsultationCalendar(path);
  try {
    assert.deepEqual(recoverConfirmations(reader,inbox),{saved:1,failed:0});
    assert.deepEqual(recoverConfirmations(reader,inbox),{saved:0,failed:0});
    assert.deepEqual(readdirSync(dir),[key('team@example.invalid')]);
    assert.match(readFileSync(team,'utf8'),/To: team@example\.invalid\r\n/);
    assert.equal(reader.confirmation(booking.receipt,inbox)?.saved,1);
  } finally {reader.close();}
});

test('a journal conflict after reservation preserves the same retryable booking',async t=>{
  const {calendar,inbox}=setup(t);
  mkdirSync(inbox,{mode:0o700});
  const request=visitor(), booking=calendar.book(request,inbox);
  const stamp=calendar.confirmation(booking.receipt,inbox)!.consent_at;
  deliverTestConfirmation(inbox,booking,request.email,stamp);
  const journal=new DatabaseSync(join(inbox,'.test-delivery.sqlite'));
  t.after(()=>journal.close());
  journal.exec("UPDATE prepared SET stamp='2025-01-01T00:00:00.000Z'");
  const api=website(undefined,undefined,undefined,calendar,inbox);
  api.listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(()=>{api.close();api.closeAllConnections();});
  const addr=api.address();
  assert.ok(addr && typeof addr!=='string');
  const origin='http://127.0.0.1:'+addr.port;
  const post=()=>fetch(origin+'/api/v1/consultation/book',{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(request)});
  const blocked=await post();
  assert.equal(blocked.status,503);
  assert.deepEqual(await blocked.json(),{error:'unconfirmed'});
  assert.deepEqual(calendar.slots(),[]);
  journal.prepare('UPDATE prepared SET stamp=?').run(stamp);
  const replay=await post();
  assert.equal(replay.status,200);
  assert.equal((await replay.json()).receipt,booking.receipt);
  assert.equal(readdirSync(join(inbox,'new')).length,2);
});
