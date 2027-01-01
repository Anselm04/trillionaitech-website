// The language model can propose a test for a project. It cannot change
// the answer's routing, contact details, consent, prices or availability.
import { bookingFeature } from './consultant.ts';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { dirname, basename, join, sep } from 'node:path';

type Pair = readonly [string,string];
type Options = readonly Pair[];
type Plan = readonly Options[];
type Generate = (topic:string, groups:Plan)=>Promise<string>;
type Response = {context:string; action:'none'|'human'|'book'; reply:string};
export type Planner = (answer:Response, question:{message:string;locale:'en'|'es'})=>Promise<Response>;

const workflows: Record<string, Options> = {
  'website-development': [
    ['a visitor requesting a quote','un visitante que pide un presupuesto'],
    ['a customer finding a service on a phone','un cliente que busca un servicio en el móvil'],
  ],
  'website-redesign': [
    ['an old bookmark opening the right page','un marcador antiguo que abre la página correcta'],
    ['a returning visitor using the new menu','un visitante habitual que usa el nuevo menú'],
  ],
  'mobile-apps': [
    ['a user saving a draft offline','una persona que guarda un borrador sin conexión'],
    ['a user resuming work after closing the app','una persona que continúa su trabajo al volver a abrir la aplicación'],
  ],
  'custom-software': [
    ['a job moving between two team members','una tarea que pasa de una persona a otra'],
    ['a customer correcting a submitted request','un cliente que corrige una solicitud enviada'],
  ],
  'game-development': [
    ['a player retrying the first level','un jugador que vuelve a intentar el primer nivel'],
    ['a player resuming a saved game','un jugador que reanuda una partida guardada'],
  ],
  'business-automation': [
    ['a repeated request arriving twice','una solicitud que llega por duplicado'],
    ['a staff member reviewing an exception','una persona del equipo que revisa una excepción'],
  ],
  'service-marketing': [
    ['a subscriber opting out','un suscriptor que se da de baja'],
    ['a reader following a campaign link','un lector que abre el enlace de una campaña'],
  ],
  'security-review': [
    ['a team member leaving a project','un integrante que abandona un proyecto'],
    ['a user recovering access to a test account','un usuario que recupera el acceso a una cuenta de prueba'],
  ],
};
const diary:Options=[
  ['two customers requesting the last slot','dos clientes que solicitan la última hora disponible'],
  ['a customer moving an appointment','un cliente que cambia la hora de su cita'],
];
const openers:Options=[
  ['Start by testing','Empieza por probar el caso de'],
  ['Walk through the case of','Revisa el caso de'],
  ['Try simulating','Simula el caso de'],
];
const checks:Options=[
  ['. What should happen if the connection drops?', '. ¿Qué debería pasar si se pierde la conexión?'],
  ['. What would show that it worked?', '. ¿Qué indicaría que ha funcionado?'],
  ['. Which step needs a person to approve it?', '. ¿Qué paso requiere la aprobación de una persona?'],
];
function brief(context:string, message:string):[string,Plan] {
  const booking = bookingFeature(message)===context;
  return [booking ? 'appointment management for '+context : context, [openers,booking ? diary : workflows[context],checks]];
}

// Match complete generations again at the boundary. A malformed result,
// unavailable CPU or slow model leaves the reviewed response intact.
export function createPlanner(generate:Generate, timeout=4500):Planner {
  let busy=false;
  return async (answer,question)=>{
    if (busy || answer.action!=='none' || !Object.hasOwn(workflows,answer.context)
        || /@trillionaitech\.com/.test(answer.reply)) return answer;
    const [topic,plan]=brief(answer.context,question.message);
    busy=true;
    const started=performance.now();
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      const inference=Promise.resolve().then(()=>generate(topic,plan)).finally(()=>{ busy=false; });
      const sentence=await Promise.race([inference,new Promise<null>(resolve=>{
        timer=setTimeout(()=>resolve(null),timeout);
      })]);
      if (!sentence || performance.now()-started>=timeout) return answer;
      const spanish=question.locale==='es';
      for(const a of plan[0]) for(const b of plan[1]) for(const c of plan[2]) {
        if(sentence!==a[0]+' '+b[0]+c[0]) continue;
        const line=spanish ? a[1]+' '+b[1]+c[1] : sentence;
        const label=spanish ? 'Sugerencia de la IA local' : 'Local AI suggestion';
        return {...answer, reply:answer.reply+'\n\n'+label+' — '+line};
      }
    } catch { /* No visitor or runtime details in the response or logs. */ }
    finally { clearTimeout(timer); }
    return answer;
  };
}

