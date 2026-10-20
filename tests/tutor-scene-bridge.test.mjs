import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorSceneBridge } from '../platform/xr/tutor-scene-bridge.js';

test('selected XR object updates the existing tutor controller context', () => {
  const calls=[];
  const tutor={ setXRContext(value){ calls.push(value); } };
  const scene={id:'demo',title:'Demo',objects:[{id:'price',label:'Price',description:'Pricing station',tutorContext:'Explain pricing decisions'}]};
  const bridge=createTutorSceneBridge({scene,tutor});
  const selected=bridge.select('price');
  assert.equal(selected.id,'price');
  assert.equal(calls.at(-1).objectId,'price');
  assert.match(calls.at(-1).context,/pricing/i);
});

test('clearing selection removes spatial tutor context', () => {
  const calls=[];
  const tutor={setXRContext(value){calls.push(value);}};
  const bridge=createTutorSceneBridge({scene:{id:'demo',title:'Demo',objects:[]},tutor});
  bridge.clear();
  assert.equal(calls.at(-1),null);
});
