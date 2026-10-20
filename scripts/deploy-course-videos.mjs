import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root=process.cwd();
const sourceRoot=path.join(root,'build','course-videos','ai-business-starter');
const stagingRoot=path.join(root,'.build','video-kv-deploy');
const CHUNK_BYTES=20*1024*1024;
if(!fs.existsSync(path.join(sourceRoot,'manifest.json')))throw new Error('Rendered video manifest is missing. Run npm run render:videos first.');
fs.rmSync(stagingRoot,{recursive:true,force:true});fs.mkdirSync(stagingRoot,{recursive:true});

function runWrangler(args){const result=spawnSync('npx',['wrangler',...args],{stdio:'inherit'});if(result.status!==0)throw new Error(`Wrangler failed: wrangler ${args.join(' ')}`);}
function put(key,file){runWrangler(['kv','key','put',key,'--path',file,'--binding','COURSE_KV','--remote']);}
function contentType(publicPath){if(publicPath.endsWith('.mp4'))return'video/mp4';if(publicPath.endsWith('.vtt'))return'text/vtt; charset=utf-8';if(publicPath.endsWith('.srt'))return'application/x-subrip; charset=utf-8';if(publicPath.endsWith('.json'))return'application/json; charset=utf-8';if(publicPath.endsWith('.txt'))return'text/plain; charset=utf-8';if(publicPath.endsWith('.png'))return'image/png';if(publicPath.endsWith('.svg'))return'image/svg+xml; charset=utf-8';return'application/octet-stream';}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const full=path.join(dir,entry.name);return entry.isDirectory()?walk(full):[full];});}

function deployFile(file){
  const relative=path.relative(sourceRoot,file).split(path.sep).join('/');
  const publicPath=`/courses/video/ai-business-starter/${relative}`;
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

const manifestPath=path.join(sourceRoot,'manifest.json');
const files=walk(sourceRoot).filter(file=>file!==manifestPath).sort();
const deployed=files.map(deployFile);
// Publish manifest only after every referenced asset has completed successfully.
put('/courses/video/ai-business-starter/manifest.json',manifestPath);
const direct=deployed.filter(x=>x.mode==='direct').length,chunked=deployed.filter(x=>x.mode==='chunked').length;
console.log(`Deployed ${deployed.length} course video assets (${direct} direct, ${chunked} chunked), then published manifest last.`);
