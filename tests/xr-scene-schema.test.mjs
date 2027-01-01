import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScene, validateScene } from '../platform/xr/scene-schema.js';
import { BUSINESS_STARTER_SCENE } from '../courses/xr/ai-business-starter-scene.js';

test('normalizes valid TrillionScene data without provider-specific fields', () => {
  const scene = normalizeScene({
    id: 'demo',
    title: 'Demo',
    objects: [{ id:'one', label:'One', position:[1,2,3], size:[1,1,1], description:'Example' }],
  });
  assert.equal(scene.id,'demo');
  assert.deepEqual(scene.objects[0].position,[1,2,3]);
  assert.equal(scene.objects[0].tutorContext,'Example');
  assert.equal(JSON.stringify(scene).includes('aframe'),false);
  assert.equal(JSON.stringify(scene).includes('three'),false);
});

test('rejects duplicate object ids and malformed vectors', () => {
  assert.throws(() => normalizeScene({ id:'bad', title:'Bad', objects:[
    { id:'same', label:'A', position:[0,0,0], size:[1,1,1] },
    { id:'same', label:'B', position:[0,1], size:[1,1,1] },
  ]}), /duplicate|position/i);
});

test('pilot Business Launch System has all required learning stations', () => {
  assert.equal(validateScene(BUSINESS_STARTER_SCENE).ok,true);
  const ids = new Set(BUSINESS_STARTER_SCENE.objects.map(x=>x.id));
  for (const id of ['customer','problem','evidence','competitors','offer','price','setup','delivery','metrics','plan30']) {
    assert.equal(ids.has(id),true,`missing ${id}`);
  }
  assert.equal(BUSINESS_STARTER_SCENE.objects.length,10);
});
