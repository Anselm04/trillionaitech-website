import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto=webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const gate=await import('../workers/qualification-gate.js');

function env(entries={}){
  const store=new Map(Object.entries(entries));
  return{
    QUALIFICATION_SECRET:'qualification-secret',
    COURSE_KV:{
      async get(key,options){
        if(!store.has(key))return null;
        const value=store.get(key);
        if(options?.type==='json')return typeof value==='string'?JSON.parse(value):value;
        if(options?.type==='arrayBuffer'){
          if(value instanceof ArrayBuffer)return value;
          if(ArrayBuffer.isView(value))return value.buffer.slice(value.byteOffset,value.byteOffset+value.byteLength);
          return new TextEncoder().encode(String(value)).buffer;
        }
        return typeof value==='string'?value:JSON.stringify(value);
      },
    },
  };
}

function tokenFromSetCookie(header){return /tat_qualification_access=([^;,]+)/.exec(header||'')?.[1]||'';}

test('qualification worker is deny-by-default and never falls through to an origin',async()=>{
  const response=await gate.default.fetch(new Request('https://qualification.example/platform/tutor/runtime-probe.html'),env({'/platform/tutor/runtime-probe.html':'probe'}));
  assert.equal(response.status,404);
  assert.equal(await response.text(),'Not found');
});

test('qualification secret header grants staging-only asset access',async()=>{
  const response=await gate.default.fetch(new Request('https://qualification.example/platform/tutor/runtime-probe.html',{headers:{'x-trillionai-qualification':'qualification-secret'}}),env({'/platform/tutor/runtime-probe.html':'probe'}));
  assert.equal(response.status,200);
  assert.equal(await response.text(),'probe');
  assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
});

test('unlock exchanges the raw secret for a signed short-lived HttpOnly cookie and strips token from destination',async()=>{
  const response=await gate.default.fetch(new Request('https://qualification.example/__qualification/unlock?token=qualification-secret&next=%2Fplatform%2Fxr%2Fruntime-probe.html'),env());
  assert.equal(response.status,303);
  assert.equal(response.headers.get('location'),'https://qualification.example/platform/xr/runtime-probe.html');
  const setCookie=response.headers.get('set-cookie')||'';
  assert.match(setCookie,/tat_qualification_access=/);
  assert.match(setCookie,/HttpOnly/);
  assert.match(setCookie,/Secure/);
  assert.match(setCookie,/SameSite=Strict/);
  assert.ok(!response.headers.get('location').includes('token='));
});

test('signed qualification cookie authorises requests but tampering is denied',async()=>{
  const e=env({'/platform/voice/runtime-probe.html':'voice'});
  const unlock=await gate.default.fetch(new Request('https://qualification.example/__qualification/unlock?token=qualification-secret&next=%2F'),e);
  const token=tokenFromSetCookie(unlock.headers.get('set-cookie'));
  assert.ok(token);
  const allowed=await gate.default.fetch(new Request('https://qualification.example/platform/voice/runtime-probe.html',{headers:{cookie:`tat_qualification_access=${token}`}}),e);
  assert.equal(allowed.status,200);
  const tampered=`${token.slice(0,-1)}${token.endsWith('a')?'b':'a'}`;
  const denied=await gate.default.fetch(new Request('https://qualification.example/platform/voice/runtime-probe.html',{headers:{cookie:`tat_qualification_access=${tampered}`}}),e);
  assert.equal(denied.status,404);
});

test('direct qualification binaries support HTTP byte ranges',async()=>{
  const bytes=new Uint8Array([0,1,2,3,4,5,6,7]);
  const response=await gate.default.fetch(new Request('https://qualification.example/media.mp4',{headers:{'x-trillionai-qualification':'qualification-secret',range:'bytes=2-5'}}),env({'/media.mp4':bytes}));
  assert.equal(response.status,206);
  assert.equal(response.headers.get('content-range'),'bytes 2-5/8');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[2,3,4,5]);
});

test('qualification permissions enable microphone and XR only inside isolated worker',async()=>{
  const response=await gate.default.fetch(new Request('https://qualification.example/',{headers:{'x-trillionai-qualification':'qualification-secret'}}),env());
  assert.equal(response.status,200);
  assert.equal(response.headers.get('permissions-policy'),'camera=(), microphone=(self), geolocation=(), xr-spatial-tracking=(self)');
});
