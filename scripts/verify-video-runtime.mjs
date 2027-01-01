import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT=process.cwd();
const VIDEO_ROOT=path.join(ROOT,'build','course-videos','ai-business-starter');
const MANIFEST_PATH=path.join(VIDEO_ROOT,'manifest.json');
const PREFIX='/courses/video/ai-business-starter/';

function fail(message,details={}){
  const evidence={schema:'trillionai-video-runtime-verification-v1',passed:false,message,...details};
  console.error(JSON.stringify(evidence));
  process.exit(1);
}
function run(command,args){
  const result=spawnSync(command,args,{cwd:ROOT,encoding:'utf8',maxBuffer:16*1024*1024});
  if(result.error||result.status!==0)fail(`${command} failed`,{stderr:String(result.stderr||result.error?.message||'').slice(-4000)});
  return String(result.stdout||'');
}
function localFrom(value){
  if(typeof value!=='string'||!value.startsWith(PREFIX)||value.includes('..'))fail('Invalid video manifest path',{value});
  return path.join(VIDEO_ROOT,...value.slice(PREFIX.length).split('/'));
}
function probe(file){
  const output=run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_name,width,height','-of','json',file]);
  try{return JSON.parse(output);}catch(_){fail('ffprobe returned invalid JSON',{file});}
}
function requireFile(file,minBytes=1){
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()||fs.statSync(file).size<minBytes)fail('Required video customer asset missing',{file,minBytes});
}

run('ffprobe',['-version']);
requireFile(MANIFEST_PATH);
let manifest;
try{manifest=JSON.parse(fs.readFileSync(MANIFEST_PATH,'utf8'));}catch(_){fail('Video manifest is invalid JSON');}
if(manifest?.renderMode!=='trillionai-motion-graphics-v1')fail('Unexpected video render mode',{actual:manifest?.renderMode});
if(manifest?.narrationEngine!=='trillionai-local-kitten')fail('Unexpected narration engine',{actual:manifest?.narrationEngine});
if(!Array.isArray(manifest?.videos)||manifest.videos.length!==8)fail('Expected exactly eight module video projects',{count:manifest?.videos?.length});

const results=[];
for(const item of manifest.videos){
  for(const variantName of ['lesson','short']){
    const variant=item?.[variantName];
    const mp4=localFrom(variant?.src),vtt=localFrom(variant?.captions),srt=localFrom(variant?.srt),transcript=localFrom(variant?.transcript);
    requireFile(mp4,1024);requireFile(vtt);requireFile(srt);requireFile(transcript);
    const data=probe(mp4),streams=Array.isArray(data.streams)?data.streams:[];
    const video=streams.find(stream=>stream.codec_type==='video');
    const audio=streams.find(stream=>stream.codec_type==='audio');
    if(video?.codec_name!=='h264')fail('Rendered video is not H.264',{id:item.id,variant:variantName,codec:video?.codec_name});
    if(audio?.codec_name!=='aac')fail('Rendered narration track is not AAC',{id:item.id,variant:variantName,codec:audio?.codec_name});
    const expected=variantName==='lesson'?[1920,1080]:[1080,1920];
    if(Number(video.width)!==expected[0]||Number(video.height)!==expected[1])fail('Rendered video dimensions are invalid',{id:item.id,variant:variantName,width:video.width,height:video.height,expected});
    const duration=Number(data?.format?.duration||0),expectedDuration=Number(item.duration||0);
    if(!Number.isFinite(duration)||duration<=1)fail('Rendered video duration is invalid',{id:item.id,variant:variantName,duration});
    if(Number.isFinite(expectedDuration)&&expectedDuration>0&&Math.abs(duration-expectedDuration)>0.75)fail('Rendered video duration drift exceeds tolerance',{id:item.id,variant:variantName,duration,expectedDuration});
    const vttText=fs.readFileSync(vtt,'utf8'),srtText=fs.readFileSync(srt,'utf8'),transcriptText=fs.readFileSync(transcript,'utf8');
    if(!vttText.startsWith('WEBVTT'))fail('Caption file is not WebVTT',{id:item.id,variant:variantName});
    if(!/\d{2}:\d{2}:\d{2},\d{3}\s+-->\s+\d{2}:\d{2}:\d{2},\d{3}/.test(srtText))fail('SRT caption timing is missing',{id:item.id,variant:variantName});
    if(transcriptText.trim().length<20)fail('Transcript is unexpectedly empty',{id:item.id,variant:variantName});
    results.push({id:item.id,variant:variantName,videoCodec:'h264',audioCodec:'aac',width:Number(video.width),height:Number(video.height),duration});
  }
}

if(results.length!==16)fail('Expected 16 qualified rendered videos',{count:results.length});
console.log(JSON.stringify({schema:'trillionai-video-runtime-verification-v1',passed:true,renderMode:manifest.renderMode,narrationEngine:manifest.narrationEngine,videos:results.length,results},null,2));
