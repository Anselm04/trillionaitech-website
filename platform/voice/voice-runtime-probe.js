import { prepareSelfHostedVoiceRuntime } from './voice-runtime-bootstrap.js';

export const VOICE_RUNTIME_PROBE_SCHEMA='trillionai-voice-runtime-probe-v1';
export const VOICE_PROBE_PHRASE='trillion ai voice check seven four';

function normalize(value){return String(value||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function phraseMatched(value){const words=new Set(normalize(value).split(/\s+/).filter(Boolean));return ['trillion','ai','voice','check','seven','four'].every(word=>words.has(word));}
function delay(ms){return new Promise(resolve=>setTimeout(resolve,ms));}

export async function runVoiceDeviceProbe({runtimeFactory=prepareSelfHostedVoiceRuntime,mediaDevices=globalThis.navigator?.mediaDevices,bargeInDelayMs=600,recognitionTimeoutMs=20000,onStatus=()=>{}}={}){
  const startedAt=new Date().toISOString();
  const started=Date.now();
  const result={schema:VOICE_RUNTIME_PROBE_SCHEMA,startedAt,passed:false,manifest:null,tts:null,bargeIn:false,microphone:false,transcript:'',durationMs:0,error:null};
  let runtime=null,tts=null,stt=null,stream=null;
  try{
    runtime=await runtimeFactory();
    if(!runtime)throw new Error('Self-hosted voice runtime is unavailable');
    result.manifest={
      engine:runtime.manifest?.engine||null,
      version:runtime.manifest?.version||null,
      engineCommit:runtime.manifest?.engineCommit||null,
      asrModelRepository:runtime.manifest?.asrModelRepository||null,
      asrModelRevision:runtime.manifest?.asrModelRevision||null,
      ttsModelRepository:runtime.manifest?.ttsModelRepository||null,
      ttsModelRevision:runtime.manifest?.ttsModelRevision||null,
      selfHosted:runtime.manifest?.selfHosted===true,
    };
    if(result.manifest.selfHosted!==true||result.manifest.engine!=='sherpa-onnx')throw new Error('Voice manifest is not the self-hosted Sherpa package');

    onStatus('Preparing local speech synthesis…');
    tts=await runtime.ttsFactory();
    await tts.prepare();
    const audio=await tts.synthesize('Trillion AI local voice qualification is running.');
    if(!(audio?.samples instanceof Float32Array)||audio.samples.length<100||!Number(audio.sampleRate))throw new Error('Local TTS did not generate usable PCM audio');
    result.tts={samples:audio.samples.length,sampleRate:Number(audio.sampleRate)};

    onStatus('Playing local TTS and testing interruption…');
    const playback=runtime.audioOutput.play(audio);
    await delay(bargeInDelayMs);
    await runtime.audioOutput.stop();
    await Promise.race([playback,delay(2000).then(()=>{throw new Error('Audio output did not stop after barge-in');})]);
    result.bargeIn=true;

    if(!mediaDevices?.getUserMedia)throw new Error('Microphone capture is unavailable');
    onStatus(`Say: “${VOICE_PROBE_PHRASE}”`);
    stream=await mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    result.microphone=true;
    stt=await runtime.sttFactory();
    await stt.prepare();
    let finalText='';
    let resolveFinal,rejectFinal;
    const finalPromise=new Promise((resolve,reject)=>{resolveFinal=resolve;rejectFinal=reject;});
    const timer=setTimeout(()=>rejectFinal(new Error('Timed out waiting for local ASR result')),recognitionTimeoutMs);
    await stt.start(stream,{onPartial:text=>onStatus(`Listening: ${text||'…'}`),onFinal:text=>{finalText=String(text||'');if(phraseMatched(finalText))resolveFinal(finalText);},onError:error=>rejectFinal(error)});
    try{await finalPromise;}finally{clearTimeout(timer);await stt.stop();}
    result.transcript=finalText;
    if(!phraseMatched(finalText))throw new Error(`Local ASR did not recognize the qualification phrase: ${finalText||'(empty)'}`);
    result.passed=true;
  }catch(error){result.error=error instanceof Error?error.message:String(error);}
  finally{
    result.durationMs=Date.now()-started;
    try{await stt?.dispose?.();}catch(_){}
    try{await tts?.dispose?.();}catch(_){}
    try{await runtime?.audioOutput?.dispose?.();}catch(_){}
    try{for(const track of stream?.getTracks?.()||[])track.stop();}catch(_){}
  }
  return result;
}

export async function runVoiceProbeIntoDocument(doc=globalThis.document){
  const button=doc?.getElementById('voice-probe-start');
  const status=doc?.getElementById('voice-probe-status');
  const output=doc?.getElementById('voice-probe-output');
  if(!button||!status||!output)throw new Error('Voice probe document is incomplete');
  button.disabled=true;
  const result=await runVoiceDeviceProbe({onStatus:text=>{status.textContent=text;}});
  doc.documentElement.dataset.voiceRuntimeProbe=result.passed?'pass':'fail';
  status.textContent=result.passed?'PASS — local TTS, interruption, microphone and Sherpa ASR all worked.':`FAIL — ${result.error||'unknown error'}`;
  output.textContent=JSON.stringify(result,null,2);
  button.disabled=false;
  return result;
}
