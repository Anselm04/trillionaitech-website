import test from 'node:test';
import assert from 'node:assert/strict';
import { renderSceneSVG } from '../platform/video/svg-frame-renderer.js';

const project={title:'Test',brand:'TrillionAI Tech',width:1920,height:1080,scenes:[{id:'a'}]};
const scene={id:'a',title:'A real moving explanation',body:'Important teaching content',bullets:['One','Two'],accent:'#25f4ff'};

test('different timeline positions render materially different frames',()=>{
  const start=renderSceneSVG({project,scene,index:0,progress:0.05});
  const middle=renderSceneSVG({project,scene,index:0,progress:0.5});
  const end=renderSceneSVG({project,scene,index:0,progress:0.95});
  assert.notEqual(start,middle);
  assert.notEqual(middle,end);
  assert.match(middle,/data-motion-frame="0\.5000"/);
});

test('motion frames include animated teaching visual elements rather than only text cards',()=>{
  const frame=renderSceneSVG({project,scene,index:0,progress:0.4});
  assert.match(frame,/data-motion-orbit/);
  assert.match(frame,/data-motion-pulse/);
  assert.match(frame,/data-motion-progress/);
  assert.match(frame,/data-motion-diagram/);
});
