import test from 'node:test';
import assert from 'node:assert/strict';
import { runXRDeviceProbe, XR_PROBE_TARGET } from '../platform/xr/xr-runtime-probe.js';

function runtimeFactory({immersiveVR=true,selectTarget=true}={}){
  return async({scene,tutor,onSelection})=>({
    capabilities:{webgl2:true,immersiveVR},
    async explore(){},
    async enterVR(){
      if(!immersiveVR)throw new Error('Immersive WebXR is unavailable on this device');
      if(selectTarget)queueMicrotask(()=>{
        const object=scene.objects.find(item=>item.id===XR_PROBE_TARGET);
        tutor.setXRContext({sceneId:scene.id,objectId:object.id,objectLabel:object.label,moduleIndex:object.moduleIndex,context:object.tutorContext});
        onSelection(object);
      });
      return {end(){}};
    },
    async exitVR(){},
    async dispose(){},
  });
}

test('XR device probe requires immersive session controller selection and tutor bridge context',async()=>{
  const result=await runXRDeviceProbe({canvas:{},runtimeFactory:runtimeFactory(),selectionTimeoutMs:1000});
  assert.equal(result.passed,true);
  assert.equal(result.immersiveVR,true);
  assert.equal(result.sessionStarted,true);
  assert.equal(result.selectedObject,XR_PROBE_TARGET);
  assert.equal(result.tutorContext?.objectId,XR_PROBE_TARGET);
  assert.equal(result.tutorContext?.sceneId,'ai-business-launch-system');
});

test('XR device probe fails honestly when immersive WebXR is unavailable',async()=>{
  const result=await runXRDeviceProbe({canvas:{},runtimeFactory:runtimeFactory({immersiveVR:false}),selectionTimeoutMs:50});
  assert.equal(result.passed,false);
  assert.match(result.error,/Immersive WebXR is unavailable/);
});

test('XR device probe cannot pass without real controller target selection',async()=>{
  const result=await runXRDeviceProbe({canvas:{},runtimeFactory:runtimeFactory({selectTarget:false}),selectionTimeoutMs:10});
  assert.equal(result.passed,false);
  assert.match(result.error,/Timed out waiting for controller selection/);
});
