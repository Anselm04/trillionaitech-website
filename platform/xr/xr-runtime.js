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
  const bridge=createTutorSceneBridge({scene,tutor,onSelection(object){
    if(object&&Number.isInteger(object.moduleIndex)) tutor.setModule?.(object.moduleIndex);
    onSelection(object);
  }});
  renderer=createNativeWebGLRenderer({canvas,scene,reducedMotion:capabilities.reducedMotion,onSelect:object=>bridge.select(object.id)});
  const immersive=createWebXRSession({renderer,scene,onSelect:object=>bridge.select(object.id),onState(state){
    onState(state);
    if(state==='immersive') renderer.stop();
    if(state==='ended') renderer.start();
  }});
  let exploring=false;

  return {
    capabilities,
    scene,
    bridge,
    renderer,
    async explore(){exploring=true;renderer.start();onState('exploring');},
    async enterVR(){
      if(!capabilities.immersiveVR) throw new Error('Immersive WebXR is unavailable on this device');
      if(!exploring){exploring=true;renderer.render();}
      return immersive.start();
    },
    async exitVR(){await immersive.end();},
    select(id){const object=bridge.select(id);renderer.focus(id);return object;},
    clearSelection(){bridge.clear();renderer.focus(null);},
    async close(){await immersive.end();renderer.stop();bridge.clear();exploring=false;onState('closed');},
    dispose(){immersive.end();renderer.dispose();bridge.clear();exploring=false;},
  };
}
