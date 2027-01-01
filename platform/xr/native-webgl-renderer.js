function multiply(a,b){
  const out=new Float32Array(16);
  for(let r=0;r<4;r++) for(let c=0;c<4;c++){
    out[c*4+r]=a[0*4+r]*b[c*4+0]+a[1*4+r]*b[c*4+1]+a[2*4+r]*b[c*4+2]+a[3*4+r]*b[c*4+3];
  }
  return out;
}

function perspective(fov,aspect,near,far){
  const f=1/Math.tan(fov/2), nf=1/(near-far);
  return new Float32Array([f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,(2*far*near)*nf,0]);
}

function normalize(v){const n=Math.hypot(...v)||1;return v.map(x=>x/n);}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function lookAt(eye,center,up=[0,1,0]){
  const z=normalize([eye[0]-center[0],eye[1]-center[1],eye[2]-center[2]]);
  const x=normalize(cross(up,z)); const y=cross(z,x);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function modelMatrix(position,size){return new Float32Array([size[0],0,0,0,0,size[1],0,0,0,0,size[2],0,position[0],position[1],position[2],1]);}
function transformPoint(m,p){
  const x=p[0],y=p[1],z=p[2];
  return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14],m[3]*x+m[7]*y+m[11]*z+m[15]];
}
function color(hex,selected=false){
  const clean=String(hex||'#4f8cff').replace('#','');
  const n=parseInt(clean.length===3?clean.split('').map(x=>x+x).join(''):clean,16);
  const rgb=[((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255];
  return selected?rgb.map(v=>Math.min(1,v*1.35+0.1)):rgb;
}
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)||'XR shader compile failed');return s;}
function program(gl){
  const p=gl.createProgram();
  gl.attachShader(p,shader(gl,gl.VERTEX_SHADER,'#version 300 es\nin vec3 aPosition; uniform mat4 uMVP; void main(){gl_Position=uMVP*vec4(aPosition,1.0);}'));
  gl.attachShader(p,shader(gl,gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float; uniform vec3 uColor; out vec4 outColor; void main(){outColor=vec4(uColor,1.0);}'));
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)||'XR shader link failed'); return p;
}

const VERTICES=new Float32Array([-0.5,-0.5,-0.5, 0.5,-0.5,-0.5, 0.5,0.5,-0.5, -0.5,0.5,-0.5, -0.5,-0.5,0.5, 0.5,-0.5,0.5, 0.5,0.5,0.5, -0.5,0.5,0.5]);
const INDICES=new Uint16Array([0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,3,2,6,3,6,7,1,5,6,1,6,2,0,3,7,0,7,4]);

export function createNativeWebGLRenderer({canvas,scene,onSelect=()=>{},reducedMotion=false}={}){
  if(!canvas?.getContext) throw new TypeError('XR canvas is required');
  if(!scene?.objects) throw new TypeError('TrillionScene is required');
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false,xrCompatible:true});
  if(!gl) throw new Error('WebGL2 is unavailable');
  const prog=program(gl); const posLoc=gl.getAttribLocation(prog,'aPosition'); const mvpLoc=gl.getUniformLocation(prog,'uMVP'); const colorLoc=gl.getUniformLocation(prog,'uColor');
  const vb=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bufferData(gl.ARRAY_BUFFER,VERTICES,gl.STATIC_DRAW);
  const ib=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,INDICES,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(posLoc); gl.vertexAttribPointer(posLoc,3,gl.FLOAT,false,0,0);
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);

  let selectedId=null, running=false, raf=0, yaw=0, pitch=-0.18, distance=11, drag=null;
  const center=[0,0.8,-1.5];

  function camera(){return [center[0]+Math.sin(yaw)*Math.cos(pitch)*distance,center[1]+Math.sin(pitch)*distance,center[2]+Math.cos(yaw)*Math.cos(pitch)*distance];}
  function resize(){const dpr=Math.min(2,globalThis.devicePixelRatio||1);const w=Math.max(1,Math.floor((canvas.clientWidth||canvas.width||800)*dpr));const h=Math.max(1,Math.floor((canvas.clientHeight||canvas.height||450)*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}gl.viewport(0,0,w,h);}
  function renderWithMatrices(projection,view,viewport){
    if(viewport) gl.viewport(viewport.x,viewport.y,viewport.width,viewport.height);
    gl.clearColor(0.025,0.067,0.12,1); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER,vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
    for(const object of scene.objects){const mvp=multiply(projection,multiply(view,modelMatrix(object.position,object.size)));gl.uniformMatrix4fv(mvpLoc,false,mvp);gl.uniform3fv(colorLoc,color(object.color,object.id===selectedId));gl.drawElements(gl.TRIANGLES,INDICES.length,gl.UNSIGNED_SHORT,0);}
  }
  function render(){resize();const projection=perspective(Math.PI/3,canvas.width/canvas.height,0.1,100);const view=lookAt(camera(),center);renderWithMatrices(projection,view);return {projection,view};}
  function frame(){if(!running)return;render();raf=requestAnimationFrame(frame);}
  function start(){if(running)return;running=true;frame();}
  function stop(){running=false;if(raf)cancelAnimationFrame(raf);raf=0;}
  function focus(id){selectedId=scene.objects.some(o=>o.id===id)?id:null;if(!running)render();}
  function pick(clientX,clientY){
    resize();const projection=perspective(Math.PI/3,canvas.width/canvas.height,0.1,100);const view=lookAt(camera(),center);const vp=multiply(projection,view);const rect=canvas.getBoundingClientRect?.()||{left:0,top:0,width:canvas.clientWidth||canvas.width,height:canvas.clientHeight||canvas.height};
    let best=null;
    for(const object of scene.objects){const clip=transformPoint(vp,object.position);if(clip[3]<=0)continue;const nx=clip[0]/clip[3],ny=clip[1]/clip[3];const sx=rect.left+(nx+1)*0.5*rect.width,sy=rect.top+(1-ny)*0.5*rect.height;const d=Math.hypot(clientX-sx,clientY-sy);if(d<70&&(!best||d<best.d))best={d,object};}
    if(best){selectedId=best.object.id;onSelect(best.object);if(!running)render();return best.object;}return null;
  }

  const down=e=>{drag={x:e.clientX,y:e.clientY,moved:false};};
  const move=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(!reducedMotion){yaw-=dx*0.006;pitch=Math.max(-1.15,Math.min(0.75,pitch-dy*0.005));}drag.x=e.clientX;drag.y=e.clientY;};
  const up=e=>{if(drag&&!drag.moved)pick(e.clientX,e.clientY);drag=null;};
  const wheel=e=>{e.preventDefault?.();distance=Math.max(5,Math.min(24,distance+(Math.sign(e.deltaY)||0)));};
  canvas.addEventListener?.('pointerdown',down);canvas.addEventListener?.('pointermove',move);canvas.addEventListener?.('pointerup',up);canvas.addEventListener?.('pointercancel',()=>{drag=null;});canvas.addEventListener?.('wheel',wheel,{passive:false});

  return {gl,start,stop,resize,render,renderWithMatrices,focus,pick,getSelectedId:()=>selectedId,dispose(){stop();canvas.removeEventListener?.('pointerdown',down);canvas.removeEventListener?.('pointermove',move);canvas.removeEventListener?.('pointerup',up);canvas.removeEventListener?.('wheel',wheel);gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteProgram(prog);}};
}

export const mat4={multiply,perspective,lookAt};
