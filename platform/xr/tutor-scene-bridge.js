export function createTutorSceneBridge({scene,tutor,onSelection=()=>{}}={}){
  if(!scene||!Array.isArray(scene.objects)) throw new TypeError('Scene is required');
  if(!tutor||typeof tutor.setXRContext!=='function') throw new TypeError('Tutor controller with setXRContext() is required');
  const byId=new Map(scene.objects.map(object=>[object.id,object]));
  let selected=null;

  function apply(object){
    selected=object||null;
    if(!object){
      tutor.setXRContext(null);
      onSelection(null);
      return null;
    }
    const context={
      sceneId:scene.id,
      sceneTitle:scene.title,
      objectId:object.id,
      objectLabel:object.label,
      moduleIndex:object.moduleIndex,
      context:object.tutorContext||object.description||object.label,
    };
    tutor.setXRContext(context);
    onSelection(object);
    return object;
  }

  return {
    select(id){
      const object=byId.get(String(id||''));
      if(!object) throw new Error(`Unknown XR object: ${id}`);
      return apply(object);
    },
    clear(){return apply(null);},
    getSelected(){return selected;},
    getScene(){return scene;},
  };
}
