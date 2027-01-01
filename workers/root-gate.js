import platformGate from './platform-gate.js';
import { handleProgressRequest } from './progress-api.js';
import { handlePlatformAssetHealth } from './runtime-readiness.js';

const PROGRESS_PREFIX='/api/course-progress/';
const PLATFORM_HEALTH='/api/platform-asset-health';

export default{
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname===PLATFORM_HEALTH)return handlePlatformAssetHealth(request,env);
    if(url.pathname.startsWith(PROGRESS_PREFIX)){
      const product=decodeURIComponent(url.pathname.slice(PROGRESS_PREFIX.length)).trim();
      if(!product||product.includes('/'))return new Response(JSON.stringify({error:'unknown_course'}),{status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      return handleProgressRequest(request,env,product);
    }
    return platformGate.fetch(request,env);
  },
};
