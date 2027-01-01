import { realpath,stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname,resolve,sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { IncomingHttpHeaders,ServerResponse } from 'node:http';

const mime:Record<string,string>={
  '.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json',
  '.wasm':'application/wasm','.css':'text/css','.png':'image/png','.svg':'image/svg+xml',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.avif':'image/avif',
  '.ttf':'font/ttf','.otf':'font/otf','.woff2':'font/woff2','.bin':'application/octet-stream',
  '.frag':'application/octet-stream','.symbol':'application/octet-stream','.ico':'image/x-icon'
};

/*
 * Files that decide which build the browser is running: the shell, the bootstrap
 * loader, the compiled bundle, the service worker and the build version. They
 * are answered with `no-store` and no validator, because a cached copy could
 * pair an old entry point with new assets. Everything else is revalidated
 * instead of being re-downloaded.
 */
const shellFiles=new Set([
  'index.html','flutter_bootstrap.js','main.dart.js','flutter_service_worker.js','version.json'
]);
const isShell=(name:string)=>shellFiles.has(name)||name.endsWith('.html');

/*
 * Weak validator from the file's size and high-resolution modification time.
 *
 * Both values come from the `stat` the safety check already performs, so
 * revalidation costs no extra syscall. It is weak (`W/`) because the bytes are
 * not hashed: two files of identical size and mtime would share a tag. That is
 * acceptable for a cache validator, and it is why no asset is marked immutable —
 * every cached copy must be revalidated against the server.
 */
const weakEtag=(size:number,mtimeMs:number)=>
  `W/"${size.toString(16)}-${Math.round(mtimeMs*1000).toString(16)}"`;

/*
 * If-None-Match uses weak comparison (RFC 9110 section 13.1.2), so `W/"x"` and
 * `"x"` name the same representation here. `*` matches any existing one, and the
 * header may carry a comma-separated list.
 */
function ifNoneMatch(header:string|string[]|undefined,etag:string):boolean {
  if(header===undefined)return false;
  const raw=Array.isArray(header)?header.join(','):header;
  const target=etag.replace(/^W\//,'');
  for(const part of raw.split(',')){
    const candidate=part.trim();
    if(candidate==='*')return true;
    if(candidate!==''&&candidate.replace(/^W\//,'')===target)return true;
  }
  return false;
}

/*
 * `headers` is optional so the existing three-argument call in api.ts keeps
 * working. Pass `req.headers` to enable conditional requests; without it every
 * request is answered in full, exactly as before.
 */
export async function serve(root:string,url:string,res:ServerResponse,headers?:IncomingHttpHeaders) {
  res.setHeader('X-Robots-Tag','noindex, nofollow');
  try {
    const raw=decodeURIComponent(url.split('?')[0]??'');
    if(!raw.startsWith('/') || raw.includes('\\') || raw.split('/').some(p=>p.startsWith('.')))throw Error();
    const name=raw==='/'?'index.html':raw.slice(1);
    const file=await realpath(resolve(root,name));
    if(!file.startsWith(root+sep))throw Error();
    const info=await stat(file);
    if(!info.isFile())throw Error();
    const type=mime[extname(file).toLowerCase()]??'application/octet-stream';
    res.setHeader('Content-Type',type);
    if(isShell(name)){
      res.setHeader('Cache-Control','no-store');
    }else{
      const etag=weakEtag(info.size,info.mtimeMs);
      res.setHeader('Cache-Control','private, no-cache');
      res.setHeader('ETag',etag);
      if(ifNoneMatch(headers?.['if-none-match'],etag)){
        res.writeHead(304);
        res.end();
        return;
      }
    }
    // HEAD uses the same checks and validators, without opening the file.
    if(res.req.method==='HEAD'){res.end();return;}
    await pipeline(createReadStream(file),res);
  }catch{
    if(!res.headersSent){res.writeHead(404);res.end();}
    else res.destroy();
  }
}
