#!/usr/bin/env node
/**
 * TrillionAI Tech — flagship web preflight.
 *
 * Offline gate over the *compiled* Flutter web output. The repository root
 * Dockerfile packages a different, legacy storefront, so a green
 * `flutter build web` is not on its own evidence that the flagship app is what
 * ships. This answers the narrower question: is the artefact on disk actually
 * the flagship site, with its nine products and its own artwork?
 *
 * Reads only, resolved from this file's own URL so it behaves the same from any
 * working directory:
 *
 *   ../app/build/web   compiled Flutter web output
 *   ../catalogue.json  authoritative nine-product catalogue
 *
 * No network, no server, no writes, no uploads.
 *
 * Usage: node preflight.mjs [--json]
 * Exit:  0 pass, 1 checks failed, 2 checker could not run.
 */

import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FLAGSHIP_ROOT = resolve(HERE, '..');
const BUILD_DIR = resolve(FLAGSHIP_ROOT, 'app', 'build', 'web');
const CATALOGUE_FILE = resolve(FLAGSHIP_ROOT, 'catalogue.json');

/**
 * The nine flagship products, in catalogue order.
 *
 * A hard contract rather than something derived from the catalogue: the point
 * is to notice when the shipped artefact advertises a different set of products
 * than the nine the site may present. If a slug is renamed on purpose, update
 * it here too.
 */
const EXPECTED_SLUGS = Object.freeze([
  'appforge',
  'marketing',
  'manager',
  'testlab',
  'trillionengine',
  'audit',
  'observability',
  'education',
  'trillionos-security',
]);

/** Stages the public catalogue may carry. Nothing here may read as released. */
const ALLOWED_STAGES = Object.freeze(['in_development', 'planned']);
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Below this a card is a placeholder or a truncated download, not artwork. */
const MIN_CARD_BYTES = 1024;
const MIN_MONOGRAM_BYTES = 256;

const CARD_DIR = join('assets', 'assets', 'cards');
const BRAND_DIR = join('assets', 'assets', 'brand');
const HERO_FILE = join(BRAND_DIR, 'hero.jpg');
const MONOGRAM_FILE = join(BRAND_DIR, 'monogram.png');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// --- results ---------------------------------------------------------------

const passed = [];
const failed = [];
const warnings = [];
const assets = [];
const pass = (id, message) => passed.push({ id, message });
const fail = (id, message) => failed.push({ id, message });
const warn = (id, message) => warnings.push({ id, message });

// --- helpers ---------------------------------------------------------------

const group = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function sizeOf(path) {
  try {
    return statSync(path).size;
  } catch {
    return null;
  }
}

function recordAsset(label, path, bytes) {
  assets.push({ label, path, bytes });
}

