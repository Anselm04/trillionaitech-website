import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceSessionController } from '../platform/voice/voice-session-controller.js';

function fakes({ deny=false, recognitionFail=false }={}) {
  let micStopped=0, speechStops=0, transcriptHandler=null;
  const microphone={
    async request(){ if (deny) throw new Error('permission denied'); return {id:'stream'}; },
    stop(){ micStopped += 1; },
    dispose(){ micStopped += 1; },
  };
  const vad={ async isAvailable(){return true;}, async start(_stream,h){ this.handlers=h; }, async stop(){}, async dispose(){} };
  const recognition={
    async isAvailable(){return true;},
    async start(_stream,h){ if (recognitionFail) throw new Error('recognition failed'); transcriptHandler=h; },
    async stop(){}, async dispose(){}
  };
  const speech={
    async isAvailable(){return true;}, spoken:[],
    async speak(text){ this.spoken.push(text); }, async stop(){ speechStops += 1; }, async dispose(){}
  };
  const tutor={ asked:[], async ask(q,h={}){ this.asked.push(q); h.onToken?.('Grounded '); h.onToken?.('answer'); return {kind:'ai',answer:'Grounded answer',sources:[{sourceLabel:'Module 1'}]}; } };
  return { microphone,vad,recognition,speech,tutor, emitFinal:t=>transcriptHandler?.onFinal?.(t), stats:()=>({micStopped,speechStops}) };
}

test('voice path sends final transcript through grounded tutor, returns evidence, then speaks answer', async () => {
  const f=fakes(); const states=[]; const transcripts=[]; const tutorText=[]; const results=[];
  const voice=createVoiceSessionController({ ...f, onState:s=>states.push(s), onTranscript:t=>transcripts.push(t), onTutorText:t=>tutorText.push(t), onTutorResult:r=>results.push(r) });
  await voice.start();
  await f.emitFinal('What is contribution?');
  await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(f.tutor.asked,['What is contribution?']);
  assert.deepEqual(f.speech.spoken,['Grounded answer']);
  assert.ok(transcripts.includes('What is contribution?'));
  assert.equal(tutorText.join(''),'Grounded answer');
  assert.equal(results[0].sources[0].sourceLabel,'Module 1');
  assert.ok(states.includes('listening'));
});

test('interrupt stops tutor speech without destroying session', async () => {
  const f=fakes(); const voice=createVoiceSessionController(f);
  await voice.start(); await voice.interrupt();
  assert.equal(f.stats().speechStops,1);
  assert.notEqual(voice.getState(),'disposed');
});

test('denied microphone permission reports error and remains stopped', async () => {
  const f=fakes({deny:true}); const errors=[];
  const voice=createVoiceSessionController({ ...f, onError:e=>errors.push(e.message) });
  await assert.rejects(()=>voice.start(),/permission denied/i);
  assert.equal(voice.getState(),'stopped');
  assert.ok(errors.some(e=>/permission denied/i.test(e)));
});

test('recognition failure cleans microphone stream', async () => {
  const f=fakes({recognitionFail:true}); const voice=createVoiceSessionController(f);
  await assert.rejects(()=>voice.start(),/recognition failed/i);
  assert.ok(f.stats().micStopped>=1);
});

test('dispose tears down all providers', async () => {
  const f=fakes(); const voice=createVoiceSessionController(f);
  await voice.start(); await voice.dispose();
  assert.equal(voice.getState(),'disposed');
});
