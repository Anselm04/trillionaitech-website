import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../platform/flagship/', import.meta.url);
test('all catalogue cards preserve the recovered Studio image bytes', async () => {
  const catalogue=JSON.parse(await readFile(new URL('catalogue.json',root)));
  const manifest=JSON.parse(await readFile(new URL('app/artwork.json',root)));
  assert.deepEqual(manifest.map(x=>x.slug),catalogue.map(x=>x[0]));
  const assets = new URL('app/assets/cards/',root);
  assert.deepEqual((await readdir(assets)).sort(),manifest.map(x=>x.slug+'.jpg').sort());
  for(const card of manifest){
    const bytes=await readFile(new URL(card.slug+'.jpg',assets));
    assert.equal(bytes.length,card.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),card.sha256);
    assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),card.gitBlob);
    assert.equal(bytes.readUInt16BE(0),0xffd8);
    assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9);
  }
});
