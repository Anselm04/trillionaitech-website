const accountId=String(process.env.CLOUDFLARE_ACCOUNT_ID||'').trim();
const apiToken=String(process.env.CLOUDFLARE_API_TOKEN||'').trim();
const worker=String(process.env.TRILLIONAI_QUALIFICATION_WORKER||'trillion-ai-tech-qualification').trim();
const zoneId=String(process.env.TRILLIONAI_PRODUCTION_ZONE_ID||'73dc7d250c60a1d48da17f5e71d0f527').trim();
const expectedKv=String(process.env.TRILLIONAI_QUALIFICATION_KV_ID||'728843a9d24e4fd1a8c562cdd6122567').trim();
const productionKv='f4b3aa745713455f81f7d0f8ab6d197e';
const workersDevHost=String(process.env.TRILLIONAI_QUALIFICATION_HOST||'trillion-ai-tech-qualification.anselm-perkins.workers.dev').trim();

function required(name,value){if(!value)throw new Error(`${name} is required`);return value;}
required('CLOUDFLARE_ACCOUNT_ID',accountId);required('CLOUDFLARE_API_TOKEN',apiToken);
async function cf(path){
  const response=await fetch(`https://api.cloudflare.com/client/v4${path}`,{headers:{authorization:`Bearer ${apiToken}`}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||payload?.success!==true)throw new Error(`Cloudflare API ${response.status}: ${JSON.stringify(payload?.errors||payload)}`);
  return payload.result;
}

const settings=await cf(`/accounts/${accountId}/workers/scripts/${encodeURIComponent(worker)}/settings`);
const bindings=Array.isArray(settings?.bindings)?settings.bindings:[];
const kv=bindings.find(binding=>binding.name==='COURSE_KV');
const secret=bindings.find(binding=>binding.name==='QUALIFICATION_SECRET');
if(kv?.type!=='kv_namespace'||kv?.namespace_id!==expectedKv)throw new Error(`Qualification Worker is not bound to isolated KV ${expectedKv}`);
if(kv.namespace_id===productionKv)throw new Error('Qualification Worker is bound to production COURSE_KV');
if(secret?.type!=='secret_text')throw new Error('Qualification Worker is missing QUALIFICATION_SECRET');
for(const forbidden of ['ORIGIN','STRIPE_WEBHOOK_SECRET','ACCESS_SIGNING_SECRET'])if(bindings.some(binding=>binding.name===forbidden))throw new Error(`Qualification Worker has forbidden production binding ${forbidden}`);

const subdomain=await cf(`/accounts/${accountId}/workers/scripts/${encodeURIComponent(worker)}/subdomain`);
if(subdomain?.enabled!==true)throw new Error('Qualification Workers.dev subdomain is not enabled');
if(subdomain?.previews_enabled!==false)throw new Error('Qualification Worker previews must remain disabled');

const routes=await cf(`/zones/${zoneId}/workers/routes`);
const attached=(Array.isArray(routes)?routes:[]).filter(route=>route.script===worker);
if(attached.length)throw new Error(`Qualification Worker has production zone routes: ${attached.map(route=>route.pattern).join(', ')}`);

const publicResponse=await fetch(`https://${workersDevHost}/`,{redirect:'manual'});
const publicBody=await publicResponse.text();
if(publicResponse.status!==404||publicBody.trim()!=='Not found')throw new Error(`Unauthorised Workers.dev boundary is not deny-by-default: ${publicResponse.status}`);

console.log(JSON.stringify({schema:'trillionai-qualification-isolation-v1',passed:true,worker,workersDevHost,kvNamespace:expectedKv,bindings:bindings.map(binding=>({name:binding.name,type:binding.type})),zoneRoutes:0,unauthorisedStatus:publicResponse.status},null,2));
