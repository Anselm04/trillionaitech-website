export async function detectXRCapabilities({
  canvasFactory=()=>globalThis.document?.createElement?.('canvas'),
  navigator=globalThis.navigator,
  matchMedia=globalThis.matchMedia?.bind(globalThis),
}={}){
  let webgl2=false;
  try{webgl2=Boolean(canvasFactory?.()?.getContext?.('webgl2'));}catch(_){webgl2=false;}
  let immersiveVR=false;
  try{
    immersiveVR=Boolean(navigator?.xr&&typeof navigator.xr.isSessionSupported==='function'&&await navigator.xr.isSessionSupported('immersive-vr'));
  }catch(_){immersiveVR=false;}
  let reducedMotion=false;
  try{reducedMotion=Boolean(matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);}catch(_){reducedMotion=false;}
  return { webgl2, immersiveVR, reducedMotion };
}
