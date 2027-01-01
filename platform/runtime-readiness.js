const HEALTH_URL='/api/platform-asset-health';
const HEALTH_SCHEMA='trillionai-platform-asset-health-v2';
let cached=null;
let inflight=null;

export function emptyRuntimeReadiness(){return{page:false,knowledge:false,tutor:false,aiRuntime:false,voice:false,xr:false,video:false};}

export async function getRuntimeReadiness({fetchImpl=globalThis.fetch,force=false}={}){
  if(!force&&cached)return{...cached};
  if(!force&&inflight)return inflight;
  if(typeof fetchImpl!=='function')return emptyRuntimeReadiness();
  inflight=(async()=>{
    try{
      const response=await fetchImpl(HEALTH_URL,{credentials:'same-origin',cache:'no-store'});
      if(!response?.ok)return emptyRuntimeReadiness();
      const payload=await response.json();
      if(payload?.schema!==HEALTH_SCHEMA||!payload.assetReadiness||typeof payload.assetReadiness!=='object')return emptyRuntimeReadiness();
      const readiness=emptyRuntimeReadiness();
      for(const key of Object.keys(readiness))readiness[key]=payload.assetReadiness[key]===true;
      cached=readiness;
      return{...readiness};
    }catch(_){return emptyRuntimeReadiness();}
    finally{inflight=null;}
  })();
  return inflight;
}

export function clearRuntimeReadinessCache(){cached=null;inflight=null;}
