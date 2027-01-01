import {fileURLToPath} from 'node:url';
import { website } from './api.ts';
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
const server=website(db?async lead=>{
  const result=await db.query('SELECT flagship.accept_lead($1,$2,$3,$4,$5,$6) AS receipt',
    [lead.requestId,lead.product,lead.email,lead.brief,lead.reply,lead.marketing]);
  return result.rows[0].receipt;
}:undefined,origin,fileURLToPath(new URL('../app/build/web',import.meta.url)));
server.listen(8787,'127.0.0.1');
process.once('SIGTERM',()=>server.close(()=>void db?.end()));
