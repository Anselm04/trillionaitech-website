import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCaptionCues, toWebVTT, toSRT, buildTranscript } from '../platform/video/captions.js';

test('builds timed cues from scene narration or teaching text',()=>{
  const cues=buildCaptionCues([{duration:2,title:'Intro',body:'Start with the customer.'},{duration:3,title:'Evidence',narration:'Look for real demand signals.'}]);
  assert.deepEqual(cues.map(x=>[x.start,x.end]),[[0,2],[2,5]]);
  assert.match(cues[0].text,/customer/i);
  assert.match(cues[1].text,/demand/i);
});

test('exports WebVTT SRT and printable transcript',()=>{
  const cues=[{start:0,end:2,text:'Hello learner'}];
  assert.match(toWebVTT(cues),/^WEBVTT/);
  assert.match(toSRT(cues),/00:00:00,000 --> 00:00:02,000/);
  assert.match(buildTranscript(cues),/Hello learner/);
});
