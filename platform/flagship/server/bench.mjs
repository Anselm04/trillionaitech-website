import { website } from './api.ts';
import { once } from 'node:events';
const s=website();s.listen(0,'127.0.0.1');await once(s,'listening');
const url='http://127.0.0.1:'+s.address().port+'/api/v1/catalogue';
const samples=[];
const cpu=process.cpuUsage(),start=performance.now();
try {
  await Promise.all(Array.from({length:8},async()=>{
    for(let i=0;i<100;i++){
      const begin=performance.now(),response=await fetch(url);
      if(!response.ok || (await response.json()).products.length!==9)throw Error('Invalid response');
      samples.push(performance.now()-begin);
    }
  }));
  samples.sort((a,b)=>a-b);
  const usage=process.cpuUsage(cpu);
  console.log({n:samples.length,perSecond:800000/(performance.now()-start),p50ms:samples[399],p95ms:samples[759],
    cpuMs:(usage.user+usage.system)/1000,maxRSSKiB:process.resourceUsage().maxRSS});
}finally{s.close()}
