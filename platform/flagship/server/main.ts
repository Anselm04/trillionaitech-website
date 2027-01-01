import {fileURLToPath} from 'node:url';
import { website } from './api.ts';
import { ConsultationCalendar } from './calendar.ts';
import { resolve, sep } from 'node:path';
import { realpathSync } from 'node:fs';
const enabled=process.env.FLAGSHIP_LOCAL_INTAKE==='yes';
const origin=process.env.FLAGSHIP_ORIGIN;
let pool;
if(enabled){
  if(!origin || !/^http:\/\/(localhost|127\.0\.0\.1):[0-9]{1,5}$/.test(origin))throw Error('Local origin required');
  const { Pool }=await import('pg');
  pool=new Pool({host:'127.0.0.1',port:5432,database:'flagship_test',user:'flagship_intake',
    password:process.env.FLAGSHIP_TEST_PASSWORD,max:8,connectionTimeoutMillis:1500,statement_timeout:3000});
  pool.on('error',()=>console.error('Idle database connection failed'));
}
const db=pool;
const web=fileURLToPath(new URL('../app/build/web',import.meta.url));
let calendar:ConsultationCalendar|undefined;
if(process.env.FLAGSHIP_TEST_CALENDAR){
  // The operator provisions a private test file explicitly. Never put a
  // database under the static web root, even through a symlinked directory.
  const path=realpathSync(resolve(process.env.FLAGSHIP_TEST_CALENDAR));
  if(path.startsWith(realpathSync(web)+sep))throw Error('Calendar must be outside the web directory');
  calendar=new ConsultationCalendar(path);
}
let mailRoot:string|undefined;
if(process.env.FLAGSHIP_TEST_MAILDIR){
  mailRoot=realpathSync(resolve(process.env.FLAGSHIP_TEST_MAILDIR));
  if(!calendar || mailRoot===realpathSync(web) || mailRoot.startsWith(realpathSync(web)+sep))
    throw Error('Test inbox requires a calendar and a private directory outside the web root');
}
const server=website(db?async lead=>{
  const result=await db.query('SELECT flagship.accept_lead($1,$2,$3,$4,$5,$6) AS receipt',
    [lead.requestId,lead.product,lead.email,lead.brief,lead.reply,lead.marketing]);
  return result.rows[0].receipt;
}:undefined,origin,web,calendar,mailRoot);
server.listen(8787,'127.0.0.1');
process.once('SIGTERM',()=>server.close(()=>{ calendar?.close(); void db?.end(); }));
