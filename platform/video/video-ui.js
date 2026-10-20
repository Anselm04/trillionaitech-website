const MANIFEST_URL='/courses/video/ai-business-starter/manifest.json';
const REQUIRED_RENDER_MODE='trillionai-motion-graphics-v1';
const REQUIRED_NARRATION_ENGINE='trillionai-local-kitten';

function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

function validVideo(item){
  return Boolean(
    item&&Number(item.duration)>0&&
    item.lesson?.src&&item.lesson?.captions&&item.lesson?.srt&&item.lesson?.transcript&&Number(item.lesson?.motionFrames)>item.duration&&
    item.short?.src&&item.short?.captions&&item.short?.srt&&item.short?.transcript&&Number(item.short?.motionFrames)>item.duration
  );
}

function validManifest(manifest){
  return Boolean(
    manifest&&
    manifest.renderMode===REQUIRED_RENDER_MODE&&
    manifest.narrationEngine===REQUIRED_NARRATION_ENGINE&&
    Array.isArray(manifest.videos)&&
    manifest.videos.length===8&&
    !manifest.videos.some(item=>!validVideo(item))
  );
}

function waitForModules(count=8,timeoutMs=10000){
  const existing=[...document.querySelectorAll('.course-module')];
  if(existing.length>=count)return Promise.resolve(existing);
  return new Promise(resolve=>{
    const root=document.querySelector('#course-root')||document.body;
    if(!root||typeof MutationObserver!=='function'){resolve([]);return;}
    let settled=false;
    const finish=modules=>{if(settled)return;settled=true;observer.disconnect();clearTimeout(timer);resolve(modules);};
    const observer=new MutationObserver(()=>{const modules=[...document.querySelectorAll('.course-module')];if(modules.length>=count)finish(modules);});
    observer.observe(root,{childList:true,subtree:true});
    const timer=setTimeout(()=>finish([...document.querySelectorAll('.course-module')]),timeoutMs);
  });
}

function renderModuleVideo(moduleElement,item,index){
  if(moduleElement.querySelector('[data-module-video]'))return;
  const section=document.createElement('section');
  section.className='trillion-video';section.dataset.moduleVideo=String(index+1);
  section.innerHTML=`
    <div class="trillion-video__head">
      <div><span>NARRATED MOTION LESSON</span><h3>${escapeHtml(item.title)}</h3></div>
      <small>${Math.round(Number(item.duration||0))} sec</small>
    </div>
    <video controls playsinline preload="metadata" poster="" aria-label="${escapeHtml(item.title)}">
      <source src="${escapeHtml(item.lesson.src)}" type="video/mp4">
      <track kind="captions" srclang="en" label="English" src="${escapeHtml(item.lesson.captions)}" default>
      Your browser does not support the lesson video. The complete written lesson remains available below.
    </video>
    <div class="trillion-video__links"><a href="${escapeHtml(item.lesson.transcript)}" target="_blank" rel="noopener">Open transcript</a><a href="${escapeHtml(item.lesson.srt)}" target="_blank" rel="noopener">Download SRT captions</a><a href="${escapeHtml(item.short.src)}" target="_blank" rel="noopener">Open vertical narrated recap</a></div>
    <p class="trillion-video__fallback">This narrated motion lesson is optional. All required teaching, exercises and assessments remain in the written course.</p>`;
  const heading=moduleElement.querySelector('.module-heading');
  if(heading?.nextSibling)moduleElement.insertBefore(section,heading.nextSibling);else moduleElement.appendChild(section);
}

async function bootVideo(){
  let response;
  try{response=await fetch(MANIFEST_URL,{credentials:'same-origin',cache:'no-store'});}catch(_){return;}
  if(!response.ok)return;
  let manifest;
  try{manifest=await response.json();}catch(_){return;}
  if(!validManifest(manifest))return;
  const modules=await waitForModules(8);
  if(modules.length<8)return;
  manifest.videos.forEach((item,index)=>renderModuleVideo(modules[index],item,index));
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bootVideo,{once:true});else bootVideo();
