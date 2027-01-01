import { createXRRuntime } from './xr-runtime.js';
import { BUSINESS_STARTER_SCENE } from '../../courses/xr/ai-business-starter-scene.js';

export const XR_RUNTIME_PROBE_SCHEMA='trillionai-xr-runtime-probe-v1';
export const XR_PROBE_TARGET='evidence';

export async function runXRDeviceProbe({canvas,runtimeFactory=createXRRuntime,scene=BUSINESS_STARTER_SCENE,onStatus=()=>{},selectionTimeoutMs=60000}={}){
  const startedAt=new Date().toISOString();
  const started=Date.now();
  const result={schema:XR_RUNTIME_PROBE_SCHEMA,startedAt,passed:false,immersiveVR:false,sessionStarted:false,selectedObject:null,tutorContext:null,durationMs:0,error:null};
  let runtime=null;
  let selectedResolve,selectedReject;
  const selectedPromise=new Promise((resolve,reject)=>{selectedResolve=resolve;selectedReject=reject;});
  const tutor={
    context:null,
    moduleIndex:null,
    setXRContext(value){this.context=value;result.tutorContext=value;},
    setModule(index){this.moduleIndex=index;},
  };
  try{
    if(!canvas)throw new Error('XR qualification canvas is required');
    runtime=await runtimeFactory({canvas,scene,tutor,onState:state=>onStatus(`XR state: ${state}`),onSelection:object=>{
      result.selectedObject=object?.id||null;
      if(object?.id===XR_PROBE_TARGET)selectedResolve(object);
    }});
    result.immersiveVR=runtime.capabilities?.immersiveVR===true;
    if(!result.immersiveVR)throw new Error('Immersive WebXR is unavailable on this device');
    onStatus(`Enter VR and use a controller to select “${scene.objects.find(x=>x.id===XR_PROBE_TARGET)?.label||XR_PROBE_TARGET}”.`);
    await runtime.explore();
    const session=await runtime.enterVR();
    if(!session)throw new Error('WebXR session did not start');
    result.sessionStarted=true;
    const timer=setTimeout(()=>selectedReject(new Error(`Timed out waiting for controller selection of ${XR_PROBE_TARGET}`)),selectionTimeoutMs);
    try{await selectedPromise;}finally{clearTimeout(timer);}
    if(result.selectedObject!==XR_PROBE_TARGET)throw new Error('Controller selection did not reach the qualification target');
    if(result.tutorContext?.objectId!==XR_PROBE_TARGET||result.tutorContext?.sceneId!==scene.id)throw new Error('XR selection did not propagate into the tutor scene context');
    result.passed=true;
  }catch(error){result.error=error instanceof Error?error.message:String(error);}
  finally{
    result.durationMs=Date.now()-started;
    try{await runtime?.exitVR?.();}catch(_){}
    try{await runtime?.dispose?.();}catch(_){}
  }
  return result;
}

export async function runXRProbeIntoDocument(doc=globalThis.document){
  const canvas=doc?.getElementById('xr-probe-canvas');
  const button=doc?.getElementById('xr-probe-start');
  const status=doc?.getElementById('xr-probe-status');
  const output=doc?.getElementById('xr-probe-output');
  if(!canvas||!button||!status||!output)throw new Error('XR probe document is incomplete');
  button.disabled=true;
  const result=await runXRDeviceProbe({canvas,onStatus:text=>{status.textContent=text;}});
  doc.documentElement.dataset.xrRuntimeProbe=result.passed?'pass':'fail';
  status.textContent=result.passed?'PASS — immersive WebXR and controller-to-tutor selection worked.':`FAIL — ${result.error||'unknown error'}`;
  output.textContent=JSON.stringify(result,null,2);
  button.disabled=false;
  return result;
}
