import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  chmodSync, copyFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { deliverTestConfirmation } from './confirmation.ts';

function temporary(t:TestContext) {
  const path=realpathSync(mkdtempSync(join(tmpdir(),'consultation-startup-')));
  t.after(()=>rmSync(path,{recursive:true,force:true}));
  return path;
}

// Run the actual startup code in a disposable package. Stub only listen, so
// no port is opened and invalid configuration cannot be hidden by a busy port.
function startup(t:TestContext) {
  const root=temporary(t);
  mkdirSync(join(root,'server'));
  mkdirSync(join(root,'app/build/web'),{recursive:true});
  for(const name of ['main','api','static','calendar','confirmation','consultant','planner']) {
    copyFileSync(new URL(name+'.ts',import.meta.url), join(root,'server',name+'.ts'));
  }
  for(const name of ['catalogue.json','enquiry-subjects.json']) {
    copyFileSync(new URL('../'+name,import.meta.url),join(root,name));
  }
  return (env:Record<string,string>)=>spawnSync(process.execPath,[
    '--input-type=module','--eval',`
      import {Server} from 'node:http';
      Server.prototype.listen=function(port,host){ console.log(host+':'+port); return this; };
      await import('./server/main.ts');
    `,
  ],{cwd:root,encoding:'utf8',env,timeout:10000});
}

test('origin must match the local listener even when database intake is off',t=>{
  const run=startup(t);
  for(const origin of ['https://unrelated.invalid','http://localhost:9000']) {
    const result=run({FLAGSHIP_ORIGIN:origin});
    assert.equal(result.status,1);
    assert.match(result.stderr,/Local origin required/);
    assert.equal(result.stdout,'');
  }
  const result=run({});
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout.trim(),'127.0.0.1:8787');
});

test('inbox configuration is checked before startup and without publishing mail',t=>{
  const run=startup(t), root=temporary(t);
  const calendar=join(root,'calendar.sqlite'), mail=join(root,'mail');
  writeFileSync(calendar,'',{mode:0o600});
  mkdirSync(mail,{mode:0o700});
  const env={FLAGSHIP_TEST_CALENDAR:calendar,FLAGSHIP_ORIGIN:'http://127.0.0.1:8787'};
  chmodSync(mail,0o755);
  for(const path of [calendar,mail]) {
    const result=run({...env,FLAGSHIP_TEST_MAILDIR:path});
    assert.equal(result.status,1);
    assert.match(result.stderr,/unsafe_maildir/);
    assert.equal(result.stdout,'');
  }
  chmodSync(mail,0o700);
  const result=run({...env,FLAGSHIP_TEST_MAILDIR:mail});
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout.trim(),'127.0.0.1:8787');
  assert.equal(statSync(join(mail,'.test-delivery.sqlite')).mode & 0o777,0o600);
  for(const sub of ['tmp','new','cur']) assert.deepEqual(readdirSync(join(mail,sub)),[]);
});

test('retry after interrupted publication removes only a verified staging link',t=>{
  const root=temporary(t), email='test@example.invalid';
  const booking={id:'visit',receipt:randomUUID(),start:'2099-01-03T01:00:00.000Z',end:'2099-01-03T01:30:00.000Z'};
  deliverTestConfirmation(root,booking,email);
  // Reconstruct a crash between publishing the hard links and committing
  // their journal. One message was already moved by a Maildir reader.
  const db=new DatabaseSync(join(root,'.test-delivery.sqlite'));
  try { db.exec('DELETE FROM delivered'); } finally { db.close(); }
  const [first,second]=readdirSync(join(root,'new'));
  assert.ok(first && second);
  const moved=join(root,'cur',first+':2,S'), other=join(root,'new',second);
  renameSync(join(root,'new',first),moved);
  const unrelated=join(root,'tmp',first+'.'+randomUUID());
  writeFileSync(unrelated,'unrelated',{mode:0o600});
  const outside=join(root,'not-staging');
  linkSync(moved,outside);
  assert.throws(()=>deliverTestConfirmation(root,booking,email),/unsafe_maildir/);
  assert.equal(statSync(outside).nlink,2);
  renameSync(outside,join(root,'tmp',first+'.'+randomUUID()));
  linkSync(other,join(root,'tmp',second+'.'+randomUUID()));
  deliverTestConfirmation(root,booking,email);
  deliverTestConfirmation(root,booking,email);
  assert.equal(statSync(moved).nlink,1);
  assert.equal(statSync(other).nlink,1);
  assert.deepEqual(readdirSync(join(root,'new')),[second]);
  assert.deepEqual(readdirSync(join(root,'cur')),[first+':2,S']);
  assert.equal(readFileSync(unrelated,'utf8'),'unrelated');
});
