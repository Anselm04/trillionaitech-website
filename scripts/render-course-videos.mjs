import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { STARTER_VIDEO_PROJECTS } from '../courses/video/ai-business-starter-video-projects.js';
import { compileStoryboard, verticalDerivative } from '../platform/video/storyboard.js';
import { renderSceneSVG } from '../platform/video/svg-frame-renderer.js';
import { buildCaptionCues, toWebVTT, toSRT, buildTranscript } from '../platform/video/captions.js';
import { createFFmpegEncoder } from '../platform/video/ffmpeg-encoder.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUT=path.join(ROOT,'build','course-videos','ai-business-starter');
const TTS_MODEL_DIR=process.env.TRILLIONAI_TTS_MODEL_DIR?path.resolve(process.env.TRILLIONAI_TTS_MODEL_DIR):'';
const encoder=createFFmpegEncoder({binary:'ffmpeg'});
const MOTION_FPS=4;

function run(command,args,{capture=false}={}){
  const result=spawnSync(command,args,{cwd:ROOT,encoding:'utf8',stdio:capture?'pipe':'inherit'});
  if(result.error)throw result.error;
  if(result.status!==0)throw new Error(`${command} failed with exit ${result.status}${result.stderr?`\n${result.stderr}`:''}`);
  return result.stdout||'';
}
function requireTool(command){run(command,['--version'],{capture:true});}
function mkdir(dir){fs.mkdirSync(dir,{recursive:true});}
function concatEscape(value){return String(value).replace(/'/g,"'\\''");}
function withNarration(project){return {...project,scenes:project.scenes.map(scene=>({...scene,narration:String(scene.narration||scene.body||scene.title).trim()}))};}

function writeAccessibility(project,dir){
  const cues=buildCaptionCues(project.scenes);
  fs.writeFileSync(path.join(dir,'captions.vtt'),toWebVTT(cues));
  fs.writeFileSync(path.join(dir,'captions.srt'),toSRT(cues));
  fs.writeFileSync(path.join(dir,'transcript.txt'),buildTranscript(cues));
  return cues;
}

function renderNarration(project,baseDir){
  if(!TTS_MODEL_DIR)throw new Error('TRILLIONAI_TTS_MODEL_DIR is required to render real local narration');
  if(!fs.existsSync(TTS_MODEL_DIR))throw new Error(`Local narration model directory not found: ${TTS_MODEL_DIR}`);
  const narrationDir=path.join(baseDir,'narration');
  const rawDir=path.join(narrationDir,'raw');
  const normalizedDir=path.join(narrationDir,'normalized');
  fs.rmSync(narrationDir,{recursive:true,force:true});mkdir(rawDir);mkdir(normalizedDir);
  const inputPath=path.join(narrationDir,'input.json');
  fs.writeFileSync(inputPath,JSON.stringify(project.scenes.map(scene=>({text:scene.narration})),null,2));
  run('python3',['scripts/render-local-narration.py','--model-dir',TTS_MODEL_DIR,'--input-json',inputPath,'--output-dir',rawDir,'--speaker-id','0','--speed','1.0']);
  const generated=JSON.parse(fs.readFileSync(path.join(rawDir,'manifest.json'),'utf8'));
  if(!Array.isArray(generated.items)||generated.items.length!==project.scenes.length)throw new Error(`Narration renderer returned wrong scene count for ${project.id}`);
  const normalized=[];
  generated.items.forEach((item,index)=>{
    const scene=project.scenes[index];
    const spokenDuration=Number(item.duration||0);
    if(!Number.isFinite(spokenDuration)||spokenDuration<=0)throw new Error(`Narration duration missing for ${project.id} scene ${index+1}`);
    if(spokenDuration>scene.duration-.15)throw new Error(`Narration is too long for ${project.id} scene ${index+1}: ${spokenDuration.toFixed(2)}s > ${(scene.duration-.15).toFixed(2)}s. Shorten the narration instead of truncating speech.`);
    const source=path.join(rawDir,item.file);
    const output=path.join(normalizedDir,`scene-${String(index+1).padStart(2,'0')}.wav`);
    run('ffmpeg',['-y','-i',source,'-af','apad','-t',String(scene.duration),'-ar','24000','-ac','1','-c:a','pcm_s16le',output]);
    normalized.push(output);
  });
  const concatPath=path.join(narrationDir,'segments.txt');
  fs.writeFileSync(concatPath,normalized.map(file=>`file '${concatEscape(path.resolve(file))}'`).join('\n')+'\n');
  const narrationFile=path.join(narrationDir,'narration.wav');
  run('ffmpeg',['-y','-f','concat','-safe','0','-i',concatPath,'-c:a','pcm_s16le','-ar','24000','-ac','1',narrationFile]);
  const expected=project.scenes.reduce((sum,scene)=>sum+scene.duration,0);
  const actual=Number(probe(narrationFile)?.format?.duration||0);
  if(Math.abs(actual-expected)>.2)throw new Error(`Narration timeline mismatch for ${project.id}: expected ${expected}s, got ${actual}s`);
  return narrationFile;
}

function rasterize(project,dir){
  const framesDir=path.join(dir,'frames');
  fs.rmSync(framesDir,{recursive:true,force:true});
  mkdir(framesDir);
  const files=[];
  project.scenes.forEach((scene,index)=>{
    const frameCount=Math.max(2,Math.round(scene.duration*MOTION_FPS));
    const frameDuration=scene.duration/frameCount;
    for(let frameIndex=0;frameIndex<frameCount;frameIndex++){
      const progress=frameCount===1?1:frameIndex/(frameCount-1);
      const stem=`scene-${String(index+1).padStart(2,'0')}-frame-${String(frameIndex+1).padStart(3,'0')}`;
      const svg=path.join(framesDir,`${stem}.svg`),png=path.join(framesDir,`${stem}.png`);
      fs.writeFileSync(svg,renderSceneSVG({project,scene,index,width:project.width,height:project.height,progress}));
      run('rsvg-convert',['-w',String(project.width),'-h',String(project.height),'-o',png,svg]);
      files.push({png,duration:frameDuration});
    }
  });
  return files;
}

function writeConcat(files,dir){
  const concat=path.join(dir,'motion-frames.txt');
  const lines=[];
  for(const item of files){lines.push(`file '${concatEscape(path.resolve(item.png))}'`);lines.push(`duration ${item.duration.toFixed(6)}`);}
  lines.push(`file '${concatEscape(path.resolve(files.at(-1).png))}'`);
  fs.writeFileSync(concat,lines.join('\n')+'\n');
  return concat;
}

function probe(file){
  const output=run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,width,height,r_frame_rate,sample_rate,channels','-of','json',file],{capture:true});
  return JSON.parse(output);
}

function renderVariant(project,dir,name,audioFile){
  mkdir(dir);writeAccessibility(project,dir);
  const frames=rasterize(project,dir);
  if(frames.length<=project.scenes.length)throw new Error(`Motion render did not generate enough timeline frames for ${project.id}`);
  const concatFile=writeConcat(frames,dir);
  const output=path.join(dir,`${name}.mp4`);
  const job=encoder.build({concatFile,output,width:project.width,height:project.height,fps:project.fps,audioFile});
  run(job.command,job.args);
  const metadata=probe(output);
  if(!fs.existsSync(output)||fs.statSync(output).size<1024)throw new Error(`Rendered video is empty: ${output}`);
  const audioStream=(metadata.streams||[]).find(stream=>stream.codec_name==='aac');
  if(!audioStream)throw new Error(`Rendered video has no AAC narration track: ${output}`);
  return {file:output,metadata,motionFrames:frames.length};
}

function publicFile(projectId,variant,name){return `/courses/video/ai-business-starter/${projectId}/${variant}/${name}`;}

function main(){
  requireTool('ffmpeg');requireTool('ffprobe');requireTool('rsvg-convert');requireTool('python3');mkdir(OUT);
  const manifest={version:1,course:'ai-business-starter',renderMode:'trillionai-motion-graphics-v1',narrationEngine:'trillionai-local-kitten',generatedAt:new Date().toISOString(),videos:[]};
  for(const original of STARTER_VIDEO_PROJECTS){
    const source=withNarration(original);
    const lesson=compileStoryboard({...source,width:1920,height:1080});
    const short=compileStoryboard(verticalDerivative(source));
    const base=path.join(OUT,source.id);
    const narrationFile=renderNarration(lesson,base);
    const lessonDir=path.join(base,'lesson'),shortDir=path.join(base,'short');
    const lessonResult=renderVariant(lesson,lessonDir,'lesson',narrationFile);
    const shortResult=renderVariant(short,shortDir,'short',narrationFile);
    manifest.videos.push({
      id:source.id,title:source.title,duration:lesson.duration,
      lesson:{src:publicFile(source.id,'lesson','lesson.mp4'),captions:publicFile(source.id,'lesson','captions.vtt'),transcript:publicFile(source.id,'lesson','transcript.txt'),metadata:lessonResult.metadata,motionFrames:lessonResult.motionFrames},
      short:{src:publicFile(source.id,'short','short.mp4'),captions:publicFile(source.id,'short','captions.vtt'),transcript:publicFile(source.id,'short','transcript.txt'),metadata:shortResult.metadata,motionFrames:shortResult.motionFrames},
    });
  }
  fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(`Rendered ${manifest.videos.length} narrated motion-graphics lesson videos and ${manifest.videos.length} narrated vertical shorts to ${OUT}`);
}

main();
