import { ConsultationCalendar } from './calendar.ts';
import { website } from './api.ts';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync,rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('all products and consultant actions, competing for one slot across mail failure and restart',async()=>{
  const dir=mkdtempSync(tmpdir()+'/flagship-check-'), inbox=dir+'/maildir', file=dir+'/calendar.db';
  const slot={id:'monday',start:'2099-01-05T00:00:00.000Z',end:'2099-01-05T00:30:00.000Z'};
  let cal!:ConsultationCalendar,server!:ReturnType<typeof website>,origin:string;
  async function start(){
    cal=new ConsultationCalendar(file);
    server=website(undefined,undefined,undefined,cal,inbox);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address=server.address();
    assert.ok(address && typeof address!=='string');
    origin='http://127.0.0.1:'+address.port;
  }
  async function stop(){
    server.closeAllConnections();
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    cal.close();
  }
  async function post(path:string,payload:unknown){
    const r=await fetch(origin+'/api/v1/consultation/'+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(payload)});
    return [r.status,await r.json()] as const;
  }
  try{
    await start();
    cal.addSlot(slot);
    const catalogue=await (await fetch(origin+'/api/v1/catalogue')).json();
    assert.equal(catalogue.products.length,9);
    assert.equal(catalogue.checkout,false);
    assert.equal(catalogue.acceptingEnquiries,false);
    for(const p of catalogue.products){
      for(const locale of ['es','en']){
        const [status,{context,reply,action}]=await post('chat',{message:p.name,locale});
        assert.equal(status,200);
        assert.equal(context,p.slug);
        assert.equal(action,'none');
        assert.match(reply,locale==='en'?/not for sale/:/No está a la venta/);
      }
    }

    for (const [message,locale,action,ctx] of [
      ['I want an app for patients to book appointments online','en','none','mobile-apps'],
      ['Necesito un formulario de contacto en mi web','es','none','website-development'],
      ['I want a website with email reminders','en','none','website-development'],
      ['Please book a consultation with me about the booking app','en','book','book'],
      ['Ya tengo una cita y necesito cambiarla','es','human','human'],
      ['No gracias','es','none','declined'],
      ['Quiero reservar una cita','es','book','book']
    ]){
      const [status,res]=await post('chat',{locale,message});
      assert.equal(status,200);
      assert.equal(res.action,action,message);
      assert.equal(res.context,ctx,message);
    }
    assert.equal(cal.slots().length,1);
    const visitors=['alpha','beta'].map(name=>({requestId:randomUUID(),slotId:slot.id,name,email:name+'@example.invalid',consent:true}));
    const book=(b:unknown)=>post('book',b);
    assert.equal((await book({...visitors[0],consent:false}))[0],422);
    assert.equal((await book({...visitors[0],marketing:true}))[0],422);
    // No inbox exists. A matching retry must recover the reservation without
    // claiming or disclosing it to the other visitor.
    const replies=await Promise.all([...visitors,...visitors].map(book));
    assert.deepEqual(replies.map(x=>x[0]).sort(),[409,409,503,503]);
    const win=replies.findIndex(x=>x[0]===503);
    assert.ok(win===0 || win===1);
    assert.equal(replies[win+2][0],503);
    for(const [,body] of replies) assert.ok(!('receipt' in body));
    await stop();
    const db=new DatabaseSync(file,{readOnly:true});
    const rows=db.prepare('SELECT receipt,request_id FROM consultations WHERE request_id IS NOT NULL').all();
    assert.equal(rows.length,1);
    assert.equal(rows[0].request_id,visitors[win].requestId);
    assert.equal(db.prepare('SELECT count(*) AS n FROM consultation_mail WHERE saved=0').get()?.n,1);
    db.close();
    mkdirSync(inbox,{mode:0o700});
    await start();
    const retries=await Promise.all([book(visitors[win]),book(visitors[1-win]),book(visitors[win]),book({...visitors[win],email:'other@example.invalid'})]);
    assert.deepEqual(retries.map(x=>x[0]),[200,409,200,409]);
    for (const i of [0,2]) {
      assert.equal(retries[i][1].receipt,rows[0].receipt);
      assert.ok(retries[i][1].ics.includes(rows[0].receipt));
    }
    for (const i of [1,3]) assert.ok(!JSON.stringify(retries[i]).includes(rows[0].receipt));
    assert.equal(cal.slots().length,0);
    const messages=readdirSync(inbox+'/new').map(f=>readFileSync(inbox+'/new/'+f,'utf8'));
    assert.equal(messages.length,2);
    for(const m of messages) assert.ok(m.includes(rows[0].receipt));
    for(const dest of ['team@example.invalid',visitors[win].email])assert.equal(messages.filter(m=>m.includes('To: '+dest+'\r\n')).length,1);
    assert.ok(!messages.join('').includes(visitors[1-win].email));

  } finally {
    if(server?.listening) await stop();
    rmSync(dir,{recursive:true,force:true});
  }
});

