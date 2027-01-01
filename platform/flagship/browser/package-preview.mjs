#!/usr/bin/env node
/**
 * TrillionAI Tech — offline preview packager.
 *
 * Copies the compiled flagship site into a fresh folder that can be started
 * with `node server/main.ts` and reviewed at http://127.0.0.1:8787 without a
 * database, a network connection or any deployment.
 *
 * The folder mirrors the flagship layout, because the server resolves every
 * input from its own URL:
 *
 *   server/main.ts   imports './api.ts' and serves '../app/build/web'
 *   server/api.ts    imports './static.ts' and reads '../catalogue.json'
 *                    and '../enquiry-subjects.json'
 *   app/build/web/** compiled Flutter web output
 *
 * Only those paths are copied. `schema.sql`, `bench.mjs`, `qualify-postgres.sh`,
 * `docs/`, `outbox/` and `browser/` stay behind: none of them are needed to
 * serve the site, and several describe a database this package does not have.
 * Dotfiles — including any `.env` — are never copied.
 *
 * Everything here is local: no network, no upload, no deployment, no secrets.
 * The package is inert until someone runs it, and with `FLAGSHIP_LOCAL_INTAKE`
 * unset the enquiry endpoint answers 503, so no lead can be recorded from it.
 *
 * Usage: node package-preview.mjs <destination>
 * Exit:  0 packaged, 1 refused, 2 could not run.
 */

import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, readFile, realpath, rm, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = resolve(HERE, '..');
const BUILD_DIR = join(SOURCE_ROOT, 'app', 'build', 'web');
const SERVER_DIR = join(SOURCE_ROOT, 'server');

/**
 * The only server files the preview needs.
 *
 * `schema.sql`, `schema.test.sql`, `bench.mjs` and `qualify-postgres.sh` are
 * deliberately absent: they belong to the database qualification, not to a
 * read-only preview, and copying them would invite someone to run them against
 * something that is not a disposable test database.
 */
const SERVER_FILES = Object.freeze([
  'main.ts',
  'api.ts',
  'calendar.ts',
  'confirmation.ts',
  'consultant.ts',
  'planner.ts',
  'static.ts',
  'package.json',
  'package-lock.json',
]);

/** The two files `api.ts` reads at startup, relative to the package root. */
const ROOT_FILES = Object.freeze(['catalogue.json', 'enquiry-subjects.json']);

/**
 * Source maps and debug artefacts. None of them are fetched at runtime, and a
 * `.map` beside a bundle is a readable copy of the source, so they are dropped
 * rather than shipped in a folder someone might hand to a reviewer.
 */
const SKIP_SUFFIXES = Object.freeze(['.map', '.symbols', '.dill', '.deps', '.metadata']);

/** Mirrors the slug rule in `api.ts`, so a package that would fail to boot is refused here. */
const SLUG_PATTERN = /^[a-z][a-z0-9-]+$/;
const STAGES = Object.freeze(['planned', 'in_development']);

const USAGE = `Usage: node package-preview.mjs <destination>

Copies the compiled flagship site into a new folder that can be started
offline for review.

  <destination>  new path to create. Refused if it already exists, if it sits
                 inside the source tree, or if the source tree sits inside it.

Included: app/build/web (without source maps, debug artefacts or dotfiles),
server/{main.ts,api.ts,calendar.ts,confirmation.ts,consultant.ts,planner.ts,static.ts,package.json,package-lock.json},
catalogue.json and enquiry-subjects.json.

Nothing is uploaded, deployed or sent over the network.`;

// --- refusals --------------------------------------------------------------

/** An expected, explainable stop. Reported on stderr and exit 1. */
class Refusal extends Error {}

function refuse(message) {
  throw new Refusal(message);
}

