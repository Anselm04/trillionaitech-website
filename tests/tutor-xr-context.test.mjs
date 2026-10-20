import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorController } from '../platform/tutor/tutor-controller.js';

function provider(captured){return {kind:'ai',async isAvailable(){return true;},async stream(request){captured.push(request);return 'Grounded answer from the course.';},async cancel(){},async dispose(){}};}
function fallback(){return {kind:'course-guide',async isAvailable(){return true;},async stream(){return 'fallback';},async cancel(){},async dispose(){}};}

test('current XR station is included in the normal grounded tutor request',async()=>{
  const captured=[];
  const bundle={title:'Pilot',chunks:[{id:'price',moduleIndex:3,title:'Pricing',sourceLabel:'Module 4',text:'Contribution equals price minus variable costs. Test a price with real customers.'}]};
  const tutor=createTutorController({bundle,provider:provider(captured),fallbackProvider:fallback(),learnerState:{moduleIndex:3}});
  tutor.setXRContext({sceneId:'launch',sceneTitle:'Business Launch System',objectId:'price',objectLabel:'Price',moduleIndex:3,context:'Explain pricing decisions at this station.'});
  await tutor.ask('How should I think about price?');
  assert.equal(captured.length,1);
  assert.match(captured[0].context,/Business Launch System/);
  assert.match(captured[0].context,/Selected object: Price/);
  assert.match(captured[0].context,/pricing decisions/i);
  assert.equal(tutor.getState().xrObjectId,'price');
});

test('clearing XR context removes spatial state',()=>{
  const tutor=createTutorController({bundle:{chunks:[]},provider:provider([]),fallbackProvider:fallback()});
  tutor.setXRContext({sceneId:'launch',objectId:'price',context:'Pricing'});
  tutor.setXRContext(null);
  assert.equal(tutor.getState().xrContextActive,false);
  assert.equal(tutor.getState().xrObjectId,undefined);
});
