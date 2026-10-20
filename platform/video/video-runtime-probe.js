export const VIDEO_RUNTIME_PROBE_SCHEMA='trillionai-video-runtime-probe-v1';
const MANIFEST_URL='/courses/video/ai-business-starter/manifest.json';

function waitEvent(target,name,timeoutMs=30000){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(new Error(`Timed out waiting for ${name}`)),timeoutMs);const onEvent=()=>finish();const onError=()=>finish(new Error(`Media error while waiting for ${name}`));function finish(error){clearTimeout(timer);target.removeEventListener(name,onEvent);target.removeEventListener('error',onError);error?reject(error):resolve();}target.addEventListener(name,onEvent,{once:true});target.addEventListener('error',onError,{once:true});});}

async function decodeFrame(src,{expectedWidth,expectedHeight,documentImpl=globalThis.document}={}){
  const video=documentImpl.createElement('video');
  video.muted=true;video.playsInline=true;video.preload='auto';video.src=src;
  await waitEvent(video,'loadedmetadata');
  if(Number(video.videoWidth)!==expectedWidth||Number(video.videoHeight)!==expectedHeight)throw new Error(`Unexpected playback dimensions ${video.videoWidth}x${video.videoHeight} for ${src}`);
  if(!Number.isFinite(Number(video.duration))||Number(video.duration)<=1)throw new Error(`Invalid browser media duration for ${src}`);
  await video.play();
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error(`Timed out waiting for decoded video frame: ${src}`)),15000);
    if(typeof video.requestVideoFrameCallback==='function')video.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve();});
    else waitEvent(video,'timeupdate',15000).then(()=>{clearTimeout(timer);resolve();},reject);
  });
  video.pause();
  video.removeAttribute('src');video.load();
  return {src,width:expectedWidth,height:expectedHeight,duration:Number(video.duration)||null,decodedFrame:true};
}

export async function runVideoRuntimeProbe({fetchImpl=globalThis.fetch,documentImpl=globalThis.document}={}){
  const startedAt=new Date().toISOString();
  const started=Date.now();
  const result={schema:VIDEO_RUNTIME_PROBE_SCHEMA,startedAt,passed:false,manifest:null,lesson:null,short:null,captions:false,transcript:false,durationMs:0,error:null};
  try{
    if(typeof fetchImpl!=='function'||!documentImpl?.createElement)throw new Error('Browser media APIs are unavailable');
    const response=await fetchImpl(MANIFEST_URL,{credentials:'same-origin',cache:'no-store'});
    if(!response?.ok)throw new Error(`Protected video manifest failed with ${response?.status}`);
    const manifest=await response.json();
    if(manifest?.renderMode!=='trillionai-motion-graphics-v1'||manifest?.narrationEngine!=='trillionai-local-kitten'||!Array.isArray(manifest?.videos)||manifest.videos.length!==8)throw new Error('Video manifest is not the qualified TrillionAI package');
    result.manifest={renderMode:manifest.renderMode,narrationEngine:manifest.narrationEngine,videos:manifest.videos.length};
    const first=manifest.videos[0];
    if(!first?.lesson?.src||!first?.short?.src)throw new Error('First video project is incomplete');
    result.lesson=await decodeFrame(first.lesson.src,{expectedWidth:1920,expectedHeight:1080,documentImpl});
    result.short=await decodeFrame(first.short.src,{expectedWidth:1080,expectedHeight:1920,documentImpl});
    const captions=await fetchImpl(first.lesson.captions,{credentials:'same-origin',cache:'no-store'});
    result.captions=Boolean(captions?.ok&&(await captions.text()).trim());
    const transcript=await fetchImpl(first.lesson.transcript,{credentials:'same-origin',cache:'no-store'});
    result.transcript=Boolean(transcript?.ok&&(await transcript.text()).trim());
    if(!result.captions||!result.transcript)throw new Error('Protected video captions or transcript did not load');
    result.passed=true;
  }catch(error){result.error=error instanceof Error?error.message:String(error);}
  finally{result.durationMs=Date.now()-started;}
  return result;
}

export async function runVideoProbeIntoDocument(doc=globalThis.document){
  const status=doc?.getElementById('video-probe-status');const output=doc?.getElementById('video-probe-output');
  if(!status||!output)throw new Error('Video probe document is incomplete');
  const result=await runVideoRuntimeProbe({documentImpl:doc});
  doc.documentElement.dataset.videoRuntimeProbe=result.passed?'pass':'fail';
  status.textContent=result.passed?'PASS — protected lesson and short both decoded a real browser frame.':`FAIL — ${result.error||'unknown error'}`;
  output.textContent=JSON.stringify(result,null,2);return result;
}