// --- small helpers ---------------------------------------------------------

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** True when `child` is `parent` or sits underneath it. Both must be resolved. */
function isInside(child, parent) {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

async function lstatOrNull(path) {
  try {
    return await lstat(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** The nearest ancestor of `path` that exists, so a fresh destination can be resolved. */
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

// --- destination guards ----------------------------------------------------

/**
 * Refuses anything that could write over the source, recurse into itself, or
 * follow a symlink out of the intended place.
 *
 * The destination is resolved through its nearest existing ancestor so a
 * symlinked parent that lands back inside the source tree is caught, while an
 * ordinary symlinked ancestor such as `/tmp` on macOS is not treated as a
 * problem.
 */
async function assertDestination(dest) {
  if (dest === parse(dest).root) refuse('refusing to use the filesystem root as a destination');
  if (dest === SOURCE_ROOT) refuse('refusing to write over the source tree');

  if ((await lstatOrNull(dest)) !== null) refuse(`destination already exists: ${dest}`);

  const anchor = await nearestExisting(dirname(dest));
  const anchorInfo = await stat(anchor);
  if (!anchorInfo.isDirectory()) refuse(`destination parent is not a directory: ${anchor}`);

  const anchorReal = await realpath(anchor);
  const destReal = resolve(anchorReal, relative(anchor, dest));
  const sourceReal = await realpath(SOURCE_ROOT);

  if (destReal === sourceReal) refuse('refusing to write over the source tree');
  if (isInside(destReal, sourceReal)) {
    refuse(`refusing nested output: ${dest} resolves inside ${SOURCE_ROOT}`);
  }
  if (isInside(sourceReal, destReal)) {
    refuse(`refusing nested output: ${SOURCE_ROOT} sits inside ${dest}`);
  }

  return destReal;
}

// --- input checks ----------------------------------------------------------

/** Every file this package needs, present, regular and not a symlink. */
async function assertInputs() {
  for (const folder of ['server', 'app', 'app/build']) {
    if ((await lstat(join(SOURCE_ROOT, folder))).isSymbolicLink()) refuse('symlinked source directory: ' + folder);
  }
  const buildInfo = await lstatOrNull(BUILD_DIR);
  if (buildInfo === null) {
    refuse(`no compiled web output at ${BUILD_DIR} — run "flutter build web" first`);
  }
  if (buildInfo.isSymbolicLink()) refuse(`refusing symlinked build output: ${BUILD_DIR}`);
  if (!buildInfo.isDirectory()) refuse(`${BUILD_DIR} is not a directory`);

  const index = await lstatOrNull(join(BUILD_DIR, 'index.html'));
  if (index === null || !index.isFile()) {
    refuse(`${BUILD_DIR} has no index.html — the build looks incomplete`);
  }

  for (const name of SERVER_FILES) {
    const path = join(SERVER_DIR, name);
    const info = await lstatOrNull(path);
    if (info === null) refuse(`missing server file: ${path}`);
    if (info.isSymbolicLink()) refuse(`refusing symlinked server file: ${path}`);
    if (!info.isFile()) refuse(`not a regular file: ${path}`);
  }

  for (const name of ROOT_FILES) {
    const path = join(SOURCE_ROOT, name);
    const info = await lstatOrNull(path);
    if (info === null) refuse(`missing catalogue file: ${path}`);
    if (info.isSymbolicLink()) refuse(`refusing symlinked catalogue file: ${path}`);
    if (!info.isFile()) refuse(`not a regular file: ${path}`);
  }
}

/**
 * Confirms the server still resolves the paths this package lays out.
 *
 * The layout is only correct while `main.ts` imports `./api.ts` and serves
 * `../app/build/web`, and `api.ts` imports `./static.ts` and reads the two
 * catalogue files from the parent directory. If any of those move, the package
 * would copy the right files into the wrong shape and fail at runtime, so it is
 * checked here instead.
 */
async function assertServerLayout() {
  const main = await readText(join(SERVER_DIR, 'main.ts'));
  const api = await readText(join(SERVER_DIR, 'api.ts'));
  const staticSource = await readText(join(SERVER_DIR, 'static.ts'));

  if (!main.includes("from './api.ts'")) {
    refuse("server/main.ts no longer imports './api.ts'");
  }
  if (!main.includes("'../app/build/web'")) {
    refuse("server/main.ts no longer serves '../app/build/web'");
  }
  if (!api.includes("from './static.ts'")) {
    refuse("server/api.ts no longer imports './static.ts'");
  }
  if (!api.includes("'../catalogue.json'")) {
    refuse("server/api.ts no longer reads '../catalogue.json'");
  }
  if (!api.includes("'../enquiry-subjects.json'")) {
    refuse("server/api.ts no longer reads '../enquiry-subjects.json'");
  }
  if (!/export\s+(?:async\s+)?function\s+serve\b/.test(staticSource)) {
    refuse('server/static.ts no longer exports serve()');
  }
}

/**
 * Repeats the catalogue and subject checks `api.ts` performs at startup.
 *
 * `api.ts` throws on an invalid catalogue, which would leave the preview dead
 * with a stack trace. Failing here instead names the file and the reason before
 * anything is written.
 */
async function assertCatalogue() {
  let rows;
  try {
    rows = JSON.parse(await readText(join(SOURCE_ROOT, 'catalogue.json')));
  } catch (error) {
    refuse(`catalogue.json is not valid JSON: ${error.message}`);
  }

  if (!Array.isArray(rows) || rows.length !== 9) {
    refuse(`catalogue.json must hold exactly nine products, found ${Array.isArray(rows) ? rows.length : 'no list'}`);
  }

  const slugs = new Set();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 4 || row.some((cell) => typeof cell !== 'string')) {
      refuse('catalogue.json rows must be [slug, name, tagline, stage]');
    }
    const [slug, name, tagline, stage] = row;
    if (!SLUG_PATTERN.test(slug)) refuse(`catalogue.json has an invalid slug: ${slug}`);
    if (name === '' || tagline === '') refuse(`catalogue.json entry ${slug} is missing copy`);
    if (!STAGES.includes(stage)) refuse(`catalogue.json entry ${slug} has an unknown stage: ${stage}`);
    if (slugs.has(slug)) refuse(`catalogue.json repeats the slug: ${slug}`);
    slugs.add(slug);
  }

  let subjects;
  try {
    subjects = JSON.parse(await readText(join(SOURCE_ROOT, 'enquiry-subjects.json'))).subjects;
  } catch (error) {
    refuse(`enquiry-subjects.json is not valid JSON: ${error.message}`);
  }

  if (!Array.isArray(subjects) || subjects.some((value) => typeof value !== 'string' || !SLUG_PATTERN.test(value))) {
    refuse('enquiry-subjects.json must hold a list of slugs');
  }
  if (new Set(subjects).size !== subjects.length) refuse('enquiry-subjects.json repeats a subject');
  for (const slug of slugs) {
    if (!subjects.includes(slug)) refuse(`enquiry-subjects.json is missing the product ${slug}`);
  }
  if (!subjects.includes('not-sure')) refuse("enquiry-subjects.json is missing 'not-sure'");
}

// --- build walk ------------------------------------------------------------

/**
 * Lists the compiled files to copy, relative to `app/build/web`.
 *
 * Symlinks are refused rather than followed: a link inside a build directory
 * could point anywhere on the machine, and this tool must not copy files from
 * outside the build it was asked to package.
 */
async function planBuild() {
  const files = [];
  let skipped = 0;

  async function walk(dir, prefix) {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

    for (const entry of entries) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;

      if (entry.name.startsWith('.') || /[.]debug([.]|$)/i.test(entry.name) || entry.name === 'debug') {
        skipped += 1;
        continue;
      }
      if (SKIP_SUFFIXES.some((suffix) => entry.name.toLowerCase().endsWith(suffix))) {
        skipped += 1;
        continue;
      }
      if (entry.isSymbolicLink()) refuse(`refusing symlink in the build output: ${rel}`);
      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), rel);
        continue;
      }
      if (!entry.isFile()) refuse(`refusing special file in the build output: ${rel}`);

      const info = await lstat(join(dir, entry.name));
      files.push({ rel, bytes: info.size });
    }
  }

  await walk(BUILD_DIR, '');
  if (files.length === 0) refuse('the build output has no files to package');
  return { files, skipped };
}

