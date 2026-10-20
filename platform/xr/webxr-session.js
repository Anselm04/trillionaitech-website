function rayBox(origin,direction,object){
  const min=object.position.map((v,i)=>v-object.size[i]/2);
  const max=object.position.map((v,i)=>v+object.size[i]/2);
  let tMin=-Infinity,tMax=Infinity;
  for(let i=0;i<3;i++){
    const d=direction[i];
    if(Math.abs(d)<1e-6){if(origin[i]<min[i]||origin[i]>max[i])return null;continue;}
    const t1=(min[i]-origin[i])/d,t2=(max[i]-origin[i])/d;
    tMin=Math.max(tMin,Math.min(t1,t2));tMax=Math.min(tMax,Math.max(t1,t2));
    if(tMin>tMax)return null;
  }
  const t=tMin>=0?tMin:tMax>=0?tMax:null;
  return t;
}

export function createWebXRSession({navigator=globalThis.navigator,renderer,scene,onSelect=()=>{},onState=()=>{}}={}){
  if(!renderer?.gl||typeof renderer.renderWithMatrices!=='function') throw new TypeError('XR renderer is required');
  if(!scene?.objects) throw new TypeError('XR scene is required');
  let session=null,referenceSpace=null,baseLayer=null,ending=false;

  async function isSupported(){
    try{return Boolean(navigator?.xr&&await navigator.xr.isSessionSupported('immersive-vr'));}
    catch(_){return false;}
  }

  function selectFromInput(event){
    if(!referenceSpace||!event?.frame||!event?.inputSource?.targetRaySpace)return;
    const pose=event.frame.getPose(event.inputSource.targetRaySpace,referenceSpace);
    if(!pose)return;
    const m=pose.transform.matrix;
    const origin=[m[12],m[13],m[14]];
    const direction=[-m[8],-m[9],-m[10]];
    let best=null;
    for(const object of scene.objects){const t=rayBox(origin,direction,object);if(t!=null&&(!best||t<best.t))best={t,object};}
    if(best){renderer.focus?.(best.object.id);onSelect(best.object);}
  }

  function onEnd(){session=null;referenceSpace=null;baseLayer=null;ending=false;onState('ended');}

  function onFrame(time,frame){
    const active=frame.session;
    if(active!==session)return;
    active.requestAnimationFrame(onFrame);
    const pose=frame.getViewerPose(referenceSpace);
    if(!pose)return;
    const layer=active.renderState.baseLayer||baseLayer;
    renderer.gl.bindFramebuffer(renderer.gl.FRAMEBUFFER,layer.framebuffer);
    renderer.gl.clear(renderer.gl.COLOR_BUFFER_BIT|renderer.gl.DEPTH_BUFFER_BIT);
    for(const view of pose.views){
      const viewport=layer.getViewport(view);
      renderer.renderWithMatrices(view.projectionMatrix,view.transform.inverse.matrix,viewport);
    }
  }

  async function start(){
    if(session)return session;
    if(!(await isSupported())) throw new Error('Immersive WebXR is unavailable on this device');
    onState('starting');
    await renderer.gl.makeXRCompatible?.();
    session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor','hand-tracking']});
    const Layer=globalThis.XRWebGLLayer;
    if(typeof Layer!=='function'){await session.end();session=null;throw new Error('XRWebGLLayer is unavailable');}
    baseLayer=new Layer(session,renderer.gl,{antialias:true,alpha:false});
    session.updateRenderState({baseLayer});
    try{referenceSpace=await session.requestReferenceSpace('local-floor');}
    catch(_){referenceSpace=await session.requestReferenceSpace('local');}
    session.addEventListener('end',onEnd,{once:true});
    session.addEventListener('select',selectFromInput);
    session.requestAnimationFrame(onFrame);
    onState('immersive');
    return session;
  }

  async function end(){
    if(!session||ending)return;
    ending=true;onState('ending');
    try{await session.end();}finally{if(session)onEnd();}
  }

  return {isSupported,start,end,getSession:()=>session,getState:()=>session?'immersive':'idle'};
}

export const xrMath={rayBox};
