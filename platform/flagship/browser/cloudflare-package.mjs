#!/usr/bin/env node
/**
 * TrillionAI Tech — Cloudflare release package builder.
 *
 * Assembles an inert, deterministic folder for the selected apex routes of the
 * flagship site. The compiled Flutter web output is staged first by the
 * existing offline packager (browser/package-preview.mjs) into a throwaway
 * directory, and only its app/build/web contents are carried into the release:
 *
 *   app/build/web/**        compiled Flutter web output, with index.html
 *                           replaced by the prepared apex homepage
 *   domain-plan.mjs         routing plan (unchanged copy)
 *   storefront-entry.mjs    bookmark bridge (unchanged copy)
 *   release-manifest.json   exact path, size and SHA-256 of every file, plus
 *                           the fixed route inventory
 *
 * The serving handler is deliberately not part of this package yet: the
 * manifest records entrypoint: null and nothing here registers a route, binds
 * a Worker or contacts Cloudflare.
 *
 * Nothing is uploaded, deployed or sent over the network. No database, no
 * Fly.io origin, no secret and no server output is included: server/, outbox/,
 * docs/, tests/ and every dotfile stay behind.
 *
 * Usage:
 *   node cloudflare-package.mjs [--source <flagship-root>] <destination>
 *   node cloudflare-package.mjs --verify <package>
 * Exit: 0 ok, 1 refused or verification failed, 2 could not run.
 */

import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { domain, planRoutes, prepareApexHomepage } from './domain-plan.mjs';

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SOURCE_ROOT = resolve(HERE, '..');

/** An expected, explainable stop. Reported on stderr and exit 1. */
class Refusal extends Error {}
function refuse(message) {
  throw new Refusal(message);
}

const PACKAGE_NAME = 'trillionaitech-flagship-cloudflare-release';
const SKIP_SUFFIXES = Object.freeze(['.map', '.symbols', '.dill', '.deps', '.metadata']);
const SECRET_NAME = /^(?:\.env(?:\..*)?|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|.*\.(?:pem|key|p12|pfx|jks)|credentials(?:\.json)?|secrets?(?:\.json|\.txt)?)$/i;
const SERVER_OUTPUT = /\.(?:ts|tsx|sql|sh)$/i;
const RESERVED_BUILD_FILES = new Set(['storefront-entry.mjs', 'domain-plan.mjs', 'release-manifest.json']);
const RESERVED_BUILD_PREFIXES = Object.freeze(['cloudflare/', 'workers/', 'browser/', 'server/']);
const REQUIRED_BUILD_FILES = Object.freeze(['index.html', 'main.dart.js', 'flutter_bootstrap.js', 'assets/assets/brand/hero.jpg']);
const MODULE_FILES = Object.freeze(['domain-plan.mjs', 'storefront-entry.mjs']);

