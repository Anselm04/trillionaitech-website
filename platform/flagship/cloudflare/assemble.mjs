#!/usr/bin/env node
/**
 * TrillionAI Tech — Cloudflare Worker module assembly.
 *
 * Deterministic, offline. Reads the flagship sources from this repository and
 * writes a separate output directory that is ready to check for Cloudflare:
 *
 *   <out>/cloudflare/worker.mjs       the Worker entry (default export)
 *   <out>/cloudflare/handler.mjs      copy of cloudflare/handler.mjs
 *   <out>/cloudflare/consultant.mjs   server/consultant.ts, types stripped,
 *                                     catalogue inlined (no fs, no readFileSync)
 *   <out>/cloudflare/legacy.mjs       copy of the live guard passed with --legacy
 *   <out>/browser/domain-plan.mjs     the routing plan the handler imports
 *   <out>/release-manifest.json       the manifest that was injected
 *
 * The live guard is supplied privately by the operator at assembly time with
 * --legacy and is never committed here, so no guard, binding or secret is
 * duplicated in Git. The repository's workers/course-gate.js is starter-only
 * and is refused. Nothing is uploaded, deployed or activated by this script.
 *
 * Usage:
 *   node platform/flagship/cloudflare/assemble.mjs --manifest <file> --legacy <file> --out <dir>
 */

import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const flagship = resolve(here, '..');
const repo = resolve(flagship, '..', '..');

const FS_IMPORT = "import { readFileSync } from 'node:fs';\n";
const CATALOGUE_READ =
  "const catalogue: [string,string,string,string][] = JSON.parse(\n" +
  "  readFileSync(new URL('../catalogue.json', import.meta.url), 'utf8'));";

function option(name, fallback) {
  const index = process.argv.indexOf('--' + name);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) throw new Error('missing value for --' + name);
  return value;
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

async function assertFreshDirectory(destination) {
  const absolute = resolve(destination);
  const inside = relative(repo, absolute);
  if (inside === '' || (!inside.startsWith('..') && !isAbsolute(inside))) {
    throw new Error('refusing to write inside the source repository: ' + absolute);
  }
  try {
    await lstat(absolute);
    throw new Error('refusing to reuse an existing destination: ' + absolute);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return absolute;
}

async function readSource(path) {
  const info = await lstat(path);
  if (info.isSymbolicLink() || !info.isFile()) throw new Error('not a regular file: ' + path);
  return readFile(path, 'utf8');
}

function replaceExactlyOnce(source, needle, replacement, label) {
  const first = source.indexOf(needle);
  if (first === -1) throw new Error('expected source text not found: ' + label);
  if (source.indexOf(needle, first + 1) !== -1) throw new Error('expected source text is not unique: ' + label);
  return source.slice(0, first) + replacement + source.slice(first + needle.length);
}

export async function assembleWorker({ manifestPath, out, legacyPath } = {}) {
  if (!manifestPath) throw new Error('a --manifest path is required');
  if (!out) throw new Error('a --out directory is required');
  if (!legacyPath) throw new Error('a --legacy path is required: pass the current live guard');

  const legacyFile = resolve(legacyPath);
  if (legacyFile === join(repo, 'workers', 'course-gate.js')) {
    throw new Error(
      'refusing the starter-only workers/course-gate.js; pass the current live guard with --legacy',
    );
  }

  const manifestText = await readSource(resolve(manifestPath));
  const manifest = JSON.parse(manifestText);
  if (manifest.domain !== 'trillionaitech.com') throw new Error('the manifest is for another domain');
  if (!manifest.routes || !Array.isArray(manifest.routes.files) || manifest.routes.files.length === 0) {
    throw new Error('the manifest has no file inventory');
  }

  const catalogueText = await readSource(join(flagship, 'catalogue.json'));
  const catalogue = JSON.parse(catalogueText);
  if (!Array.isArray(catalogue) || catalogue.length !== 9) {
    throw new Error('the catalogue must list exactly nine products');
  }
  const subjectsText = await readSource(join(flagship, 'enquiry-subjects.json'));
  const subjects = JSON.parse(subjectsText);

  const handlerText = await readSource(join(here, 'handler.mjs'));
  const planText = await readSource(join(flagship, 'browser', 'domain-plan.mjs'));
  const legacySource = await readSource(legacyFile);

  const consultantSource = await readSource(join(flagship, 'server', 'consultant.ts'));
  let patched = replaceExactlyOnce(consultantSource, FS_IMPORT, '', 'consultant fs import');
  patched = replaceExactlyOnce(
    patched,
    CATALOGUE_READ,
    'const catalogue: [string,string,string,string][] = ' + JSON.stringify(catalogue) + ';',
    'consultant catalogue read',
  );
  const consultantModule = stripTypeScriptTypes(patched, { mode: 'strip' });
  if (consultantModule.includes('readFileSync') || consultantModule.includes('node:fs')) {
    throw new Error('the consultant module still reads the filesystem');
  }
  if (!consultantModule.includes('export function consult')) {
    throw new Error('the consultant module does not export consult()');
  }

  const worker = [
    '// Generated by platform/flagship/cloudflare/assemble.mjs. Do not edit.',
    "import legacy from './legacy.mjs';",
    "import { createFlagshipHandler } from './handler.mjs';",
    "import { consult } from './consultant.mjs';",
    '',
    'const manifest = ' + JSON.stringify(manifest, null, 2) + ';',
    '',
    'const catalogue = ' + JSON.stringify(catalogue) + ';',
    '',
    'const subjects = ' + JSON.stringify(subjects) + ';',
    '',
    'export default createFlagshipHandler({ legacy, manifest, catalogue, subjects, consult });',
    '',
  ].join('\n');

  const destination = await assertFreshDirectory(out);
  const files = new Map([
    ['cloudflare/worker.mjs', worker],
    ['cloudflare/handler.mjs', handlerText],
    ['cloudflare/consultant.mjs', consultantModule],
    ['cloudflare/legacy.mjs', legacySource],
    ['browser/domain-plan.mjs', planText],
    ['release-manifest.json', manifestText],
  ]);

  for (const [name, text] of files) {
    const target = join(destination, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, text, 'utf8');
  }

  const inventory = [...files.keys()].sort().map((name) => ({
    path: name,
    bytes: Buffer.byteLength(files.get(name), 'utf8'),
    sha256: sha256(files.get(name)),
  }));
  await writeFile(
    join(destination, 'assembly-manifest.json'),
    JSON.stringify({ version: 1, entrypoint: 'cloudflare/worker.mjs', files: inventory }, null, 2) + '\n',
    'utf8',
  );

  return { destination, files: inventory };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await assembleWorker({
    manifestPath: option('manifest'),
    out: option('out'),
    legacyPath: option('legacy'),
  });
  for (const file of result.files) {
    process.stdout.write(`${file.sha256}  ${String(file.bytes).padStart(9)}  ${file.path}\n`);
  }
  process.stdout.write(`assembled into ${result.destination}${sep}\n`);
}
