const vector3=(value,name)=>{
  if(!Array.isArray(value)||value.length!==3||value.some(v=>!Number.isFinite(Number(v)))) throw new TypeError(`${name} must be a numeric [x,y,z] vector`);
  return value.map(Number);
};

export function normalizeScene(input={}){
  const id=String(input.id||'').trim();
  const title=String(input.title||'').trim();
  if(!id) throw new TypeError('Scene id is required');
  if(!title) throw new TypeError('Scene title is required');
  if(!Array.isArray(input.objects)) throw new TypeError('Scene objects are required');
  const ids=new Set();
  const objects=input.objects.map((raw,index)=>{
    const objectId=String(raw?.id||'').trim();
    if(!objectId) throw new TypeError(`Object ${index} id is required`);
    if(ids.has(objectId)) throw new TypeError(`Duplicate object id: ${objectId}`);
    ids.add(objectId);
    const label=String(raw.label||objectId).trim();
    const description=String(raw.description||'').trim();
    return {
      id:objectId,
      label,
      description,
      tutorContext:String(raw.tutorContext||description||label).trim(),
      position:vector3(raw.position??[0,0,0],`${objectId}.position`),
      size:vector3(raw.size??[1,1,1],`${objectId}.size`).map(v=>Math.max(0.05,v)),
      color:String(raw.color||'#4f8cff'),
      moduleIndex:Number.isInteger(raw.moduleIndex)?raw.moduleIndex:undefined,
      metadata:raw.metadata&&typeof raw.metadata==='object'?{...raw.metadata}:{},
    };
  });
  return {
    version:1,
    id,
    title,
    description:String(input.description||'').trim(),
    spawn:vector3(input.spawn??[0,1.6,7],'scene.spawn'),
    background:String(input.background||'#07111f'),
    objects,
  };
}

export function validateScene(input){
  try{return {ok:true,scene:normalizeScene(input),errors:[]};}
  catch(error){return {ok:false,scene:null,errors:[error instanceof Error?error.message:String(error)]};}
}