export const modelSha='ecc1a19eece6494e2963cf74f78ace35916e8d0b803168ddd41db00979f18e39';
export async function loadPlanner(path:string, webRoot:string):Promise<Planner> {
  const dir=await realpath(path), web=await realpath(webRoot);
  if(dir===web || dir.startsWith(web+sep) || web.startsWith(dir+sep)) throw Error('Model directory must be private');
  const digest=createHash('sha256');
  for await (const chunk of createReadStream(join(dir,'onnx/model_quantized.onnx'))) digest.update(chunk);
  if(digest.digest('hex')!==modelSha) throw Error('Unverified planning model');

  const {AutoTokenizer,AutoModelForCausalLM,LogitsProcessorList,env}=await import('@huggingface/transformers');
  env.allowRemoteModels=false;
  env.allowLocalModels=true;
  env.useFSCache=false;
  env.localModelPath=dirname(dir)+sep;
  const name=basename(dir);
  const tokenizer=await AutoTokenizer.from_pretrained(name,{local_files_only:true});
  const model=await AutoModelForCausalLM.from_pretrained(name,{
    local_files_only:true, dtype:'q8', device:'cpu',
    session_options:{intraOpNumThreads:2,interOpNumThreads:1},
  });
  return createPlanner(async (topic,plan)=>{
    // Only a fixed vocabulary of topics reaches the model. Never transmit or
    // echo the raw transcript. Constrain each token to a valid continuation.
    const prompt=tokenizer.apply_chat_template([
      {role:'system',content:'Propose a practical software test and ask one follow-up question.'},
      {role:'user',content:'Suggest a scenario for '+topic.replaceAll('-',' ')+'.'},
    ],{tokenize:false,add_generation_prompt:true});
    const inputs=tokenizer(prompt);
    const start=inputs.input_ids.data.length;
    const choices=new Map<string,string>();
    let paths:number[][]=[];
    for(const a of plan[0]) for(const b of plan[1]) for(const c of plan[2]){
      const sentence=a[0]+' '+b[0]+c[0];
      const ids=tokenizer.encode(sentence,{add_special_tokens:false}).map(Number);
      choices.set(ids.join(','),sentence);
      paths.push(ids);
    }
    const max=Math.max(...paths.map(p=>p.length));
    const processors=new LogitsProcessorList();
    processors.push((tokens:bigint[][],scores:{data:Float32Array})=>{
      const generated=tokens[0].slice(start).map(Number);
      const i=generated.length;
      if(i) paths=paths.filter(p=>p[i-1]===generated[i-1]);
      if(!paths.length) throw Error('Unexpected token');
      const allowed=new Map<number,number>();
      for(const p of paths){
        const id=p[i] ?? tokenizer.eos_token_id;
        const score=scores.data[id];
        if(!Number.isFinite(score)) throw Error('Invalid prediction');
        allowed.set(id,score);
      }
      scores.data.fill(-Infinity);
      for(const [id,score] of allowed)scores.data[id]=score;
      return scores;
    });
    const output=await model.generate({...inputs,do_sample:false,max_new_tokens:max+1,
      eos_token_id:tokenizer.eos_token_id, logits_processor:processors});
    const ids=output.tolist()[0].slice(start).map(Number);
    if(ids.at(-1)===tokenizer.eos_token_id) ids.pop();
    return choices.get(ids.join(',')) ?? '';
  });
}
