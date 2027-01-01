import { realpath,stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname,resolve,sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { ServerResponse } from 'node:http';

const mime:Record<string,string>={
  '.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json',
  '.wasm':'application/wasm','.css':'text/css','.png':'image/png','.svg':'image/svg+xml',
  '.ttf':'font/ttf','.otf':'font/otf','.woff2':'font/woff2','.bin':'application/octet-stream',
  '.frag':'application/octet-stream','.symbol':'application/octet-stream','.ico':'image/x-icon'
};
export async function serve(root:string, url:string, res:ServerResponse) {
  try {
    const raw=decodeURIComponent(url.split('?')[0]);
    if(!raw.startsWith('/') || raw.includes('\\') || raw.split('/').some(p=>p.startsWith('.')))throw Error();
    const name=raw==='/'?'index.html':raw.slice(1);
    const file=await realpath(resolve(root,name));
    if(!file.startsWith(root+sep) || !(await stat(file)).isFile())throw Error();
    const type=mime[extname(file)]??'application/octet-stream';
    res.setHeader('Content-Type',type);
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    await pipeline(createReadStream(file),res);
  }catch{
    if(!res.headersSent){res.writeHead(404);res.end();}
    else res.destroy();
  }
}
