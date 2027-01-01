import fs from 'node:fs';

const evidencePath=String(process.env.TRILLIONAI_VOICE_DEVICE_EVIDENCE||'').trim();
const expectedCommit=String(process.env.TRILLIONAI_SHERPA_COMMIT||'11afbd009a7f8c08f4bcf2fc1b265d0df4670fbf').trim();
const expectedAsrRevision=String(process.env.TRILLIONAI_ASR_REVISION||'d42f2d9f7ca24806fb667456a18a9f1b60f70d16').trim();
const expectedTtsRevision=String(process.env.TRILLIONAI_TTS_REVISION||'bd40e754cc2296745e9234cb6b9a7017186acdb3').trim();
const expectedAsrRepo=String(process.env.TRILLIONAI_ASR_REPO||'csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17').trim();
const expectedTtsRepo=String(process.env.TRILLIONAI_TTS_REPO||'csukuangfj/kitten-nano-en-v0_1-fp16').trim();
const maxAgeHours=Number(process.env.TRILLIONAI_VOICE_EVIDENCE_MAX_AGE_HOURS||24);

if(!evidencePath)throw new Error('TRILLIONAI_VOICE_DEVICE_EVIDENCE is required');
if(!fs.existsSync(evidencePath))throw new Error(`Voice device evidence file is missing: ${evidencePath}`);
for(const [name,value] of [['TRILLIONAI_SHERPA_COMMIT',expectedCommit],['TRILLIONAI_ASR_REVISION',expectedAsrRevision],['TRILLIONAI_TTS_REVISION',expectedTtsRevision]])if(!/^[0-9a-f]{40}$/i.test(value))throw new Error(`${name} must be an immutable 40-character revision`);
if(!Number.isFinite(maxAgeHours)||maxAgeHours<=0||maxAgeHours>168)throw new Error('TRILLIONAI_VOICE_EVIDENCE_MAX_AGE_HOURS must be between 0 and 168');

let evidence;
try{evidence=JSON.parse(fs.readFileSync(evidencePath,'utf8'));}catch(error){throw new Error(`Voice device evidence is invalid JSON: ${error.message}`);}
if(evidence.schema!=='trillionai-voice-runtime-probe-v1')throw new Error('Unexpected voice device evidence schema');
if(evidence.passed!==true)throw new Error('Voice device evidence did not pass');
if(evidence.manifest?.selfHosted!==true||evidence.manifest?.engine!=='sherpa-onnx'||evidence.manifest?.version!=='v1.13.8')throw new Error('Voice device evidence did not use the approved self-hosted runtime');
if(evidence.manifest?.engineCommit!==expectedCommit)throw new Error(`Voice device evidence engine revision mismatch; expected ${expectedCommit}`);
if(evidence.manifest?.asrModelRepository!==expectedAsrRepo||evidence.manifest?.asrModelRevision!==expectedAsrRevision)throw new Error('Voice device evidence ASR immutable snapshot mismatch');
if(evidence.manifest?.ttsModelRepository!==expectedTtsRepo||evidence.manifest?.ttsModelRevision!==expectedTtsRevision)throw new Error('Voice device evidence TTS immutable snapshot mismatch');
if(!evidence.tts||Number(evidence.tts.samples)<100||Number(evidence.tts.sampleRate)<=0)throw new Error('Voice device evidence does not prove local TTS PCM generation');
if(evidence.bargeIn!==true)throw new Error('Voice device evidence does not prove interruption/barge-in');
if(evidence.microphone!==true)throw new Error('Voice device evidence does not prove microphone capture');
const transcript=String(evidence.transcript||'').toLowerCase();
for(const word of ['trillion','ai','voice','check','seven','four'])if(!transcript.includes(word))throw new Error(`Voice device evidence transcript is missing challenge word: ${word}`);
const started=Date.parse(evidence.startedAt||'');
if(!Number.isFinite(started))throw new Error('Voice device evidence timestamp is invalid');
const ageHours=(Date.now()-started)/3600000;
if(ageHours<0||ageHours>maxAgeHours)throw new Error(`Voice device evidence is stale (${ageHours.toFixed(2)} hours)`);

console.log(JSON.stringify({schema:'trillionai-voice-device-verification-v1',passed:true,engineCommit:expectedCommit,asrModelRepository:expectedAsrRepo,asrModelRevision:expectedAsrRevision,ttsModelRepository:expectedTtsRepo,ttsModelRevision:expectedTtsRevision,microphone:true,tts:true,bargeIn:true,transcript:evidence.transcript,startedAt:evidence.startedAt},null,2));