const USAGE = `Usage: node cloudflare-package.mjs [--source <flagship-root>] <destination>
       node cloudflare-package.mjs --verify <package>

Builds an inert Cloudflare release package from the compiled Flutter web output
in app/build/web. The output is staged first by browser/package-preview.mjs in a
throwaway directory and only its app/build/web contents are carried over.
<destination> must be a new path outside the source tree.
--verify re-hashes an existing package against its release-manifest.json.`;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isInside(child, parent) {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

async function lstatOrNull(path) {
  try {
    return await lstat(path);
  } catch (error) {
    // ENOENT: nothing there. ENOTDIR: a parent component is a file, so the
    // path cannot exist either — report it as absent instead of throwing.
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
    throw error;
  }
}

async function nearestExisting(path) {
  let cursor = path;
  for (;;) {
    if ((await lstatOrNull(cursor)) !== null) return cursor;
    const parent = dirname(cursor);
    if (parent === cursor) return cursor;
    cursor = parent;
  }
}

async function readText(path) {
  return readFile(path, 'utf8');
}

// --- destination -----------------------------------------------------------

async function assertDestination(dest, sourceRoot) {
  if ((await lstatOrNull(dest)) !== null) refuse(`destination already exists: ${dest}`);

  const anchor = await nearestExisting(dirname(dest));
  const anchorInfo = await stat(anchor);
  if (!anchorInfo.isDirectory()) refuse(`destination parent is not a directory: ${anchor}`);

  const anchorReal = await realpath(anchor);
  const destReal = resolve(anchorReal, relative(anchor, dest));
  const sourceReal = await realpath(sourceRoot);

  if (destReal === sourceReal) refuse('refusing to write over the source tree');
  if (isInside(destReal, sourceReal)) refuse(`refusing nested output: ${dest} resolves inside ${sourceRoot}`);
  if (isInside(sourceReal, destReal)) refuse(`refusing nested output: ${sourceRoot} sits inside ${dest}`);
  return destReal;
}

// --- staging ---------------------------------------------------------------

/**
 * Runs the existing offline packager into a throwaway directory.
 *
 * Reusing package-preview.mjs keeps one set of skip rules (source maps, debug
 * artefacts, dotfiles) and one set of input checks for both the preview and the
 * release, instead of a second copy that could drift.
 */
async function stagePreview(sourceRoot) {
  const script = join(sourceRoot, 'browser', 'package-preview.mjs');
  const info = await lstatOrNull(script);
  if (info === null) refuse(`missing preview packager: ${script}`);
  if (info.isSymbolicLink()) refuse(`refusing symlinked preview packager: ${script}`);
  if (!info.isFile()) refuse(`not a regular file: ${script}`);

  const work = await mkdtemp(join(tmpdir(), 'flagship-cf-'));
  const preview = join(work, 'preview');
  try {
    await run(process.execPath, [script, preview], { cwd: sourceRoot, maxBuffer: 4 * 1024 * 1024 });
  } catch (error) {
    await rm(work, { recursive: true, force: true });
    const detail = String(error.stderr ?? error.message ?? '').trim().split('\n')[0];
    refuse(`package-preview refused the build: ${detail}`);
  }

  const buildDir = join(preview, 'app', 'build', 'web');
  const buildInfo = await lstatOrNull(buildDir);
  if (buildInfo === null || !buildInfo.isDirectory()) {
    await rm(work, { recursive: true, force: true });
    refuse('package-preview produced no app/build/web directory');
  }
  return { work, buildDir };
}

// --- staged build walk -----------------------------------------------------

/**
 * Lists the staged files to carry into the release, relative to app/build/web.
 *
 * package-preview already drops maps, debug artefacts and dotfiles. Anything
 * that still looks like a secret, a server file, a link or a path the release
 * itself owns is refused rather than silently dropped, so a surprising build
 * cannot quietly ship.
 */
async function planStagedBuild(buildDir) {
  const files = [];

  async function walk(dir, prefix) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    for (const entry of entries) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (SECRET_NAME.test(entry.name)) refuse(`refusing secret-looking file in the staged build: ${rel}`);
      if (entry.isSymbolicLink()) refuse(`refusing symlink in the staged build: ${rel}`);
      if (entry.name.startsWith('.')) refuse(`refusing dotfile in the staged build: ${rel}`);
      if (entry.name === 'debug' || /[.]debug([.]|$)/i.test(entry.name)) {
        refuse(`refusing debug output in the staged build: ${rel}`);
      }
      if (SKIP_SUFFIXES.some((suffix) => entry.name.toLowerCase().endsWith(suffix))) {
        refuse(`refusing source map in the staged build: ${rel}`);
      }

      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), rel);
        continue;
      }
      if (!entry.isFile()) refuse(`not a regular file in the staged build: ${rel}`);
      if (SERVER_OUTPUT.test(entry.name)) refuse(`refusing server output in the staged build: ${rel}`);
      if (RESERVED_BUILD_FILES.has(rel)) refuse(`staged build collides with a release path: ${rel}`);
      if (RESERVED_BUILD_PREFIXES.some((reserved) => rel.startsWith(reserved))) {
        refuse(`staged build collides with a release directory: ${rel}`);
      }
      files.push(rel);
    }
  }

  await walk(buildDir, '');
  if (files.length === 0) refuse('the staged build has no files to package');
  for (const required of REQUIRED_BUILD_FILES) {
    if (!files.includes(required)) refuse(`the staged build is missing ${required}`);
  }
  files.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return files;
}

// --- build -----------------------------------------------------------------

