import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root=process.cwd();
const sourceRoot=path.join(root,'build','course-videos','ai-business-starter');
const outputRoot=path.join(root,'.build','course-video-package','ai-business-starter');
const manifestPath=path.join(sourceRoot,'manifest.json');
const prefix='/courses/video/ai-business-starter/';

if(!fs.existsSync(manifestPath))throw new Error('Video manifest is missing. Render videos before packaging.');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
if(manifest.renderMode!=='trillionai-motion-graphics-v1'||manifest.narrationEngine!=='trillionai-local-kitten')throw new Error('Refusing to package an unqualified video manifest');
if(!Array.isArray(manifest.videos)||manifest.videos.length!==8)throw new Error('Expected eight module videos');

function run(command,args){
  const result=spawnSync(command,args,{cwd:root,encoding:'utf8'});
  if(result.error||result.status!==0)throw result.error||new Error(`${command} failed: ${String(result.stderr||'').trim()}`);
  return String(result.stdout||'');
}
function requireFfprobe(){run('ffprobe',['-version']);}
function probe(file){
  const output=run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_name,width,height','-of','json',file]);
  return JSON.parse(output);
}
function verifyMedia(file,variantName,expectedDuration){
  const data=probe(file);
  const streams=Array.isArray(data.streams)?data.streams:[];
  const video=streams.find(stream=>stream.codec_type==='video');
  const audio=streams.find(stream=>stream.codec_type==='audio');
  if(video?.codec_name!=='h264')throw new Error(`Video is not H.264: ${file}`);
  if(audio?.codec_name!=='aac')throw new Error(`Video narration is not AAC: ${file}`);
  const expectedSize=variantName==='lesson'?[1920,1080]:[1080,1920];
  if(Number(video.width)!==expectedSize[0]||Number(video.height)!==expectedSize[1])throw new Error(`Unexpected ${variantName} dimensions for ${file}: ${video.width}x${video.height}`);
  const duration=Number(data?.format?.duration||0);
  if(!Number.isFinite(duration)||duration<=1)throw new Error(`Video has invalid duration: ${file}`);
  if(Number.isFinite(Number(expectedDuration))&&Math.abs(duration-Number(expectedDuration))>0.75)throw new Error(`Video duration drift for ${file}: expected about ${expectedDuration}s, got ${duration}s`);
  return {duration,videoCodec:video.codec_name,audioCodec:audio.codec_name,width:Number(video.width),height:Number(video.height)};
}

function relativeFromPublic(publicPath){
  if(typeof publicPath!=='string'||!publicPath.startsWith(prefix))throw new Error(`Invalid public media path: ${publicPath}`);
  const relative=publicPath.slice(prefix.length);
  if(!relative||relative.includes('..')||path.isAbsolute(relative))throw new Error(`Unsafe public media path: ${publicPath}`);
  return relative;
}

requireFfprobe();
const refs=new Set();
const media=[];
for(const item of manifest.videos){
  for(const variantName of ['lesson','short']){
    const variant=item?.[variantName];
    for(const field of ['src','captions','srt','transcript']){
      const relative=relativeFromPublic(variant?.[field]);
      refs.add(relative);
      if(field==='src')media.push({relative,variantName,expectedDuration:item.duration});
    }
  }
}
if(refs.size!==64)throw new Error(`Expected 64 unique customer assets, found ${refs.size}`);
if(media.length!==16)throw new Error(`Expected 16 rendered MP4 files, found ${media.length}`);

for(const {relative,variantName,expectedDuration} of media){
  const source=path.join(sourceRoot,...relative.split('/'));
  if(!fs.existsSync(source)||!fs.statSync(source).isFile()||fs.statSync(source).size<1024)throw new Error(`Missing rendered video: ${relative}`);
  verifyMedia(source,variantName,expectedDuration);
}

fs.rmSync(outputRoot,{recursive:true,force:true});
fs.mkdirSync(outputRoot,{recursive:true});
for(const relative of [...refs].sort()){
  const source=path.join(sourceRoot,...relative.split('/'));
  if(!fs.existsSync(source)||!fs.statSync(source).isFile()||fs.statSync(source).size<=0)throw new Error(`Missing rendered customer asset: ${relative}`);
  const destination=path.join(outputRoot,...relative.split('/'));
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.copyFileSync(source,destination);
}
fs.copyFileSync(manifestPath,path.join(outputRoot,'manifest.json'));
console.log(`Packaged ${refs.size} customer media assets plus manifest at ${outputRoot}; verified 16 H.264/AAC videos with expected geometry and duration.`);