// --- copy ------------------------------------------------------------------

/**
 * Writes the package.
 *
 * `COPYFILE_EXCL` means a file can never be silently overwritten, so a
 * destination that somehow gained content mid-run fails instead of mixing two
 * builds. A failure part-way removes what was written, so a refused run leaves
 * no half-package behind for someone to start by mistake.
 */
async function writePackage(dest, buildFiles) {
  const groups = {
    build: { files: 0, bytes: 0 },
    server: { files: 0, bytes: 0 },
    catalogue: { files: 0, bytes: 0 },
  };

  await mkdir(dirname(dest), {recursive:true});
  await mkdir(dest);
  try {

    for (const file of buildFiles) {
      const target = join(dest, 'app', 'build', 'web', file.rel);
      await mkdir(dirname(target), { recursive: true });
      await copyFile(join(BUILD_DIR, file.rel), target, constants.COPYFILE_EXCL);
      groups.build.files += 1;
      groups.build.bytes += file.bytes;
    }

    for (const name of SERVER_FILES) {
      const source = join(SERVER_DIR, name);
      const target = join(dest, 'server', name);
      await mkdir(dirname(target), { recursive: true });
      await copyFile(source, target, constants.COPYFILE_EXCL);
      groups.server.files += 1;
      groups.server.bytes += (await lstat(source)).size;
    }

    for (const name of ROOT_FILES) {
      const source = join(SOURCE_ROOT, name);
      const target = join(dest, name);
      await copyFile(source, target, constants.COPYFILE_EXCL);
      groups.catalogue.files += 1;
      groups.catalogue.bytes += (await lstat(source)).size;
    }
  } catch (error) {
    await rm(dest, { recursive: true, force: true });
    throw error;
  }

  return groups;
}