export async function buildCloudflareRelease({ sourceRoot = DEFAULT_SOURCE_ROOT, dest } = {}) {
  if (!dest) refuse('a destination is required');
  const source = resolve(sourceRoot);
  const sourceInfo = await lstatOrNull(source);
  if (sourceInfo === null) refuse(`missing source root: ${source}`);
  if (sourceInfo.isSymbolicLink()) refuse(`refusing symlinked source root: ${source}`);
  if (!sourceInfo.isDirectory()) refuse(`source root is not a directory: ${source}`);

  const destReal = await assertDestination(resolve(dest), source);
  const { work, buildDir } = await stagePreview(source);

  try {
    const staged = await planStagedBuild(buildDir);
    const assetFiles = staged.filter((rel) => rel !== 'index.html');
    const routeFiles = assetFiles.map((rel) => '/' + rel);

    let homepage;
    try {
      homepage = prepareApexHomepage(await readText(join(buildDir, 'index.html')));
    } catch (error) {
      refuse(`the staged shell cannot be prepared for the apex: ${error.message}`);
    }

    let owner;
    try {
      owner = planRoutes({ pages: ['/'], files: routeFiles });
    } catch (error) {
      refuse(`the route inventory is not acceptable: ${error.message}`);
    }
    const plan = (target) => owner({ host: domain, method: 'GET', target, candidate: true });
    if (plan('/') !== 'candidate') refuse('the route plan does not claim the apex homepage');
    if (plan('/index.html') !== 'existing') refuse('the route plan no longer reserves /index.html');
    if (plan('/api/v1/unknown') !== 'reject') refuse('the route plan no longer rejects unknown API paths');
    for (const route of routeFiles) {
      if (plan(route) !== 'candidate') refuse(`the route plan does not claim ${route}`);
    }

    const assets = [];
    for (const rel of assetFiles) {
      const bytes = await readFile(join(buildDir, ...rel.split('/')));
      assets.push({ rel, bytes });
    }

    const modules = [];
    for (const name of MODULE_FILES) {
      const path = join(source, 'browser', name);
      const info = await lstatOrNull(path);
      if (info === null) refuse(`missing release module: browser/${name}`);
      if (info.isSymbolicLink()) refuse(`refusing symlinked release module: browser/${name}`);
      if (!info.isFile()) refuse(`not a regular file: browser/${name}`);
      modules.push({ name, bytes: await readFile(path) });
    }

    const written = [];
    async function put(rel, bytes) {
      const target = join(destReal, ...rel.split('/'));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes, { flag: 'wx' });
      written.push({ path: rel, bytes: bytes.length, sha256: sha256(bytes) });
    }

    try {
      for (const asset of assets) await put(`app/build/web/${asset.rel}`, asset.bytes);
      await put('app/build/web/index.html', Buffer.from(homepage, 'utf8'));
      for (const module of modules) await put(module.name, module.bytes);

      written.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
      const manifest = {
        package: PACKAGE_NAME,
        version: 1,
        domain,
        entrypoint: null,
        routes: {
          homepage: '/',
          reserved: ['/index.html'],
          pages: ['/'],
          modules: MODULE_FILES.map((name) => '/' + name).sort(),
          files: routeFiles,
        },
        files: written,
        totals: {
          files: written.length,
          bytes: written.reduce((sum, file) => sum + file.bytes, 0),
        },
      };
      await writeFile(join(destReal, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
      return { dest: destReal, manifest };
    } catch (error) {
      await rm(destReal, { recursive: true, force: true });
      throw error;
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

// --- verification ----------------------------------------------------------

const HERO_ROUTE = '/assets/assets/brand/hero.jpg';
const REQUIRED_PACKAGED = Object.freeze([
  'app/build/web/index.html',
  'app/build/web/main.dart.js',
  'app/build/web/flutter_bootstrap.js',
  'app/build/web/assets/assets/brand/hero.jpg',
  'domain-plan.mjs',
  'storefront-entry.mjs',
]);
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/** A manifest path must be relative, forward-slashed and free of traversal. */
function isSafeManifestPath(value) {
  if (typeof value !== 'string' || value === '') return false;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return false;
  if (value.startsWith('/') || /^[A-Za-z]:/.test(value)) return false;
  if (value.endsWith('/')) return false;
  return value.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/** A route must be an absolute, normalised path with no query, fragment or traversal. */
function isSafeRoute(value) {
  if (typeof value !== 'string' || value.length < 2 || !value.startsWith('/')) return false;
  if (/[\u0000-\u001f\u007f\\?#]/.test(value)) return false;
  return value.slice(1).split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/**
 * Returns the first symlinked component of `rel` under `root`, or null.
 *
 * lstat() on a full path follows symlinked directories, so each component is
 * checked in turn before any file is opened. A link anywhere on the path is
 * reported instead of being read through.
 */
async function firstSymlink(root, rel) {
  const parts = rel.split('/');
  let cursor = root;
  for (let index = 0; index < parts.length; index += 1) {
    cursor = join(cursor, parts[index]);
    const info = await lstatOrNull(cursor);
    if (info === null) return null;
    if (info.isSymbolicLink()) return parts.slice(0, index + 1).join('/');
  }
  return null;
}

/** Re-hashes every packaged file against release-manifest.json and reports extras. */
export async function verifyCloudflareRelease(packageDir) {
  const root = resolve(packageDir);
  const problems = [];

  const rootInfo = await lstatOrNull(root);
  if (rootInfo === null) {
    return { ok: false, problems: ['missing package directory'], files: 0, bytes: 0, manifestSha256: null };
  }
  if (rootInfo.isSymbolicLink()) problems.push('package directory is a symlink');
  else if (!rootInfo.isDirectory()) problems.push('package path is not a directory');

  let manifestBytes;
  try {
    manifestBytes = await readFile(join(root, 'release-manifest.json'));
  } catch {
    return { ok: false, problems: ['missing release-manifest.json'], files: 0, bytes: 0, manifestSha256: null };
  }
  const manifestSha256 = sha256(manifestBytes);

  let manifest;
  try {
    manifest = JSON.parse(manifestBytes.toString('utf8'));
  } catch {
    return { ok: false, problems: ['release-manifest.json is not valid JSON'], files: 0, bytes: 0, manifestSha256 };
  }
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return { ok: false, problems: ['release-manifest.json is not an object'], files: 0, bytes: 0, manifestSha256 };
  }

  if (manifest.package !== PACKAGE_NAME) problems.push('unexpected package name');
  if (manifest.version !== 1) problems.push('unexpected manifest version');
  if (manifest.domain !== domain) problems.push('unexpected domain');
  if (manifest.entrypoint !== null) problems.push('unexpected entrypoint');

  // --- manifest entries: validate every path and field before touching disk ---
  const entries = Array.isArray(manifest.files) ? manifest.files : [];
  if (!Array.isArray(manifest.files)) problems.push('the manifest file list is missing');

  let sumBytes = 0;
  for (const entry of entries) {
    if (entry !== null && typeof entry === 'object' && Number.isInteger(entry.bytes) && entry.bytes >= 0) {
      sumBytes += entry.bytes;
    }
  }

  const listed = new Set();
  const readable = [];

  for (const entry of entries) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      problems.push('manifest entry is not an object');
      continue;
    }
    const path = entry.path;
    if (!isSafeManifestPath(path)) {
      problems.push(`unsafe manifest path: ${String(path)}`);
      continue;
    }
    if (path === 'release-manifest.json') {
      problems.push('the manifest must not list itself');
      continue;
    }
    if (listed.has(path)) {
      problems.push(`duplicate manifest path: ${path}`);
      continue;
    }
    listed.add(path);

    if (!Number.isInteger(entry.bytes) || entry.bytes < 0) {
      problems.push(`invalid size for ${path}`);
      continue;
    }
    if (typeof entry.sha256 !== 'string' || !SHA256_PATTERN.test(entry.sha256)) {
      problems.push(`invalid sha256 for ${path}`);
      continue;
    }
    readable.push(entry);
  }

  // A path cannot be both a file and a directory of another packaged file.
  const sortedPaths = [...listed].sort();
  for (let index = 1; index < sortedPaths.length; index += 1) {
    const previous = sortedPaths[index - 1];
    const current = sortedPaths[index];
    if (current.startsWith(previous + '/')) {
      problems.push(`conflicting manifest paths: ${previous} and ${current}`);
    }
  }

  const totals = manifest.totals ?? {};
  if (totals.files !== entries.length) problems.push('manifest totals do not match the file count');
  if (totals.bytes !== sumBytes) problems.push('manifest totals do not match the file sizes');

  // --- routes ---------------------------------------------------------------
  const routes = manifest.routes ?? {};
  if (routes.homepage !== '/') problems.push('homepage route must be /');
  if (!Array.isArray(routes.reserved) || routes.reserved.length !== 1 || routes.reserved[0] !== '/index.html') {
    problems.push('/index.html must stay reserved for the existing handler');
  }
  if (!Array.isArray(routes.pages) || routes.pages.length !== 1 || routes.pages[0] !== '/') {
    problems.push('the fixed page inventory must be exactly /');
  }
  const expectedModules = MODULE_FILES.map((name) => '/' + name).sort();
  if (!Array.isArray(routes.modules) || routes.modules.join('|') !== expectedModules.join('|')) {
    problems.push('the module inventory does not match the release modules');
  }

  const routeList = Array.isArray(routes.files) ? routes.files : [];
  if (!Array.isArray(routes.files)) problems.push('the file inventory is missing');
  const inventory = new Set();
  for (const route of routeList) {
    if (!isSafeRoute(route)) {
      problems.push(`unsafe route in the inventory: ${String(route)}`);
      continue;
    }
    if (inventory.has(route)) {
      problems.push(`duplicate route in the inventory: ${route}`);
      continue;
    }
    inventory.add(route);
  }
  if (inventory.has('/index.html')) problems.push('/index.html must stay reserved for the existing handler');

  // --- required files -------------------------------------------------------
  for (const required of REQUIRED_PACKAGED) {
    if (!listed.has(required)) problems.push(`missing required file: ${required}`);
  }
  if (!inventory.has(HERO_ROUTE)) problems.push(`the route inventory is missing the hero image: ${HERO_ROUTE}`);

  // Every packaged build file except index.html is a route, and every route
  // names a packaged file.
  for (const path of listed) {
    if (!path.startsWith('app/build/web/')) continue;
    const rel = path.slice('app/build/web/'.length);
    if (rel === 'index.html') continue;
    if (!inventory.has('/' + rel)) problems.push(`build file is not in the route inventory: ${path}`);
  }
  for (const route of inventory) {
    if (!listed.has('app/build/web' + route)) problems.push(`route inventory names an unpackaged file: ${route}`);
  }

  // --- file reads (only after the manifest is validated) --------------------
  for (const entry of readable) {
    const link = await firstSymlink(root, entry.path);
    if (link !== null) {
      problems.push(`symlinked path: ${link}`);
      continue;
    }
    const path = join(root, ...entry.path.split('/'));
    const info = await lstatOrNull(path);
    if (info === null) {
      problems.push(`missing file: ${entry.path}`);
      continue;
    }
    if (info.isSymbolicLink()) {
      problems.push(`symlinked path: ${entry.path}`);
      continue;
    }
    if (!info.isFile()) {
      problems.push(`not a regular file: ${entry.path}`);
      continue;
    }
    const bytes = await readFile(path);
    if (bytes.length !== entry.bytes) problems.push(`size mismatch: ${entry.path}`);
    if (sha256(bytes) !== entry.sha256) problems.push(`sha256 mismatch: ${entry.path}`);
  }

  // --- homepage -------------------------------------------------------------
  const homepagePath = join(root, 'app', 'build', 'web', 'index.html');
  const homepageLink = await firstSymlink(root, 'app/build/web/index.html');
  if (homepageLink !== null) {
    problems.push(`symlinked path: ${homepageLink}`);
  } else {
    const homepageInfo = await lstatOrNull(homepagePath);
    if (homepageInfo === null) {
      problems.push('missing prepared homepage: app/build/web/index.html');
    } else {
      const html = await readText(homepagePath);
      if (!html.includes('<link rel="canonical" href="https://' + domain + '/">')) {
        problems.push('homepage is missing the canonical link');
      }
      if (!html.includes('<meta property="og:image" content="https://' + domain + HERO_ROUTE + '">')) {
        problems.push('homepage is missing the share image');
      }
      if (!html.includes('<meta name="twitter:card" content="summary_large_image">')) {
        problems.push('homepage is missing the large share card');
      }
      if (!html.includes('<meta name="robots" content="noindex,nofollow">')) {
        problems.push('homepage lost its noindex robots meta');
      }
      if (!html.includes('<script type="module" src="/storefront-entry.mjs"></script>')) {
        problems.push('homepage does not load the storefront entry');
      }
      if (html.includes('flutter_bootstrap.js')) {
        problems.push('homepage still loads the Flutter bootstrap directly');
      }
    }
  }

  // --- unlisted files -------------------------------------------------------
  async function walk(dir, prefix) {
    const entriesInDir = await readdir(dir, { withFileTypes: true });
    for (const entry of entriesInDir) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        if (!listed.has(rel)) problems.push(`unlisted symlink: ${rel}`);
        continue;
      }
      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), rel);
        continue;
      }
      if (rel === 'release-manifest.json') continue;
      if (!listed.has(rel)) problems.push(`unlisted file: ${rel}`);
    }
  }
  if (rootInfo.isDirectory() && !rootInfo.isSymbolicLink()) {
    await walk(root, '');
  }

  return {
    ok: problems.length === 0,
    problems,
    files: entries.length,
    bytes: sumBytes,
    manifestSha256,
  };
}

