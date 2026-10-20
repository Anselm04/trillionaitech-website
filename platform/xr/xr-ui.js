import { BUSINESS_STARTER_SCENE } from '../../courses/xr/ai-business-starter-scene.js';
import { detectXRCapabilities } from './xr-capabilities.js';
import { createXRRuntime } from './xr-runtime.js';

function shell(root){
  if(root.querySelector('[data-trillion-xr]')) return root.querySelector('[data-trillion-xr]');
  const section=document.createElement('section');
  section.className='trillion-xr';section.dataset.trillionXr='true';
  section.innerHTML=`
    <div class="trillion-xr__intro">
      <span class="trillion-xr__eyebrow">TRILLIONAI SPATIAL LEARNING</span>
      <h2>Walk through your Business Launch System</h2>
      <p>Explore the course journey as a real interactive 3D system. Spatial learning is optional; the course remains fully usable without it.</p>
      <div class="trillion-xr__actions">
        <button type="button" data-xr-explore hidden>Explore in 3D</button>
        <button type="button" data-xr-enter hidden>Enter VR</button>
      </div>
      <p data-xr-status role="status">Checking 3D and headset capability…</p>
    </div>
    <div class="trillion-xr__stage" data-xr-stage hidden>
      <div class="trillion-xr__toolbar">
        <strong>Business Launch System</strong>
        <div><button type="button" data-xr-enter-stage hidden>Enter VR</button><button type="button" data-xr-close>Close 3D</button></div>
      </div>
      <canvas data-xr-canvas aria-label="Interactive 3D Business Launch System"></canvas>
      <aside class="trillion-xr__selection" data-xr-selection hidden>
        <span>Selected station</span><h3 data-xr-label></h3><p data-xr-description></p>
        <button type="button" data-xr-ask>Ask Tutor about this</button>
      </aside>
      <p class="trillion-xr__help">Drag to look around, scroll to move closer, and select a station. In a supported headset, controller selection uses the same scene and tutor context.</p>
    </div>`;
  root.appendChild(section);return section;
}

async function bootXR(bridge){
  const root=document.querySelector('#course-root')||document.body;
  const host=shell(root);if(host.dataset.xrBound==='true')return;host.dataset.xrBound='true';
  const status=host.querySelector('[data-xr-status]');
  const explore=host.querySelector('[data-xr-explore]');
  const enter=host.querySelector('[data-xr-enter]');
  const enterStage=host.querySelector('[data-xr-enter-stage]');
  const stage=host.querySelector('[data-xr-stage]');
  const canvas=host.querySelector('[data-xr-canvas]');
  const selection=host.querySelector('[data-xr-selection]');
  const label=host.querySelector('[data-xr-label]');
  const description=host.querySelector('[data-xr-description]');
  const ask=host.querySelector('[data-xr-ask]');
  const close=host.querySelector('[data-xr-close]');

  const capabilities=await detectXRCapabilities();
  if(!capabilities.webgl2){
    status.textContent='Interactive 3D is not available on this device. The complete course and tutor remain available.';
    return;
  }
  explore.hidden=false;
  if(capabilities.immersiveVR){enter.hidden=false;enterStage.hidden=false;status.textContent='3D is ready. This device also reports genuine immersive WebXR support.';}
  else status.textContent='3D is ready. Immersive VR is not available on this device, so no VR control is shown.';

  let runtime=null,selected=null;
  async function ensureRuntime(){
    if(runtime)return runtime;
    runtime=await createXRRuntime({
      canvas,scene:BUSINESS_STARTER_SCENE,tutor:bridge.controller,
      onSelection(object){
        selected=object;
        selection.hidden=!object;
        if(object){label.textContent=object.label;description.textContent=object.description;}
      },
      onState(next){
        if(next==='immersive')status.textContent='Immersive WebXR session active.';
        else if(next==='ended')status.textContent='VR session ended. 3D exploration is still available.';
      },
    });
    return runtime;
  }
  async function open3D(){
    stage.hidden=false;const active=await ensureRuntime();await active.explore();status.textContent='3D exploration active. Select a station to connect it to your tutor.';
    requestAnimationFrame(()=>active.renderer.resize());
  }
  async function enterVR(){
    const active=await ensureRuntime();stage.hidden=false;
    try{await active.enterVR();}
    catch(error){status.textContent=`VR could not start: ${error?.message||'immersive session unavailable'}. Explore in 3D still works.`;}
  }

  explore.addEventListener('click',open3D);
  enter.addEventListener('click',enterVR);
  enterStage.addEventListener('click',enterVR);
  close.addEventListener('click',async()=>{await runtime?.close();stage.hidden=true;selection.hidden=true;selected=null;status.textContent=capabilities.immersiveVR?'3D closed. You can reopen it or enter VR when ready.':'3D closed. The course remains available normally.';});
  ask.addEventListener('click',()=>{
    if(!selected)return;
    const question=document.querySelector('#trillion-tutor-question');
    if(question){question.value=`Explain the ${selected.label} station and what I should understand or do here.`;question.focus();document.querySelector('[data-trillion-tutor]')?.scrollIntoView?.({behavior:capabilities.reducedMotion?'auto':'smooth',block:'start'});}
  });
  window.addEventListener('pagehide',()=>runtime?.dispose(),{once:true});
}

if(globalThis.TRILLIONAI_TUTOR_BRIDGE) bootXR(globalThis.TRILLIONAI_TUTOR_BRIDGE);
else globalThis.addEventListener?.('trillionai:tutor-ready',event=>bootXR(event.detail),{once:true});