/** First bytes of a file without pulling a multi-megabyte bundle into memory. */
function headOf(path, length = 512) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const buffer = Buffer.alloc(length);
    const read = readSync(fd, buffer, 0, length, 0);
    return buffer.subarray(0, read);
  } catch {
    return Buffer.alloc(0);
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/** Parse one HTML tag body into a lowercase-keyed attribute map. */
function parseAttributes(source) {
  const attributes = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    attributes[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attributes;
}

/** Every `<tag ...>` in the document, as parsed attribute maps. */
function tags(html, tagName) {
  const found = [];
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
  let match;
  while ((match = pattern.exec(html)) !== null) found.push(parseAttributes(match[1]));
  return found;
}

/**
 * True when a URL leaves this origin. `data:` and `blob:` are inline and stay
 * local; a bare path or fragment is local by definition. Any other scheme, or
 * protocol-relative `//host/...`, would make the preview fetch elsewhere.
 */
function isExternalUrl(value) {
  const url = value.trim();
  if (url === '') return false;
  if (url.startsWith('//')) return true;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
  if (!scheme) return false;
  const name = scheme[1].toLowerCase();
  return name !== 'data' && name !== 'blob';
}

/** `null` when the buffer is a plausible JPEG, otherwise the reason it is not. */
function jpegProblem(buffer, minimumBytes) {
  if (buffer.length === 0) return 'file is empty';
  if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
    return 'missing JPEG start-of-image marker (FF D8 FF)';
  }
  const tail = buffer.subarray(Math.max(0, buffer.length - 64));
  let hasEnd = false;
  for (let i = 0; i + 1 < tail.length; i += 1) {
    if (tail[i] === 0xff && tail[i + 1] === 0xd9) {
      hasEnd = true;
      break;
    }
  }
  if (!hasEnd) return 'missing JPEG end-of-image marker (FF D9) — file looks truncated';
  if (buffer.length < minimumBytes) {
    return `only ${group(buffer.length)} bytes, below the ${group(minimumBytes)}-byte minimum`;
  }
  return null;
}

/** `null` when the buffer is a plausible PNG, otherwise the reason it is not. */
function pngProblem(buffer, minimumBytes) {
  if (buffer.length === 0) return 'file is empty';
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return 'missing PNG signature';
  if (buffer.length < minimumBytes) {
    return `only ${group(buffer.length)} bytes, below the ${group(minimumBytes)}-byte minimum`;
  }
  if (buffer.length < 16 || buffer.toString('latin1', 12, 16) !== 'IHDR') return 'missing IHDR chunk';
  return null;
}

/** Total bytes and file count beneath a directory, ignoring unreadable entries. */
function directorySize(root) {
  let total = 0;
  let files = 0;
  const stack = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) {
        const bytes = sizeOf(full);
        if (bytes !== null) {
          total += bytes;
          files += 1;
        }
      }
    }
  }
  return { total, files };
}

/** Shared image check: records the size, then validates the container. */
function checkImage(label, path, kind, minimumBytes) {
  const bytes = sizeOf(path);
  if (bytes === null) {
    fail(`${kind}-artwork`, `${label} is missing`);
    return;
  }
  recordAsset(label, path, bytes);
  let buffer;
  try {
    buffer = readFileSync(path);
  } catch (error) {
    fail(`${kind}-artwork`, `${label} could not be read: ${error.message}`);
    return;
  }
  const problem =
    kind === 'hero' || kind === 'card'
      ? jpegProblem(buffer, minimumBytes)
      : pngProblem(buffer, minimumBytes);
  if (problem !== null) fail(`${kind}-artwork`, `${label} is not usable: ${problem}`);
  else pass(`${kind}-artwork`, `${label} (${group(bytes)} bytes)`);
  return buffer;
}

// --- build output ----------------------------------------------------------

function checkBuildDirectory() {
  if (!existsSync(BUILD_DIR)) {
    fail(
      'build-directory',
      `compiled web output not found at ${BUILD_DIR} — run "flutter build web" in platform/flagship/app first`,
    );
    return false;
  }
  if (!statSync(BUILD_DIR).isDirectory()) {
    fail('build-directory', `${BUILD_DIR} exists but is not a directory`);
    return false;
  }
  pass('build-directory', 'compiled web output is present');
  return true;
}

function checkEntryPoints() {
  const bootstrap = join(BUILD_DIR, 'flutter_bootstrap.js');
  const bootstrapBytes = sizeOf(bootstrap);
  if (bootstrapBytes === null) fail('bootstrap', 'flutter_bootstrap.js is missing from the build output');
  else if (bootstrapBytes === 0) fail('bootstrap', 'flutter_bootstrap.js is present but empty');
  else {
    recordAsset('flutter_bootstrap.js', bootstrap, bootstrapBytes);
    pass('bootstrap', `flutter_bootstrap.js (${group(bootstrapBytes)} bytes)`);
  }

  const mainDart = join(BUILD_DIR, 'main.dart.js');
  const mainBytes = sizeOf(mainDart);
  if (mainBytes === null) fail('main-dart-js', 'main.dart.js is missing from the build output');
  else if (mainBytes === 0) fail('main-dart-js', 'main.dart.js is present but empty');
  else {
    recordAsset('main.dart.js', mainDart, mainBytes);
    // A dev-server or proxy error page saved under this name would otherwise
    // sail through a size check.
    const head = headOf(mainDart).toString('utf8');
    if (/^\s*<(!doctype|html)/i.test(head)) fail('main-dart-js', 'main.dart.js contains HTML, not compiled JavaScript');
    else pass('main-dart-js', `main.dart.js (${group(mainBytes)} bytes)`);
  }
}

