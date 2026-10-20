import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoiceSessionController } from '../platform/voice/voice-session-controller.js';

function fakes({ deny=false, recognitionFail=false, prepareFail=false, tutorTokens=['Grounded ','answer'] }={}) {
  let micStopped=0, speechStops=0, transcriptHandler=null, tutorCancels=0;
  const order=[];
  const microphone={
    async request(){ order.push('microphone'); if (deny) throw new Error('permission denied'); return {id:'stream'}; },
    stop(){ micStopped += 1; }, dispose(){ micStopped += 1; },
  };
  const vad={ async isAvailable(){return true;}, async start(_stream,h){ this.handlers=h; }, async stop(){}, async dispose(){} };
  const recognition={
    async isAvailable(){return true;}, async prepare(){ order.push('stt-prepare'); if (prepareFail) throw new Error('model prepare failed'); },
    async start(_stream,h){ order.push('stt-start'); if (recognitionFail) throw new Error('recognition failed'); transcriptHandler=h; }, async stop(){}, async dispose(){}
  };
  const speech={
    async isAvailable(){return true;}, spoken:[], async prepare(){ order.push('tts-prepare'); },
    async speak(text){ this.spoken.push(text); }, async stop(){ speechStops += 1; }, async dispose(){}
  };
  const tutor={
    asked:[],
    async ask(q,h={}){ this.asked.push(q); for(const token of tutorTokens) h.onToken?.(token); return {kind:'ai',answer:tutorTokens.join(''),sources:[{sourceLabel:'Module 1'}]}; },
    async cancel(){ tutorCancels += 1; }
  };
  return { microphone,vad,recognition,speech,tutor, emitFinal:t=>transcriptHandler?.onFinal?.(t), stats:()=>({micStopped,speechStops,tutorCancels,order}) };
}

test('prepares local speech engines before requesting microphone permission', async () => {
  const f=fakes(); const states=[]; const voice=createVoiceSessionController({...f,onState:s=>states.push(s)});
  await voice.start(); const order=f.stats().order;
  assert.ok(order.indexOf('stt-prepare') < order.indexOf('microphone'));
  assert.ok(order.indexOf('tts-prepare') < order.indexOf('microphone'));
  assert.ok(states.includes('preparing')); assert.ok(states.includes('requesting-permission'));
});

test('model preparation failure never opens microphone', async () => {
  const f=fakes({prepareFail:true}); const voice=createVoiceSessionController(f);
  await assert.rejects(()=>voice.start(),/model prepare failed/i);
  assert.equal(f.stats().order.includes('microphone'),false); assert.equal(voice.getState(),'stopped');
});

test('voice path sends final transcript through grounded tutor, returns evidence, then speaks answer', async () => {
  const f=fakes(); const states=[]; const transcripts=[]; const tutorText=[]; const results=[];
  const voice=createVoiceSessionController({ ...f, onState:s=>states.push(s), onTranscript:t=>transcripts.push(t), onTutorText:t=>tutorText.push(t), onTutorResult:r=>results.push(r) });
  await voice.start(); await f.emitFinal('What is contribution?'); await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(f.tutor.asked,['What is contribution?']); assert.deepEqual(f.speech.spoken,['Grounded answer']);
  assert.ok(transcripts.includes('What is contribution?')); assert.equal(tutorText.join(''),'Grounded answer');
  assert.equal(results[0].sources[0].sourceLabel,'Module 1'); assert.ok(states.includes('listening'));
});

test('completed sentence starts speaking while later tutor tokens still stream', async () => {
  const f=fakes({tutorTokens:['First answer sentence. ','Second answer sentence.']});
  const voice=createVoiceSessionController(f);
  await voice.start(); await f.emitFinal('Explain it'); await new Promise(r=>setTimeout(r,0));
  assert.deepEqual(f.speech.spoken,['First answer sentence.','Second answer sentence.']);
});

test('interrupt cancels tutor generation and speech without destroying session', async () => {
  const f=fakes(); const voice=createVoiceSessionController(f);
  await voice.start(); await voice.interrupt();
  assert.ok(f.stats().speechStops>=1); assert.equal(f.stats().tutorCancels,1); assert.notEqual(voice.getState(),'disposed');
});

test('denied microphone permission reports error and remains stopped', async () => {
  const f=fakes({deny:true}); const errors=[]; const voice=createVoiceSessionController({ ...f, onError:e=>errors.push(e.message) });
  await assert.rejects(()=>voice.start(),/permission denied/i); assert.equal(voice.getState(),'stopped'); assert.ok(errors.some(e=>/permission denied/i.test(e)));
});

test('recognition failure cleans microphone stream', async () => {
  const f=fakes({recognitionFail:true}); const voice=createVoiceSessionController(f);
  await assert.rejects(()=>voice.start(),/recognition failed/i); assert.ok(f.stats().micStopped>=1);
});

test('dispose tears down all providers', async () => {
  const f=fakes(); const voice=createVoiceSessionController(f); await voice.start(); await voice.dispose(); assert.equal(voice.getState(),'disposed');
});
