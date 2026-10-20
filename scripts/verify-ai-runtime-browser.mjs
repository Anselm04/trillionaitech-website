const accountId=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
const apiToken=String(process.env.CLOUDFLARE_API_TOKEN||'').trim();
const probeUrl=String(process.env.TRILLIONAI_AI_PROBE_URL||'').trim();
const cookieName=String(process.env.TRILLIONAI_AI_PROBE_COOKIE_NAME||'tat_starter_access').trim();
const cookieValue=String(process.env.TRILLIONAI_AI_PROBE_COOKIE||'').trim();
const qualificationSecret=String(process.env.TRILLIONAI_QUALIFICATION_SECRET||'').trim();
const expectedRevision=String(process.env.TRILLIONAI_WEBLLM_MODEL_REVISION||'38f1bf9c80b1c005775c9308303530a6aaa87f09').trim();

function required(name,value){if(!value)throw new Error(`${name} is required`);return value;}
required('CLOUDFLARE_ACCOUNT_ID',accountId);
required('CLOUDFLARE_API_TOKEN',apiToken);
required('TRILLIONAI_AI_PROBE_URL',probeUrl);
if(!cookieValue&&!qualificationSecret)throw new Error('TRILLIONAI_AI_PROBE_COOKIE or TRILLIONAI_QUALIFICATION_SECRET is required');
const target=new URL(probeUrl);
if(target.protocol!=='https:')throw new Error('TRILLIONAI_AI_PROBE_URL must use HTTPS');
if(target.pathname!=='/platform/tutor/runtime-probe.html')throw new Error('TRILLIONAI_AI_PROBE_URL must target the protected runtime probe page');

const endpoint=`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/browser-rendering/content`;
const body={
  url:target.toString(),
  ...(cookieValue?{cookies:[{name:cookieName,value:cookieValue,url:target.origin,secure:true,httpOnly:true,sameSite:'Lax'}]}:{}),
  ...(qualificationSecret?{setExtraHTTPHeaders:{'x-trillionai-qualification':qualificationSecret}}:{}),
  gotoOptions:{waitUntil:'domcontentloaded',timeout:60000},
  waitForSelector:{selector:'html[data-runtime-probe="pass"]',timeout:120000,visible:true},
  actionTimeout:120000,
};
const response=await fetch(endpoint,{method:'POST',headers:{authorization:`Bearer ${apiToken}`,'content-type':'application/json'},body:JSON.stringify(body)});
const payload=await response.json().catch(()=>null);
if(response.status===429){const retry=response.headers.get('retry-after');throw new Error(`Cloudflare Browser Rendering rate limited${retry?`; retry-after=${retry}s`:''}`);}
if(!response.ok||payload?.success!==true)throw new Error(`Browser runtime probe failed HTTP ${response.status}: ${JSON.stringify(payload?.errors||payload)}`);
if(payload?.meta?.status!==200)throw new Error(`Runtime probe page returned ${payload?.meta?.status}`);
if(new URL(payload?.meta?.finalUrl||target).origin!==target.origin)throw new Error('Runtime probe navigated away from the qualification origin');
const html=String(payload?.result||'');
if(!/data-runtime-probe=["']pass["']/.test(html))throw new Error('Runtime probe never reached PASS state');
if(!html.includes('trillionai-ai-runtime-probe-v1'))throw new Error('Runtime probe output schema is missing');
if(!html.includes('TRILLIONAI_RUNTIME_OK_7B3F'))throw new Error('Runtime probe completion token is missing');
if(!html.includes(expectedRevision))throw new Error(`Runtime probe did not prove expected model revision ${expectedRevision}`);
console.log(JSON.stringify({schema:'trillionai-ai-browser-verification-v1',passed:true,finalUrl:payload.meta.finalUrl,status:payload.meta.status,modelRevision:expectedRevision,title:payload.meta.title||null,qualificationMode:qualificationSecret?'isolated-header':'customer-cookie'},null,2));