function checkIndexHtml() {
  const path = join(BUILD_DIR, 'index.html');
  const bytes = sizeOf(path);
  if (bytes === null) {
    fail('index-html', 'index.html is missing from the build output');
    return;
  }
  recordAsset('index.html', path, bytes);

  let html;
  try {
    html = readFileSync(path, 'utf8');
  } catch (error) {
    fail('index-html', `index.html could not be read: ${error.message}`);
    return;
  }
  if (html.trim() === '') {
    fail('index-html', 'index.html is empty');
    return;
  }
  pass('index-html', `index.html (${group(bytes)} bytes)`);

  // base href — the site must be served from the root
  const bases = tags(html, 'base');
  const href = (bases[0]?.href ?? '').trim();
  if (bases.length === 0) fail('base-href', 'index.html has no <base href>, so asset paths cannot resolve');
  else if (href === '') fail('base-href', 'index.html has an empty <base href>');
  else if (href.includes('$FLUTTER_BASE_HREF')) {
    fail('base-href', 'index.html still contains the unbuilt $FLUTTER_BASE_HREF placeholder');
  } else if (href !== '/') {
    fail('base-href', `base href is "${href}" but the site must be served from the root ("/")`);
  } else pass('base-href', 'base href is "/"');

  // preview must stay out of search results until the owner publishes
  const robots = tags(html, 'meta').filter((meta) => (meta.name ?? '').toLowerCase() === 'robots');
  const content = robots.map((meta) => (meta.content ?? '').toLowerCase()).join(',');
  if (robots.length === 0) {
    fail('preview-noindex', 'index.html has no <meta name="robots"> — the preview would be indexable');
  } else if (!content.includes('noindex')) {
    fail('preview-noindex', `robots meta is "${content}" but must include noindex while unpublished`);
  } else pass('preview-noindex', `robots meta is "${content}"`);

  // nothing may be fetched from another origin
  const refs = [
    ...tags(html, 'script').map((tag) => ({ kind: 'script', url: tag.src })),
    ...tags(html, 'link').map((tag) => ({ kind: 'link', url: tag.href })),
    ...tags(html, 'img').map((tag) => ({ kind: 'img', url: tag.src })),
    ...tags(html, 'source').map((tag) => ({ kind: 'source', url: tag.src })),
  ].filter((entry) => typeof entry.url === 'string' && isExternalUrl(entry.url));

  const scripts = refs.filter((entry) => entry.kind === 'script');
  const others = refs.filter((entry) => entry.kind !== 'script');
  if (scripts.length > 0) {
    fail('external-script', `index.html loads ${scripts.length} external script(s): ${scripts.map((s) => s.url).join(', ')}`);
  } else pass('external-script', 'no external scripts in index.html');
  if (others.length > 0) {
    fail(
      'external-resource',
      `index.html references ${others.length} external resource(s): ${others.map((e) => `${e.kind} ${e.url}`).join(', ')}`,
    );
  } else pass('external-resource', 'no external stylesheets, images or preconnects');
}

// --- catalogue -------------------------------------------------------------

