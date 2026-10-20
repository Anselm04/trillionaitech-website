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

function writeAccessibility(project,dir){
  const cues=buildCaptionCues(project.scenes);
  fs.writeFileSync(path.join(dir,'captions.vtt'),toWebVTT(cues));
  fs.writeFileSync(path.join(dir,'captions.srt'),toSRT(cues));
  fs.writeFileSync(path.join(dir,'transcript.txt'),buildTranscript(cues));
  return cues;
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
  const output=run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,width,height,r_frame_rate','-of','json',file],{capture:true});
  return JSON.parse(output);
}

function renderVariant(project,dir,name){
  mkdir(dir);writeAccessibility(project,dir);
  const frames=rasterize(project,dir);
  if(frames.length<=project.scenes.length)throw new Error(`Motion render did not generate enough timeline frames for ${project.id}`);
  const concatFile=writeConcat(frames,dir);
  const output=path.join(dir,`${name}.mp4`);
  const job=encoder.build({concatFile,output,width:project.width,height:project.height,fps:project.fps});
  run(job.command,job.args);
  const metadata=probe(output);
  if(!fs.existsSync(output)||fs.statSync(output).size<1024)throw new Error(`Rendered video is empty: ${output}`);
  return {file:output,metadata,motionFrames:frames.length};
}

function publicFile(projectId,variant,name){return `/courses/video/ai-business-starter/${projectId}/${variant}/${name}`;}

function main(){
  requireTool('ffmpeg');requireTool('ffprobe');requireTool('rsvg-convert');mkdir(OUT);
  const manifest={version:1,course:'ai-business-starter',renderMode:'trillionai-motion-graphics-v1',generatedAt:new Date().toISOString(),videos:[]};
  for(const source of STARTER_VIDEO_PROJECTS){
    const lesson=compileStoryboard({...source,width:1920,height:1080});
    const short=compileStoryboard(verticalDerivative(source));
    const base=path.join(OUT,source.id);
    const lessonDir=path.join(base,'lesson'),shortDir=path.join(base,'short');
    const lessonResult=renderVariant(lesson,lessonDir,'lesson');
    const shortResult=renderVariant(short,shortDir,'short');
    manifest.videos.push({
      id:source.id,title:source.title,duration:lesson.duration,
      lesson:{src:publicFile(source.id,'lesson','lesson.mp4'),captions:publicFile(source.id,'lesson','captions.vtt'),transcript:publicFile(source.id,'lesson','transcript.txt'),metadata:lessonResult.metadata,motionFrames:lessonResult.motionFrames},
      short:{src:publicFile(source.id,'short','short.mp4'),captions:publicFile(source.id,'short','captions.vtt'),transcript:publicFile(source.id,'short','transcript.txt'),metadata:shortResult.metadata,motionFrames:shortResult.motionFrames},
    });
  }
  fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log(`Rendered ${manifest.videos.length} motion-graphics lesson videos and ${manifest.videos.length} vertical motion shorts to ${OUT}`);
}

main();
