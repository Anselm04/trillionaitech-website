import fs from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const sourceRoot=path.join(root,'build','course-videos','ai-business-starter');
const outputRoot=path.join(root,'.build','course-video-package','ai-business-starter');
const manifestPath=path.join(sourceRoot,'manifest.json');
const prefix='/courses/video/ai-business-starter/';

if(!fs.existsSync(manifestPath))throw new Error('Video manifest is missing. Render videos before packaging.');
const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
if(manifest.renderMode!=='trillionai-motion-graphics-v1'||manifest.narrationEngine!=='trillionai-local-kitten')throw new Error('Refusing to package an unqualified video manifest');
if(!Array.isArray(manifest.videos)||manifest.videos.length!==8)throw new Error('Expected eight module videos');

function relativeFromPublic(publicPath){
  if(typeof publicPath!=='string'||!publicPath.startsWith(prefix))throw new Error(`Invalid public media path: ${publicPath}`);
  const relative=publicPath.slice(prefix.length);
  if(!relative||relative.includes('..')||path.isAbsolute(relative))throw new Error(`Unsafe public media path: ${publicPath}`);
  return relative;
}

const refs=new Set();
for(const item of manifest.videos){
  for(const variantName of ['lesson','short']){
    const variant=item?.[variantName];
    for(const field of ['src','captions','srt','transcript'])refs.add(relativeFromPublic(variant?.[field]));
  }
}
if(refs.size!==64)throw new Error(`Expected 64 unique customer assets, found ${refs.size}`);

fs.rmSync(outputRoot,{recursive:true,force:true});
fs.mkdirSync(outputRoot,{recursive:true});
for(const relative of [...refs].sort()){
  const source=path.join(sourceRoot,...relative.split('/'));
  if(!fs.existsSync(source)||!fs.statSync(source).isFile())throw new Error(`Missing rendered customer asset: ${relative}`);
  const destination=path.join(outputRoot,...relative.split('/'));
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.copyFileSync(source,destination);
}
fs.copyFileSync(manifestPath,path.join(outputRoot,'manifest.json'));
console.log(`Packaged ${refs.size} customer media assets plus manifest at ${outputRoot}`);