function checkCatalogue() {
  if (!existsSync(CATALOGUE_FILE)) {
    fail('catalogue-file', `catalogue not found at ${CATALOGUE_FILE}`);
    return null;
  }
  const bytes = sizeOf(CATALOGUE_FILE);
  if (bytes !== null) recordAsset('catalogue.json', CATALOGUE_FILE, bytes);

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(CATALOGUE_FILE, 'utf8'));
  } catch (error) {
    throw new Error(`catalogue.json is not valid JSON: ${error.message}`);
  }
  if (!Array.isArray(parsed)) throw new Error('catalogue.json must be an array of [slug, name, summary, stage] rows');

  const rows = [];
  let shapeOk = true;
  parsed.forEach((row, index) => {
    if (!Array.isArray(row) || row.length < 4 || row.slice(0, 4).some((v) => typeof v !== 'string')) {
      fail('catalogue-shape', `row ${index + 1} is not a [slug, name, summary, stage] tuple of strings`);
      shapeOk = false;
      return;
    }
    rows.push({ slug: row[0], name: row[1], summary: row[2], stage: row[3] });
  });
  if (!shapeOk) return null;

  if (rows.length !== EXPECTED_SLUGS.length) {
    fail('catalogue-count', `catalogue has ${rows.length} products; exactly ${EXPECTED_SLUGS.length} are expected`);
  } else pass('catalogue-count', `${rows.length} products`);

  const slugs = rows.map((row) => row.slug);
  const seen = new Set();
  const duplicates = new Set();
  for (const slug of slugs) {
    if (seen.has(slug)) duplicates.add(slug);
    seen.add(slug);
  }
  if (duplicates.size > 0) fail('catalogue-duplicate-slugs', `duplicate slug(s): ${[...duplicates].join(', ')}`);
  else pass('catalogue-duplicate-slugs', 'all slugs are unique');

  const malformed = slugs.filter((slug) => !SLUG_PATTERN.test(slug));
  if (malformed.length > 0) fail('catalogue-slug-format', `slug(s) are not lowercase kebab-case: ${malformed.join(', ')}`);
  else pass('catalogue-slug-format', 'all slugs are lowercase kebab-case');

  const missing = EXPECTED_SLUGS.filter((slug) => !seen.has(slug));
  const extra = slugs.filter((slug) => !EXPECTED_SLUGS.includes(slug));
  if (missing.length > 0 || extra.length > 0) {
    const parts = [];
    if (missing.length > 0) parts.push(`missing ${missing.join(', ')}`);
    if (extra.length > 0) parts.push(`unexpected ${extra.join(', ')}`);
    fail('catalogue-slugs', `catalogue does not match the nine flagship products: ${parts.join('; ')}`);
  } else pass('catalogue-slugs', 'catalogue matches the nine flagship products');

  const badStage = rows.filter((row) => !ALLOWED_STAGES.includes(row.stage));
  if (badStage.length > 0) {
    fail(
      'catalogue-stage',
      `stage must be one of ${ALLOWED_STAGES.join(' / ')}: ${badStage.map((r) => `${r.slug}="${r.stage}"`).join(', ')}`,
    );
  } else pass('catalogue-stage', `every product is ${ALLOWED_STAGES.join(' or ')}`);

  const blank = rows.filter((row) => row.name.trim() === '' || row.summary.trim() === '');
  if (blank.length > 0) fail('catalogue-copy', `empty name or summary: ${blank.map((r) => r.slug).join(', ')}`);
  else pass('catalogue-copy', 'every product has a name and a summary');

  return rows;
}

// --- artwork ---------------------------------------------------------------

function checkCardArtwork(rows) {
  const digests = new Map();
  let bad = 0;
  for (const row of rows) {
    const label = join(CARD_DIR, `${row.slug}.jpg`);
    const buffer = checkImage(label, join(BUILD_DIR, label), 'card', MIN_CARD_BYTES);
    if (buffer === undefined) {
      bad += 1;
      continue;
    }
    if (jpegProblem(buffer, MIN_CARD_BYTES) !== null) {
      bad += 1;
      continue;
    }
    const digest = createHash('sha256').update(buffer).digest('hex');
    if (digests.has(digest)) warn('card-artwork-duplicate', `${label} is byte-identical to ${digests.get(digest)}`);
    else digests.set(digest, label);
  }
  if (bad === 0) pass('card-artwork', `${rows.length} card JPEGs present and valid`);
}

// --- reporting -------------------------------------------------------------

