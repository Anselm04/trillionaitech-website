import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const version = process.env.WEBLLM_VERSION || '0.2.86';
const root = process.cwd();
const sourceRoot = path.join(root, 'vendor', 'webllm', version);
const stagingRoot = path.join(root, '.build', 'webllm-kv-deploy', version);
const CHUNK_BYTES = 20 * 1024 * 1024;
const MAX_BYTES = Number(process.env.TRILLIONAI_MAX_AI_RUNTIME_BYTES || 450000000);
const manifestPath = path.join(sourceRoot, 'manifest.json');

if (!fs.existsSync(sourceRoot)) throw new Error(`Self-hosted AI runtime is not built: ${sourceRoot}`);
if (!fs.existsSync(manifestPath)) throw new Error(`Self-hosted AI manifest is missing: ${manifestPath}`);
fs.rmSync(stagingRoot, { recursive:true, force:true });
fs.mkdirSync(stagingRoot, { recursive:true });

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes:true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
function runWrangler(args) {
  const result = spawnSync('npx', ['wrangler', ...args], { cwd:root, stdio:'inherit' });
  if (result.error || result.status !== 0) throw result.error || new Error(`Wrangler failed: ${args.join(' ')}`);
}
function put(key, file) {
  runWrangler(['kv','key','put',key,'--path',file,'--binding','COURSE_KV','--remote']);
}
function contentType(publicPath) {
  if (publicPath.endsWith('.js') || publicPath.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (publicPath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (publicPath.endsWith('.wasm')) return 'application/wasm';
  if (/\.(?:bin|data|onnx)$/.test(publicPath)) return 'application/octet-stream';
  if (publicPath.endsWith('.txt') || publicPath.endsWith('.md')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

const files = walk(sourceRoot).filter(file => file !== manifestPath).sort();
const totalBytes = files.reduce((sum,file)=>sum+fs.statSync(file).size,0) + fs.statSync(manifestPath).size;
if (!Number.isFinite(MAX_BYTES) || MAX_BYTES <= 0) throw new Error('TRILLIONAI_MAX_AI_RUNTIME_BYTES must be a positive number');
if (totalBytes > MAX_BYTES) throw new Error(`Self-hosted AI runtime is ${totalBytes} bytes, above configured budget ${MAX_BYTES}`);

let direct=0,chunked=0;
for (const file of files) {
  const relative = path.relative(sourceRoot, file).split(path.sep).join('/');
  const publicPath = `/vendor/webllm/${version}/${relative}`;
  const size = fs.statSync(file).size;
  if (size <= CHUNK_BYTES) {
    put(publicPath, file);
    direct += 1;
    continue;
  }
  const digest = crypto.createHash('sha256').update(publicPath).digest('hex').slice(0,24);
  const prefix = `binary-chunk:${digest}`;
  const dir = path.join(stagingRoot, digest);
  fs.mkdirSync(dir, { recursive:true });
  const handle = fs.openSync(file, 'r');
  let offset=0,index=0;
  try {
    while (offset < size) {
      const length = Math.min(CHUNK_BYTES, size-offset);
      const buffer = Buffer.allocUnsafe(length);
      if (fs.readSync(handle, buffer, 0, length, offset) !== length) throw new Error(`Short read: ${file}`);
      const chunkFile = path.join(dir, `chunk-${index}.bin`);
      fs.writeFileSync(chunkFile, buffer);
      put(`${prefix}:${index}`, chunkFile);
      offset += length;
      index += 1;
    }
  } finally { fs.closeSync(handle); }
  const metadata = { version:1, publicPath, size, chunkBytes:CHUNK_BYTES, chunkCount:index, chunkPrefix:prefix, contentType:contentType(publicPath) };
  const metadataFile = path.join(dir, 'metadata.json');
  fs.writeFileSync(metadataFile, JSON.stringify(metadata));
  put(`binary-meta:${publicPath}`, metadataFile);
  chunked += 1;
}

put(`/vendor/webllm/${version}/manifest.json`, manifestPath);
console.log(`Deployed self-hosted TrillionAI AI runtime ${version}: ${direct} direct files, ${chunked} sharded files, ${totalBytes} bytes; readiness manifest published last.`);
