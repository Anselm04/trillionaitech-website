import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { wranglerArgs, selectedWranglerConfig } from './wrangler-target.mjs';

const root=process.cwd();
const sourceRoot=path.join(root,'build','course-videos','ai-business-starter');
const stagingRoot=path.join(root,'.build','video-kv-deploy');
const manifestPath=path.join(sourceRoot,'manifest.json');
const PUBLIC_PREFIX='/courses/video/ai-business-starter/';
const CHUNK_BYTES=20*1024*1024;
if(!fs.existsSync(manifestPath))throw new Error('Rendered video manifest is missing. Run npm run render:videos first.');
fs.rmSync(stagingRoot,{recursive:true,force:true});fs.mkdirSync(stagingRoot,{recursive:true});

function runWrangler(args){const resolved=wranglerArgs(args);const result=spawnSync('npx',['wrangler',...resolved],{stdio:'inherit'});if(result.status!==0)throw new Error(`Wrangler failed: wrangler ${resolved.join(' ')}`);}
function put(key,file){runWrangler(['kv','key','put',key,'--path',file,'--binding','COURSE_KV','--remote']);}
function contentType(publicPath){if(publicPath.endsWith('.mp4'))return'video/mp4';if(publicPath.endsWith('.vtt'))return'text/vtt; charset=utf-8';if(publicPath.endsWith('.srt'))return'application/x-subrip; charset=utf-8';if(publicPath.endsWith('.json'))return'application/json; charset=utf-8';if(publicPath.endsWith('.txt'))return'text/plain; charset=utf-8';return'application/octet-stream';}

function localFileFor(publicPath){
  if(typeof publicPath!=='string'||!publicPath.startsWith(PUBLIC_PREFIX))throw new Error(`Video manifest contains an invalid asset path: ${publicPath}`);
  const relative=publicPath.slice(PUBLIC_PREFIX.length);
  if(!relative||relative.includes('..')||path.isAbsolute(relative))throw new Error(`Unsafe video asset path: ${publicPath}`);
  const file=path.resolve(sourceRoot,...relative.split('/'));
  const rootWithSep=`${path.resolve(sourceRoot)}${path.sep}`;
  if(!file.startsWith(rootWithSep))throw new Error(`Video asset escapes build root: ${publicPath}`);
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())throw new Error(`Manifest-referenced video asset is missing: ${publicPath}`);
  return file;
}

function customerAssets(manifest){
  if(!manifest||manifest.renderMode!=='trillionai-motion-graphics-v1'||manifest.narrationEngine!=='trillionai-local-kitten')throw new Error('Refusing to deploy an unqualified video manifest');
  if(!Array.isArray(manifest.videos)||manifest.videos.length!==8)throw new Error('Video manifest must contain exactly eight pilot module videos');
  const paths=new Set();
  for(const item of manifest.videos){
    for(const variantName of ['lesson','short']){
      const variant=item?.[variantName];
      for(const field of ['src','captions','srt','transcript']){
        const publicPath=variant?.[field];
        localFileFor(publicPath);
        paths.add(publicPath);
      }
    }
  }
  if(paths.size!==64)throw new Error(`Expected 64 unique customer media assets, found ${paths.size}`);
  return [...paths].sort();
}

function deployFile(publicPath){
  const file=localFileFor(publicPath);
  const size=fs.statSync(file).size;
  if(publicPath.endsWith('.mp4')&&size>CHUNK_BYTES)throw new Error(`Video exceeds ${CHUNK_BYTES} byte direct-playback budget: ${publicPath}. Re-encode before deployment so browser byte-range seeking remains available.`);
  if(size<=CHUNK_BYTES){put(publicPath,file);return{publicPath,mode:'direct',size};}
  const digest=crypto.createHash('sha256').update(publicPath).digest('hex').slice(0,24);
  const prefix=`binary-chunk:${digest}`;const dir=path.join(stagingRoot,digest);fs.mkdirSync(dir,{recursive:true});
  const handle=fs.openSync(file,'r');let offset=0,index=0;
  try{while(offset<size){const length=Math.min(CHUNK_BYTES,size-offset);const buffer=Buffer.allocUnsafe(length);if(fs.readSync(handle,buffer,0,length,offset)!==length)throw new Error(`Short read: ${file}`);const chunk=path.join(dir,`chunk-${index}.bin`);fs.writeFileSync(chunk,buffer);put(`${prefix}:${index}`,chunk);offset+=length;index+=1;}}finally{fs.closeSync(handle);}
  const metadata={version:1,publicPath,size,chunkBytes:CHUNK_BYTES,chunkCount:index,chunkPrefix:prefix,contentType:contentType(publicPath)};
  const metadataFile=path.join(dir,'metadata.json');fs.writeFileSync(metadataFile,JSON.stringify(metadata));put(`binary-meta:${publicPath}`,metadataFile);
  return{publicPath,mode:'chunked',size};
}

const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
const approvedAssets=customerAssets(manifest);
const deployed=approvedAssets.map(deployFile);
put(`${PUBLIC_PREFIX}manifest.json`,manifestPath);
const direct=deployed.filter(x=>x.mode==='direct').length,chunked=deployed.filter(x=>x.mode==='chunked').length;
const target=selectedWranglerConfig()||'default production config';
console.log(`Deployed ${deployed.length} approved customer video assets via ${target} (${direct} direct, ${chunked} chunked), then published manifest last.`);
