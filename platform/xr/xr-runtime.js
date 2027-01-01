import { detectXRCapabilities } from './xr-capabilities.js';
import { createNativeWebGLRenderer } from './native-webgl-renderer.js';
import { createWebXRSession } from './webxr-session.js';
import { createTutorSceneBridge } from './tutor-scene-bridge.js';

export async function createXRRuntime({canvas,scene,tutor,onSelection=()=>{},onState=()=>{}}={}){
  if(!canvas) throw new TypeError('XR canvas is required');
  if(!scene?.objects) throw new TypeError('TrillionScene is required');
  if(!tutor) throw new TypeError('Tutor controller is required');

  const capabilities=await detectXRCapabilities();
  if(!capabilities.webgl2) throw new Error('Interactive 3D is unavailable on this device');

  let renderer;
  let exploring=false;
  let closing=false;
  let disposed=false;
  const bridge=createTutorSceneBridge({scene,tutor,onSelection(object){
    if(object&&Number.isInteger(object.moduleIndex)) tutor.setModule?.(object.moduleIndex);
    onSelection(object);
  }});
  renderer=createNativeWebGLRenderer({canvas,scene,reducedMotion:capabilities.reducedMotion,onSelect:object=>bridge.select(object.id)});
  const immersive=createWebXRSession({renderer,scene,onSelect:object=>bridge.select(object.id),onState(state){
    onState(state);
    if(state==='immersive') renderer.stop();
    if(state==='ended'&&!closing&&!disposed&&exploring) renderer.start();
  }});

  return {
    capabilities,
    scene,
    bridge,
    renderer,
    async explore(){
      if(disposed) throw new Error('XR runtime is disposed');
      exploring=true;
      renderer.start();
      onState('exploring');
    },
    async enterVR(){
      if(disposed) throw new Error('XR runtime is disposed');
      if(!capabilities.immersiveVR) throw new Error('Immersive WebXR is unavailable on this device');
      if(!exploring){exploring=true;renderer.render();}
      return immersive.start();
    },
    async exitVR(){await immersive.end();},
    select(id){
      if(disposed) return null;
      const object=bridge.select(id);renderer.focus(id);return object;
    },
    clearSelection(){if(disposed)return;bridge.clear();renderer.focus(null);},
    async close(){
      if(disposed)return;
      closing=true;
      try{await immersive.end();}finally{
        renderer.stop();
        bridge.clear();
        exploring=false;
        closing=false;
        onState('closed');
      }
    },
    async dispose(){
      if(disposed)return;
      closing=true;
      try{await immersive.end();}finally{
        disposed=true;
        renderer.stop();
        renderer.dispose();
        bridge.clear();
        exploring=false;
        closing=false;
        onState('disposed');
      }
    },
  };
}