function totals() {
  let cards = 0;
  let brand = 0;
  for (const asset of assets) {
    if (asset.label.startsWith(CARD_DIR)) cards += asset.bytes;
    else if (asset.label.startsWith(BRAND_DIR)) brand += asset.bytes;
  }
  return { cards, brand, checked: assets.reduce((sum, asset) => sum + asset.bytes, 0) };
}

function renderText(build) {
  const lines = ['TrillionAI Tech — flagship web preflight'];
  lines.push(`  build      ${BUILD_DIR}`);
  lines.push(`  catalogue  ${CATALOGUE_FILE}`);
  lines.push('');

  const findings = [
    ...passed.map((f) => ({ ...f, status: 'PASS' })),
    ...warnings.map((f) => ({ ...f, status: 'WARN' })),
    ...failed.map((f) => ({ ...f, status: 'FAIL' })),
  ];
  const width = findings.reduce((max, f) => Math.max(max, f.id.length), 0);

  lines.push('Checks');
  if (findings.length === 0) lines.push('  (none ran)');
  for (const f of findings) lines.push(`  ${f.status}  ${f.id.padEnd(width)}  ${f.message}`);
  lines.push('');

  lines.push('Assets');
  if (assets.length === 0) lines.push('  (no files measured)');
  else {
    const labelWidth = assets.reduce((max, a) => Math.max(max, a.label.length), 0);
    for (const a of assets) lines.push(`  ${a.label.padEnd(labelWidth)}  ${group(a.bytes).padStart(12)} bytes`);
    const sum = totals();
    lines.push('');
    lines.push(`  ${'cards subtotal'.padEnd(labelWidth)}  ${group(sum.cards).padStart(12)} bytes`);
    lines.push(`  ${'brand subtotal'.padEnd(labelWidth)}  ${group(sum.brand).padStart(12)} bytes`);
    lines.push(`  ${'checked total'.padEnd(labelWidth)}  ${group(sum.checked).padStart(12)} bytes`);
    if (build !== null) {
      const total = `${group(build.total).padStart(12)} bytes (${group(build.files)} files)`;
      lines.push(`  ${'build/web total'.padEnd(labelWidth)}  ${total}`);
    }
  }
  lines.push('');

  const warningNote = warnings.length === 0 ? '' : `, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}`;
  lines.push(`Result: ${failed.length === 0 ? 'PASS' : 'FAIL'} — ${passed.length} passed, ${failed.length} failed${warningNote}`);
  return lines.join('\n');
}

function renderJson(build) {
  const sum = totals();
  return JSON.stringify({
    ok: failed.length === 0,
    build: BUILD_DIR,
    catalogue: CATALOGUE_FILE,
    checks: { passed, failed, warnings },
    assets: {
      files: assets,
      totals: {
        cards: sum.cards,
        brand: sum.brand,
        checked: sum.checked,
        buildBytes: build === null ? null : build.total,
        buildFiles: build === null ? null : build.files,
      },
    },
  });
}

// --- entry point -----------------------------------------------------------

function main(argv) {
  const hasBuild = checkBuildDirectory();
  let build = null;
  if (hasBuild) {
    build = directorySize(BUILD_DIR);
    checkEntryPoints();
    checkIndexHtml();
  }

  const rows = checkCatalogue();
  if (rows !== null) {
    if (hasBuild) {
      checkCardArtwork(rows);
      checkImage(HERO_FILE, join(BUILD_DIR, HERO_FILE), 'hero', MIN_CARD_BYTES);
      checkImage(MONOGRAM_FILE, join(BUILD_DIR, MONOGRAM_FILE), 'monogram', MIN_MONOGRAM_BYTES);
    } else {
      fail('card-artwork', 'skipped: no compiled web output to inspect');
      fail('brand-artwork', 'skipped: no compiled web output to inspect');
    }
  }

  process.stdout.write(`${argv.includes('--json') ? renderJson(build) : renderText(build)}\n`);
  return failed.length === 0 ? 0 : 1;
}

let exitCode;
try {
  exitCode = main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`preflight could not run: ${error.message}\n`);
  exitCode = 2;
}
process.exitCode = exitCode;
