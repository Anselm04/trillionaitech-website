import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { webcrypto } from 'node:crypto';

globalThis.crypto=webcrypto;
globalThis.btoa ||= value=>Buffer.from(value,'binary').toString('base64');
globalThis.atob ||= value=>Buffer.from(value,'base64').toString('binary');

const gate=await import('../workers/course-gate.js');
const worker=fs.readFileSync('workers/course-gate.js','utf8');

test('video runtime and media stay behind paid course entitlement',()=>{
  assert.match(worker,/path\.startsWith\('\/platform\/video\/'\)/);
  assert.match(worker,/path\.startsWith\('\/courses\/video\/'\)/);
  assert.match(worker,/video\/mp4/);
  assert.match(worker,/text\/vtt/);
});

test('parses normal and suffix byte ranges for browser playback',()=>{
  assert.deepEqual(gate.parseByteRange('bytes=0-99',1000),{start:0,end:99});
  assert.deepEqual(gate.parseByteRange('bytes=900-',1000),{start:900,end:999});
  assert.deepEqual(gate.parseByteRange('bytes=-100',1000),{start:900,end:999});
  assert.equal(gate.parseByteRange('bytes=1000-1200',1000),null);
  assert.equal(gate.parseByteRange('garbage',1000),null);
});

test('authenticated protected MP4 serves exact requested bytes with HTTP 206',async()=>{
  const path='/courses/video/ai-business-starter/module-1/lesson/lesson.mp4';
  const secret='video-range-key';
  const token=await gate.createAccessToken({product:'starter',sessionId:'cs_live_VIDEO1'},secret);
  const bytes=new Uint8Array([0,1,2,3,4,5,6,7,8,9]).buffer;
  const kv={async get(key,options){
    if(key===gate.binaryMetadataKey(path))return null;
    if(key===path&&options?.type==='arrayBuffer')return bytes;
    return null;
  }};
  const env={COURSE_KV:kv,ACCESS_SIGNING_SECRET:secret,ORIGIN:{fetch(){throw new Error('origin must not be used');}}};
  const request=new Request(`https://example.com${path}`,{headers:{cookie:`tat_starter_access=${token}`,range:'bytes=3-6'}});
  const response=await gate.default.fetch(request,env);
  assert.equal(response.status,206);
  assert.equal(response.headers.get('content-type'),'video/mp4');
  assert.equal(response.headers.get('content-range'),'bytes 3-6/10');
  assert.equal(response.headers.get('content-length'),'4');
  assert.equal(response.headers.get('accept-ranges'),'bytes');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[3,4,5,6]);
});

test('invalid protected MP4 range returns 416 without leaking media',async()=>{
  const path='/courses/video/ai-business-starter/module-1/lesson/lesson.mp4';
  const secret='video-range-key';
  const token=await gate.createAccessToken({product:'starter',sessionId:'cs_live_VIDEO2'},secret);
  const bytes=new Uint8Array([0,1,2,3]).buffer;
  const kv={async get(key,options){if(key===gate.binaryMetadataKey(path))return null;if(key===path&&options?.type==='arrayBuffer')return bytes;return null;}};
  const env={COURSE_KV:kv,ACCESS_SIGNING_SECRET:secret,ORIGIN:{fetch(){throw new Error('origin must not be used');}}};
  const request=new Request(`https://example.com${path}`,{headers:{cookie:`tat_starter_access=${token}`,range:'bytes=99-120'}});
  const response=await gate.default.fetch(request,env);
  assert.equal(response.status,416);
  assert.equal(response.headers.get('content-range'),'bytes */4');
  assert.equal(await response.text(),'');
});
