function positive(value,name){const n=Number(value);if(!Number.isFinite(n)||n<=0)throw new TypeError(`${name} must be greater than zero`);return n;}
function cleanText(value){return String(value??'').trim();}

export function normalizeMediaProject(input={}){
  const id=cleanText(input.id),title=cleanText(input.title);
  if(!id)throw new TypeError('Media project id is required');
  if(!title)throw new TypeError('Media project title is required');
  if(!Array.isArray(input.scenes)||!input.scenes.length)throw new TypeError('Media project scenes are required');
  const ids=new Set();
  const scenes=input.scenes.map((raw,index)=>{
    const sceneId=cleanText(raw?.id||`scene-${index+1}`);
    if(ids.has(sceneId))throw new TypeError(`Duplicate media scene id: ${sceneId}`);ids.add(sceneId);
    const duration=positive(raw.duration,`${sceneId}.duration`);
    const sceneTitle=cleanText(raw.title);
    if(!sceneTitle)throw new TypeError(`${sceneId}.title is required`);
    return {
      id:sceneId,
      duration,
      title:sceneTitle,
      body:cleanText(raw.body),
      narration:cleanText(raw.narration),
      bullets:Array.isArray(raw.bullets)?raw.bullets.map(cleanText).filter(Boolean):[],
      accent:cleanText(raw.accent||'#25f4ff'),
      visual:raw.visual&&typeof raw.visual==='object'?{...raw.visual}:{},
    };
  });
  return {
    version:1,
    id,
    title,
    subtitle:cleanText(input.subtitle),
    width:Math.round(positive(input.width??1920,'width')),
    height:Math.round(positive(input.height??1080,'height')),
    fps:Math.round(positive(input.fps??30,'fps')),
    background:cleanText(input.background||'#07101f'),
    brand:cleanText(input.brand||'TrillionAI Tech'),
    scenes,
  };
}

export function validateMediaProject(input){try{return{ok:true,project:normalizeMediaProject(input),errors:[]};}catch(error){return{ok:false,project:null,errors:[error instanceof Error?error.message:String(error)]};}}

export function projectDuration(project){return normalizeMediaProject(project).scenes.reduce((sum,scene)=>sum+scene.duration,0);}
