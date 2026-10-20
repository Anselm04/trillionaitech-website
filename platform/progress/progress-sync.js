const PRODUCT='starter';
const STORAGE_KEY='trillionai:starter:gold:v2';
const API=`/api/course-progress/${PRODUCT}`;
const RELOAD_KEY='trillionai:starter:progress-hydrated:v1';
const SYNC_INTERVAL_MS=4000;

function safeParse(raw){try{return JSON.parse(raw||'{}')||{};}catch(_){return{};}}
function cleanCompleted(value){const out={};if(!value||typeof value!=='object')return out;for(const[key,done]of Object.entries(value)){const i=Number(key);if(Number.isInteger(i)&&i>=0&&i<100&&done===true)out[String(i)]=true;}return out;}
function cleanScores(value){const out={};if(!value||typeof value!=='object')return out;for(const[key,score]of Object.entries(value)){const i=Number(key),n=Number(score);if(Number.isInteger(i)&&i>=0&&i<100&&Number.isInteger(n)&&n>=0&&n<=100)out[String(i)]=n;}return out;}
export function publicProgress(state={}){return{version:1,completed:cleanCompleted(state.completed),quizScores:cleanScores(state.quizScores),challengeComplete:state.challengeComplete===true};}
export function mergeRemoteIntoLocal(local={},remote={}){
  const clean=publicProgress(remote),next={...local,completed:{...(local.completed||{})},quizScores:{...(local.quizScores||{})}};
  for(const[key,done]of Object.entries(clean.completed))if(done)next.completed[key]=true;
  for(const[key,score]of Object.entries(clean.quizScores))next.quizScores[key]=Math.max(Number(next.quizScores[key]||0),Number(score)||0);
  next.challengeComplete=Boolean(local.challengeComplete)||clean.challengeComplete;
  return next;
}
function fingerprint(value){return JSON.stringify(publicProgress(value));}
function statusNode(){
  if(typeof document==='undefined')return null;
  let node=document.querySelector('[data-progress-sync-status]');
  if(node)return node;
  node=document.createElement('div');node.dataset.progressSyncStatus='true';node.className='gold-save-state';node.textContent='Course progress sync is starting. Workbook writing stays on this device.';
  const dashboard=document.querySelector('.gold-dashboard');
  if(dashboard?.parentNode)dashboard.parentNode.insertBefore(node,dashboard.nextSibling);else(document.querySelector('#course-root')||document.body).prepend(node);
  return node;
}
function setStatus(text){const node=statusNode();if(node)node.textContent=text;}

async function getRemote(){
  const response=await fetch(API,{credentials:'same-origin',cache:'no-store'});
  if(response.status===401)return null;
  if(!response.ok)throw new Error(`Progress HTTP ${response.status}`);
  return response.json();
}
async function putRemote(progress,{keepalive=false}={}){
  const response=await fetch(API,{method:'PUT',credentials:'same-origin',keepalive,headers:{'content-type':'application/json'},body:JSON.stringify({progress})});
  if(response.status===401)return null;
  if(!response.ok)throw new Error(`Progress HTTP ${response.status}`);
  return response.json();
}

export async function startStarterProgressSync({storage=globalThis.localStorage,sessionStorage=globalThis.sessionStorage}={}){
  if(!storage||typeof fetch!=='function')return null;
  let local=safeParse(storage.getItem(STORAGE_KEY));
  let lastSent=fingerprint({});
  try{
    const remote=await getRemote();
    if(!remote){setStatus('Progress is saved on this device. Server sync becomes available after verified course access.');return null;}
    lastSent=fingerprint(remote.progress||{});
    const merged=mergeRemoteIntoLocal(local,remote.progress||{});
    const before=fingerprint(local),after=fingerprint(merged);
    if(before!==after){
      storage.setItem(STORAGE_KEY,JSON.stringify(merged));
      local=merged;
      if(sessionStorage?.getItem(RELOAD_KEY)!=='1'){
        sessionStorage?.setItem(RELOAD_KEY,'1');
        globalThis.location?.reload?.();
        return {hydrated:true};
      }
    }
    sessionStorage?.removeItem(RELOAD_KEY);
    setStatus('Course completion progress is synced securely. Workbook writing and your name stay on this device.');
  }catch(_){setStatus('Course progress is saved on this device; secure sync is temporarily unavailable.');}

  let stopped=false,busy=false;
  async function syncNow({keepalive=false}={}){
    if(stopped||busy)return;
    const current=safeParse(storage.getItem(STORAGE_KEY));
    const next=fingerprint(current);
    if(next===lastSent)return;
    busy=true;
    try{
      const result=await putRemote(publicProgress(current),{keepalive});
      if(result){lastSent=fingerprint(result.progress||current);setStatus('Course completion progress is synced securely. Workbook writing and your name stay on this device.');}
    }catch(_){setStatus('Course progress is saved on this device; secure sync will retry.');}
    finally{busy=false;}
  }
  const timer=setInterval(()=>{void syncNow();},SYNC_INTERVAL_MS);
  const onPageHide=()=>{void syncNow({keepalive:true});};
  globalThis.addEventListener?.('pagehide',onPageHide);
  return{syncNow,stop(){stopped=true;clearInterval(timer);globalThis.removeEventListener?.('pagehide',onPageHide);}};
}

if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{void startStarterProgressSync();},{once:true});
  else void startStarterProgressSync();
}