// --- report ----------------------------------------------------------------

function renderReport(dest, groups, skipped) {
  const files = groups.build.files + groups.server.files + groups.catalogue.files;
  const bytes = groups.build.bytes + groups.server.bytes + groups.catalogue.bytes;
  const skippedNote = skipped === 0 ? '' : ` (${skipped} skipped: maps, debug artefacts, dotfiles)`;

  return [
    'Preview package created.',
    '',
    `  destination  ${dest}`,
    `  build        ${groups.build.files} files, ${formatBytes(groups.build.bytes)}${skippedNote}`,
    `  server       ${groups.server.files} files, ${formatBytes(groups.server.bytes)}`,
    `  catalogue    ${groups.catalogue.files} files, ${formatBytes(groups.catalogue.bytes)}`,
    `  total        ${files} files, ${formatBytes(bytes)}`,
    '',
    'Start it offline (Node 22.18 or newer, for the TypeScript entry point):',
    '',
    `  cd ${dest}`,
    '  node server/main.ts',
    '',
    'Then open http://127.0.0.1:8787',
    '',
    'Intake is closed in this package. FLAGSHIP_LOCAL_INTAKE is unset, so the',
    'enquiry endpoint answers 503 and the site reports that enquiries are not',
    'available on this preview. No database, no `npm install` and no network are',
    'needed for that. Do not set FLAGSHIP_LOCAL_INTAKE unless you have a',
    'disposable database and intend to record real leads.',
  ].join('\n');
}

// --- entry point -----------------------------------------------------------

async function main(argv) {
  const flags = argv.filter((value) => value.startsWith('-'));
  const args = argv.filter((value) => !value.startsWith('-'));

  if (flags.includes('--help') || flags.includes('-h')) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const unknown = flags.filter((flag) => flag !== '--help' && flag !== '-h');
  if (unknown.length > 0) refuse(`unknown option: ${unknown[0]}`);
  if (args.length !== 1) refuse('expected exactly one destination argument');

  const dest = resolve(process.cwd(), args[0]);

  await assertInputs();
  await assertServerLayout();
  await assertCatalogue();

  const resolved = await assertDestination(dest);
  const { files, skipped } = await planBuild();
  const groups = await writePackage(resolved, files);

  process.stdout.write(`${renderReport(resolved, groups, skipped)}\n`);
  return 0;
}

let exitCode;
try {
  exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof Refusal) {
    process.stderr.write(`package-preview refused: ${error.message}\n`);
    exitCode = 1;
  } else {
    process.stderr.write(`package-preview could not run: ${error.message}\n`);
    exitCode = 2;
  }
}
process.exitCode = exitCode;
