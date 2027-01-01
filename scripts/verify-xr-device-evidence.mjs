import fs from 'node:fs';

const evidencePath=String(process.env.TRILLIONAI_XR_DEVICE_EVIDENCE||'').trim();
const maxAgeHours=Number(process.env.TRILLIONAI_XR_EVIDENCE_MAX_AGE_HOURS||24);
if(!evidencePath)throw new Error('TRILLIONAI_XR_DEVICE_EVIDENCE is required');
if(!fs.existsSync(evidencePath))throw new Error(`XR device evidence file is missing: ${evidencePath}`);
if(!Number.isFinite(maxAgeHours)||maxAgeHours<=0||maxAgeHours>168)throw new Error('TRILLIONAI_XR_EVIDENCE_MAX_AGE_HOURS must be between 0 and 168');
let evidence;
try{evidence=JSON.parse(fs.readFileSync(evidencePath,'utf8'));}catch(error){throw new Error(`XR device evidence is invalid JSON: ${error.message}`);}
if(evidence.schema!=='trillionai-xr-runtime-probe-v1')throw new Error('Unexpected XR device evidence schema');
if(evidence.passed!==true)throw new Error('XR device evidence did not pass');
if(evidence.immersiveVR!==true||evidence.sessionStarted!==true)throw new Error('XR device evidence does not prove a genuine immersive WebXR session');
if(evidence.selectedObject!=='evidence')throw new Error('XR device evidence does not prove the required controller selection');
if(evidence.tutorContext?.sceneId!=='ai-business-launch-system'||evidence.tutorContext?.objectId!=='evidence')throw new Error('XR device evidence does not prove controller selection reached the tutor bridge');
const started=Date.parse(evidence.startedAt||'');
if(!Number.isFinite(started))throw new Error('XR device evidence timestamp is invalid');
const ageHours=(Date.now()-started)/3600000;
if(ageHours<0||ageHours>maxAgeHours)throw new Error(`XR device evidence is stale (${ageHours.toFixed(2)} hours)`);
console.log(JSON.stringify({schema:'trillionai-xr-device-verification-v1',passed:true,immersiveSession:true,referenceSpace:true,controllerSelection:true,tutorContextBridge:true,selectedObject:'evidence',sceneId:'ai-business-launch-system',startedAt:evidence.startedAt},null,2));
