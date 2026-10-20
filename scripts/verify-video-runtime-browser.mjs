const accountId=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
const apiToken=String(process.env.CLOUDFLARE_API_TOKEN||'').trim();
const probeUrl=String(process.env.TRILLIONAI_VIDEO_PROBE_URL||'').trim();
const cookieName=String(process.env.TRILLIONAI_VIDEO_PROBE_COOKIE_NAME||'tat_starter_access').trim();
const cookieValue=String(process.env.TRILLIONAI_VIDEO_PROBE_COOKIE||'').trim();
const qualificationSecret=String(process.env.TRILLIONAI_QUALIFICATION_SECRET||'').trim();
function required(name,value){if(!value)throw new Error(`${name} is required`);return value;}
required('CLOUDFLARE_ACCOUNT_ID',accountId);required('CLOUDFLARE_API_TOKEN',apiToken);required('TRILLIONAI_VIDEO_PROBE_URL',probeUrl);
if(!cookieValue&&!qualificationSecret)throw new Error('TRILLIONAI_VIDEO_PROBE_COOKIE or TRILLIONAI_QUALIFICATION_SECRET is required');
const target=new URL(probeUrl);
if(target.protocol!=='https:')throw new Error('TRILLIONAI_VIDEO_PROBE_URL must use HTTPS');
if(target.pathname!=='/platform/video/runtime-probe.html')throw new Error('TRILLIONAI_VIDEO_PROBE_URL must target the protected video runtime probe page');
const endpoint=`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/browser-rendering/content`;
const body={
  url:target.toString(),
  ...(cookieValue?{cookies:[{name:cookieName,value:cookieValue,url:target.origin,secure:true,httpOnly:true,sameSite:'Lax'}]}:{}),
  ...(qualificationSecret?{setExtraHTTPHeaders:{'x-trillionai-qualification':qualificationSecret}}:{}),
  gotoOptions:{waitUntil:'domcontentloaded',timeout:60000},
  waitForSelector:{selector:'html[data-video-runtime-probe="pass"]',timeout:120000,visible:true},
  actionTimeout:120000,
};
const response=await fetch(endpoint,{method:'POST',headers:{authorization:`Bearer ${apiToken}`,'content-type':'application/json'},body:JSON.stringify(body)});
const payload=await response.json().catch(()=>null);
if(response.status===429){const retry=response.headers.get('retry-after');throw new Error(`Cloudflare Browser Rendering rate limited${retry?`; retry-after=${retry}s`:''}`);}
if(!response.ok||payload?.success!==true)throw new Error(`Video browser probe failed HTTP ${response.status}: ${JSON.stringify(payload?.errors||payload)}`);
if(payload?.meta?.status!==200)throw new Error(`Video runtime probe page returned ${payload?.meta?.status}`);
if(new URL(payload?.meta?.finalUrl||target).origin!==target.origin)throw new Error('Video runtime probe navigated away from qualification origin');
const html=String(payload?.result||'');
if(!/data-video-runtime-probe=["']pass["']/.test(html))throw new Error('Video runtime probe never reached PASS state');
for(const proof of ['trillionai-video-runtime-probe-v1','"decodedFrame": true','"captions": true','"transcript": true','"videos": 8'])if(!html.includes(proof)&&!html.includes(proof.replace(': ',':')))throw new Error(`Video runtime probe is missing proof: ${proof}`);
console.log(JSON.stringify({schema:'trillionai-video-browser-verification-v1',passed:true,lessonDecoded:true,shortDecoded:true,captions:true,transcript:true,videoCount:8,finalUrl:payload.meta.finalUrl,status:payload.meta.status,qualificationMode:qualificationSecret?'isolated-header':'customer-cookie'},null,2));
