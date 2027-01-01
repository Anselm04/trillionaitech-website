import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../platform/flagship/app/',import.meta.url);
test('Original Studio hero and monogram assets match recorded provenance',async()=>{
 const manifest=JSON.parse(await readFile(new URL('brand-artwork.json',root)));
 assert.deepEqual(manifest.map(x=>x.name),['hero.jpg','monogram.svg','monogram.png']);
 for(const item of manifest){
  const bytes=await readFile(new URL('assets/brand/'+item.name,root));
  assert.equal(bytes.length,item.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),item.gitBlob);
 }
 const svg=await readFile(new URL('assets/brand/monogram.svg',root),'utf8');
 assert.match(svg,/viewBox="0 0 76 72"/);
 assert.doesNotMatch(svg,/<script|<foreignObject|\shref=|\son\w+=/i);
});
