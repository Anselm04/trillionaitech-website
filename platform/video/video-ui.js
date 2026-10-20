const MANIFEST_URL='/courses/video/ai-business-starter/manifest.json';

function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

function validVideo(item){return Boolean(item&&item.lesson?.src&&item.lesson?.captions&&item.lesson?.transcript&&item.short?.src);}

function renderModuleVideo(moduleElement,item,index){
  if(moduleElement.querySelector('[data-module-video]'))return;
  const section=document.createElement('section');
  section.className='trillion-video';section.dataset.moduleVideo=String(index+1);
  section.innerHTML=`
    <div class="trillion-video__head">
      <div><span>REAL LESSON VIDEO</span><h3>${escapeHtml(item.title)}</h3></div>
      <small>${Math.round(Number(item.duration||0))} sec</small>
    </div>
    <video controls playsinline preload="metadata" poster="" aria-label="${escapeHtml(item.title)}">
      <source src="${escapeHtml(item.lesson.src)}" type="video/mp4">
      <track kind="captions" srclang="en" label="English" src="${escapeHtml(item.lesson.captions)}" default>
      Your browser does not support the lesson video. The complete written lesson remains available below.
    </video>
    <div class="trillion-video__links"><a href="${escapeHtml(item.lesson.transcript)}" target="_blank" rel="noopener">Open transcript</a><a href="${escapeHtml(item.short.src)}" target="_blank" rel="noopener">Open vertical recap</a></div>
    <p class="trillion-video__fallback">Video is an optional recap. All required teaching, exercises and assessments remain in the written course.</p>`;
  const heading=moduleElement.querySelector('.module-heading');
  if(heading?.nextSibling)moduleElement.insertBefore(section,heading.nextSibling);else moduleElement.appendChild(section);
}

async function bootVideo(){
  let response;
  try{response=await fetch(MANIFEST_URL,{credentials:'same-origin',cache:'no-store'});}catch(_){return;}
  if(!response.ok)return;
  let manifest;
  try{manifest=await response.json();}catch(_){return;}
  if(!manifest||!Array.isArray(manifest.videos)||manifest.videos.length!==8||manifest.videos.some(item=>!validVideo(item)))return;
  const modules=[...document.querySelectorAll('.course-module')];
  if(modules.length<8)return;
  manifest.videos.forEach((item,index)=>renderModuleVideo(modules[index],item,index));
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bootVideo,{once:true});else bootVideo();
