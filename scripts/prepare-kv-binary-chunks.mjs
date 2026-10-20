import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [, , inputArg, publicPathArg, outputArg] = process.argv;
if (!inputArg || !publicPathArg) {
  console.error('Usage: node scripts/prepare-kv-binary-chunks.mjs <file> </public/path> [output-dir]');
  process.exit(2);
}

const input = path.resolve(inputArg);
const publicPath = publicPathArg.startsWith('/') ? publicPathArg : `/${publicPathArg}`;
const outputDir = path.resolve(outputArg || `.build/kv-chunks/${path.basename(input)}`);
const CHUNK_BYTES = 20 * 1024 * 1024;

if (!fs.existsSync(input) || !fs.statSync(input).isFile()) throw new Error(`Input file not found: ${input}`);
fs.rmSync(outputDir, { recursive:true, force:true });
fs.mkdirSync(outputDir, { recursive:true });

const stat = fs.statSync(input);
const digest = crypto.createHash('sha256').update(publicPath).digest('hex').slice(0,24);
const chunkPrefix = `binary-chunk:${digest}`;
const handle = fs.openSync(input, 'r');
let offset = 0;
let index = 0;
const chunks = [];
try {
  while (offset < stat.size) {
    const size = Math.min(CHUNK_BYTES, stat.size - offset);
    const buffer = Buffer.allocUnsafe(size);
    const read = fs.readSync(handle, buffer, 0, size, offset);
    if (read !== size) throw new Error(`Short read at offset ${offset}`);
    const filename = `chunk-${String(index).padStart(4,'0')}.bin`;
    fs.writeFileSync(path.join(outputDir, filename), buffer);
    chunks.push({ index, filename, key:`${chunkPrefix}:${index}`, size });
    offset += size;
    index += 1;
  }
} finally {
  fs.closeSync(handle);
}

const metadata = {
  version:1,
  publicPath,
  size:stat.size,
  chunkBytes:CHUNK_BYTES,
  chunkCount:chunks.length,
  chunkPrefix,
  contentType: publicPath.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream',
};
const manifest = { metadataKey:`binary-meta:${publicPath}`, metadata, chunks };
fs.writeFileSync(path.join(outputDir,'manifest.json'), JSON.stringify(manifest,null,2)+'\n');
console.log(`Prepared ${chunks.length} protected KV chunks for ${publicPath}`);
