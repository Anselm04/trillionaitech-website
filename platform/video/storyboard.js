import { normalizeMediaProject } from './media-schema.js';

export function compileStoryboard(input){
  const project=normalizeMediaProject(input);
  let cursor=0;
  const scenes=project.scenes.map((scene,index)=>{
    const start=cursor,end=start+scene.duration;cursor=end;
    return {...scene,index,start,end,progressStart:index/project.scenes.length,progressEnd:(index+1)/project.scenes.length};
  });
  return {...project,duration:cursor,scenes};
}

export function verticalDerivative(project){
  const normalized=normalizeMediaProject(project);
  return {...normalized,id:`${normalized.id}-vertical`,width:1080,height:1920};
}
