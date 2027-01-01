// Run explicitly after installing the pinned CPU runtime and model files.
// Never pass if the chat silently falls back to the classifier.
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { website } from './api.ts';
import { consult } from './consultant.ts';
import { loadPlanner } from './planner.ts';

const dir=process.env.FLAGSHIP_LOCAL_MODEL;
assert.ok(dir, 'A local model is required for the CPU qualification');
const request=globalThis.fetch;
globalThis.fetch=async()=>{throw Error('No model transport permitted');};
const planner=await loadPlanner(dir,import.meta.dirname);
const server=website(undefined,undefined,undefined,undefined,undefined,planner);
server.listen(0,'127.0.0.1');
await once(server,'listening');
try {
  const address=server.address();
  assert.ok(address && typeof address!=='string');
  const origin='http://127.0.0.1:'+address.port;
  const route=origin+'/api/v1/consultation/';
  for(const [locale,message,expectation] of [
    ['en','I need a website for my business',/Local AI suggestion .*visitor|Local AI suggestion .*customer/],
    ['es','Necesito una aplicación móvil',/Sugerencia de la IA local .*persona/],
    ['en','Can you help my clients book appointments online?',/Local AI suggestion .*slot|Local AI suggestion .*appointment/],
    ['en','Book a consultation',null],
    ['en','My download link expired',null],
    ['en','What time is my meeting?',null],
    ['es','No quiero reservar una cita',null],
    ['en','What does AppForge cost?',null],
  ] as const){
    const body={message,locale};
    const base=consult(body);
    const response=await request(route+'chat',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.context,base.context);
    assert.equal(data.action,base.action);
    if(expectation){
      assert.ok(data.reply.startsWith(base.reply+'\n\n'));
      assert.match(data.reply,expectation);
      console.log('CPU generation',locale,data.context,data.reply.slice(base.reply.length).trim());
    }else assert.deepEqual(data,base);
  }
  assert.equal((await request(route+'slots')).status,503);
  console.log('PASS SmolLM2 on CPU via real consultation HTTP, three generations and five unchanged responses');
} finally {
  server.close();
  server.closeAllConnections();
  globalThis.fetch=request;
}