// --- report ----------------------------------------------------------------

function renderReport({ dest, manifest }) {
  return [
    'Cloudflare release package created.',
    '',
    `  destination  ${dest}`,
    `  files        ${manifest.totals.files} files, ${formatBytes(manifest.totals.bytes)}`,
    '  homepage     / (prepared apex shell, noindex retained)',
    '  reserved     /index.html stays with the existing handler',
    `  modules      ${manifest.routes.modules.join(', ')}`,
    `  assets       ${manifest.routes.files.length} compiled paths`,
    '  entrypoint   none yet — the serving handler is deferred',
    '',
    'Verify it again at any time:',
    '',
    `  node cloudflare-package.mjs --verify ${dest}`,
    '',
    'Nothing was uploaded or deployed. The package is inert: no route is',
    'registered, no Worker is bound and no Cloudflare setting is touched. See',
    'platform/flagship/cloudflare/README.md for assembly, bindings and rollback.',
  ].join('\n');
}

// --- entry point -----------------------------------------------------------

async function main(argv) {
  const args = [];
  let source = DEFAULT_SOURCE_ROOT;
  let verify = false;
  let help = false;

  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--help' || value === '-h') {
      help = true;
      continue;
    }
    if (value === '--verify') {
      verify = true;
      continue;
    }
    if (value === '--source') {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith('-')) refuse('--source needs a directory');
      source = resolve(process.cwd(), next);
      index += 1;
      continue;
    }
    if (value.startsWith('-')) refuse(`unknown option: ${value}`);
    args.push(value);
  }

  if (help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  if (verify) {
    if (args.length !== 1) refuse('expected --verify <package>');
    const result = await verifyCloudflareRelease(resolve(process.cwd(), args[0]));
    if (!result.ok) {
      process.stderr.write('cloudflare-package verification failed:\n');
      for (const problem of result.problems) process.stderr.write(`  ${problem}\n`);
      return 1;
    }
    process.stdout.write(`Verified ${result.files} files, ${formatBytes(result.bytes)}, manifest ${result.manifestSha256}\n`);
    return 0;
  }

  if (args.length !== 1) refuse('expected exactly one destination argument');
  const result = await buildCloudflareRelease({ sourceRoot: source, dest: resolve(process.cwd(), args[0]) });
  process.stdout.write(`${renderReport(result)}\n`);
  return 0;
}

/** True only when this module is the process entry point, not an import. */
async function invokedDirectly() {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    return (await realpath(entry)) === (await realpath(fileURLToPath(import.meta.url)));
  } catch {
    return false;
  }
}

if (await invokedDirectly()) {
  let exitCode;
  try {
    exitCode = await main(process.argv.slice(2));
  } catch (error) {
    if (error instanceof Refusal) {
      process.stderr.write(`cloudflare-package refused: ${error.message}\n`);
      exitCode = 1;
    } else {
      process.stderr.write(`cloudflare-package could not run: ${error.message}\n`);
      exitCode = 2;
    }
  }
  process.exitCode = exitCode;
}
