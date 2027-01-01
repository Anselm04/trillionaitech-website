import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_VIDEO_PROJECTS } from '../courses/video/ai-business-starter-video-projects.js';
import { validateMediaProject, projectDuration } from '../platform/video/media-schema.js';

test('defines one valid video project for every Starter module',()=>{
  assert.equal(STARTER_VIDEO_PROJECTS.length,8);
  for(const [index,project] of STARTER_VIDEO_PROJECTS.entries()){
    assert.equal(validateMediaProject(project).ok,true,`module ${index+1}`);
    const duration=projectDuration(project);
    assert.ok(duration>=40&&duration<=75,`module ${index+1} duration ${duration}`);
    assert.ok(project.scenes.length>=5);
  }
});

test('video projects avoid outcome guarantees and fake proof',()=>{
  const source=JSON.stringify(STARTER_VIDEO_PROJECTS);
  assert.doesNotMatch(source,/guaranteed income|guaranteed revenue|guaranteed profit|100% success/i);
});
