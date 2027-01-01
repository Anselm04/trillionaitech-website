import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [, , manifestArg] = process.argv;
if (!manifestArg) {
  console.error('Usage: node scripts/upload-kv-binary-chunks.mjs <manifest.json>');
  process.exit(2);
}

const manifestPath = path.resolve(manifestArg);
const dir = path.dirname(manifestPath);
const manifest = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
if (!manifest.metadataKey || !manifest.metadata || !Array.isArray(manifest.chunks)) throw new Error('Invalid KV chunk manifest');

function putFile(key, filename) {
  const result = spawnSync('npx', ['wrangler','kv','key','put',key,'--path',filename,'--binding','COURSE_KV','--remote'], { stdio:'inherit' });
  if (result.status !== 0) throw new Error(`Wrangler failed writing ${key}`);
}

for (const chunk of manifest.chunks) {
  putFile(chunk.key, path.join(dir, chunk.filename));
}

const metadataPath = path.join(dir,'metadata.json');
fs.writeFileSync(metadataPath, JSON.stringify(manifest.metadata));
putFile(manifest.metadataKey, metadataPath);
console.log(`Uploaded ${manifest.chunks.length} protected chunks and metadata for ${manifest.metadata.publicPath}`);
