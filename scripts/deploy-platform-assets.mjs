import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PAID_COURSE_ASSETS } from '../workers/course-products.js';
import { wranglerArgs, selectedWranglerConfig } from './wrangler-target.mjs';

const ROOT = process.cwd();
const roots = [
  'platform/progress',
  'platform/tutor',
  'platform/voice',
  'platform/xr',
  'platform/video',
  'courses/knowledge',
  'courses/xr',
  'assets/course-starter',
];
const exact = [
  'platform/capabilities.js',
  'downloads/r/7f9c2a4e8b61-starter.html',
  ...PAID_COURSE_ASSETS.map(asset=>asset.replace(/^\//,'')),
  'courses/starter-course.js',
  'courses/depth/starter-depth.js',
  'courses/course-renderer.js',
  'courses/course-workbook-enhancer.js',
  'courses/gold-standard-starter.js',
  'courses/gold-standard-starter.css',
  'courses/gold-standard-starter-visuals.css',
];
const allowed = /\.(?:html|js|mjs|css|json|svg)$/;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
function publicPath(file) { return '/' + path.relative(ROOT, file).split(path.sep).join('/'); }
function put(key, file) {
  const args=wranglerArgs(['kv','key','put',key,'--path',file,'--binding','COURSE_KV','--remote']);
  const result = spawnSync('npx', ['wrangler',...args], { cwd:ROOT, stdio:'inherit' });
  if (result.error || result.status !== 0) throw result.error || new Error(`Failed to upload ${key}`);
}

const files = [
  ...roots.flatMap(root => walk(path.join(ROOT, root))),
  ...exact.map(file => path.join(ROOT, file)),
]
  .filter(file => fs.existsSync(file) && fs.statSync(file).isFile() && allowed.test(file))
  .filter((file,index,all)=>all.indexOf(file)===index)
  .sort();

const missingPaid=PAID_COURSE_ASSETS.filter(asset=>!fs.existsSync(path.join(ROOT,asset.replace(/^\/,''))));
if(missingPaid.length)throw new Error(`Paid course registry contains missing deploy assets: ${missingPaid.join(', ')}`);
if (!files.length) throw new Error('No platform assets found to deploy');
for (const file of files) put(publicPath(file), file);
const target=selectedWranglerConfig()||'default production config';
console.log(`Deployed ${files.length} TrillionAI course/platform text assets to COURSE_KV via ${target}, including ${PAID_COURSE_ASSETS.length} registry-protected paid assets.`);
