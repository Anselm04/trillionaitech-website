export function wranglerArgs(args,{config=process.env.TRILLIONAI_WRANGLER_CONFIG}={}){
  const out=[...args];
  const selected=String(config||'').trim();
  if(selected)out.push('--config',selected);
  return out;
}

export function selectedWranglerConfig(){
  return String(process.env.TRILLIONAI_WRANGLER_CONFIG||'').trim()||null;
}
