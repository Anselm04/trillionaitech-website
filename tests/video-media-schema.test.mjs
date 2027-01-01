import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMediaProject, validateMediaProject } from '../platform/video/media-schema.js';

test('normalizes a provider-neutral video project',()=>{
  const project=normalizeMediaProject({id:'m1',title:'Module 1',scenes:[{id:'intro',duration:4,title:'Start here',body:'Define the customer.'}]});
  assert.equal(project.width,1920);assert.equal(project.height,1080);assert.equal(project.fps,30);
  assert.equal(project.scenes[0].duration,4);
  assert.equal(JSON.stringify(project).includes('remotion'),false);
  assert.equal(JSON.stringify(project).includes('heygen'),false);
});

test('rejects empty projects and invalid durations',()=>{
  assert.equal(validateMediaProject({id:'x',title:'X',scenes:[]}).ok,false);
  assert.throws(()=>normalizeMediaProject({id:'x',title:'X',scenes:[{id:'a',duration:0,title:'A'}]}),/duration/i);
});
