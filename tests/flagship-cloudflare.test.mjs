import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { buildCloudflareRelease, verifyCloudflareRelease } from '../platform/flagship/browser/cloudflare-package.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BROWSER = join(REPO, 'platform/flagship/browser');
const SERVER = join(REPO, 'platform/flagship/server');
const BUILDER = join(BROWSER, 'cloudflare-package.mjs');
const run = promisify(execFile);

/** The server files the preview packager requires; the fixture copies them verbatim. */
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

const SHELL = `<!doctype html>
<html lang="en-NZ">
<head>
  <base href="$FLUTTER_BASE_HREF">
  <meta charset="utf-8">
  <meta name="robots" content="noindex,nofollow">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="Preview TrillionAI Tech software ecosystem in New Zealand. Purchases are closed.">
  <title>TrillionAI Tech — New Zealand</title>
</head>
<body>
  <script src="flutter_bootstrap.js" async></script>
</body>
</html>
`;

// The real catalogue slugs: trillionengine and trillionos-security, not engine/security.
const PRODUCTS = [
  ['appforge', 'AppForge', 'Build apps', 'in_development'],
  ['marketing', 'TrillionAI Marketing', 'Reach customers', 'in_development'],
  ['manager', 'TrillionAI Manager', 'Run operations', 'in_development'],
  ['testlab', 'TrillionAI TestLab', 'Verify software', 'in_development'],
  ['trillionengine', 'TrillionEngine', 'Create games', 'planned'],
  ['audit', 'TrillionAI Audit', 'Audit systems', 'in_development'],
  ['observability', 'TrillionAI Observability', 'Watch reliability', 'in_development'],
  ['education', 'TrillionAI Education', 'Learn with AI', 'planned'],
  ['trillionos-security', 'TrillionOS-Security', 'Protect systems', 'in_development'],
];

const BUILD_FILES = {
  'index.html': SHELL,
  'main.dart.js': 'console.log("compiled");\n',
  'flutter_bootstrap.js': '// bootstrap\n',
  'flutter_service_worker.js': '// service worker\n',
  'version.json': '{"version":"1.0.0"}\n',
  'assets/assets/brand/hero.jpg': 'hero-bytes',
  'assets/assets/cards/appforge.jpg': 'card-bytes',
  'assets/assets/fonts/roboto.ttf': 'font-bytes',
  'main.dart.js.map': '{"version":3}',
  '.DS_Store': 'x',
};

const ROUTE_FILES = [
  '/assets/assets/brand/hero.jpg',
  '/assets/assets/cards/appforge.jpg',
  '/assets/assets/fonts/roboto.ttf',
  '/flutter_bootstrap.js',
  '/flutter_service_worker.js',
  '/main.dart.js',
  '/version.json',
];

const HERO_FILE = 'app/build/web/assets/assets/brand/hero.jpg';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function writeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) {
    const target = join(root, ...rel.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

/** A throwaway repository that matches the layout the builder expects. */
async function fixture(overrides = {}) {
  const root = await mkdtemp(join(tmpdir(), 'flagship-cf-'));
  const repo = join(root, 'repo');
  const flagship = join(repo, 'platform/flagship');

  // The real server files the preview packager requires, copied verbatim so the
  // fixture matches the repository layout. overrides.flagship can replace any.
  for (const name of SERVER_FILES) {
    const target = join(flagship, 'server', name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(SERVER, name), target);
  }

  await writeTree(flagship, {
    'catalogue.json': JSON.stringify(overrides.products ?? PRODUCTS),
    'enquiry-subjects.json': JSON.stringify({
      subjects: [...PRODUCTS.map((row) => row[0]), 'not-sure', 'website-development'],
    }),
    ...(overrides.flagship ?? {}),
  });

  // The real packager and routing modules are copied in, so the builder is
  // exercised against the code it ships with rather than a stub.
  for (const name of ['package-preview.mjs', 'domain-plan.mjs', 'storefront-entry.mjs']) {
    const target = join(flagship, 'browser', name);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(BROWSER, name), target);
  }

  await writeTree(join(flagship, 'app/build/web'), overrides.build ?? BUILD_FILES);
  return { root, repo, flagship, dest: join(root, 'out') };
}

async function editManifest(dest, edit) {
  const path = join(dest, 'release-manifest.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  edit(manifest);
  await writeFile(path, JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

function recomputeTotals(manifest) {
  manifest.totals = {
    files: manifest.files.length,
    bytes: manifest.files.reduce((sum, file) => sum + (Number.isInteger(file.bytes) ? file.bytes : 0), 0),
  };
}

test('builds an inert, deterministic package from the staged web output', async () => {
  const fx = await fixture();
  try {
    const first = await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    const paths = first.manifest.files.map((file) => file.path);

    assert.deepEqual(paths, [...paths].sort(), 'manifest paths are sorted');
    assert.equal(first.manifest.package, 'trillionaitech-flagship-cloudflare-release');
    assert.equal(first.manifest.version, 1);
    assert.equal(first.manifest.domain, 'trillionaitech.com');
    assert.equal(first.manifest.entrypoint, null, 'the serving handler is deferred');

    // The fixed inventory: the apex page, the two modules and the compiled files.
    assert.deepEqual(first.manifest.routes, {
      homepage: '/',
      reserved: ['/index.html'],
      pages: ['/'],
      modules: ['/domain-plan.mjs', '/storefront-entry.mjs'],
      files: ROUTE_FILES,
    });

    // Only the staged app/build/web contents, the two modules and the manifest.
    assert.deepEqual(paths, [
      'app/build/web/assets/assets/brand/hero.jpg',
      'app/build/web/assets/assets/cards/appforge.jpg',
      'app/build/web/assets/assets/fonts/roboto.ttf',
      'app/build/web/flutter_bootstrap.js',
      'app/build/web/flutter_service_worker.js',
      'app/build/web/index.html',
      'app/build/web/main.dart.js',
      'app/build/web/version.json',
      'domain-plan.mjs',
      'storefront-entry.mjs',
    ]);

    // Source maps and dotfiles were dropped by the preview packager and never staged.
    assert.ok(!paths.some((path) => path.endsWith('.map')), 'no source maps');
    assert.ok(!paths.some((path) => path.split('/').some((part) => part.startsWith('.'))), 'no dotfiles');
    assert.ok(!paths.some((path) => /^(?:server|outbox|docs|tests)\//.test(path)), 'no server output');
    assert.ok(!paths.some((path) => /\.(?:ts|tsx|sql|sh)$/.test(path)), 'no source files');

    // The apex homepage carries the share metadata, keeps noindex and hands the
    // bootstrap to the storefront entry.
    const homepage = await readFile(join(fx.dest, 'app/build/web/index.html'), 'utf8');
    assert.match(homepage, /<link rel="canonical" href="https:\/\/trillionaitech\.com\/">/);
    assert.match(homepage, /<meta property="og:image" content="https:\/\/trillionaitech\.com\/assets\/assets\/brand\/hero\.jpg">/);
    assert.match(homepage, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(homepage, /<meta name="robots" content="noindex,nofollow">/);
    assert.match(homepage, /<script type="module" src="\/storefront-entry\.mjs"><\/script>/);
    assert.doesNotMatch(homepage, /flutter_bootstrap\.js/);

    // The modules are the repository copies, unchanged.
    for (const name of ['domain-plan.mjs', 'storefront-entry.mjs']) {
      const shipped = await readFile(join(fx.dest, name));
      const source = await readFile(join(BROWSER, name));
      assert.equal(sha256(shipped), sha256(source), `${name} is an exact copy`);
    }

    // No Fly.io origin anywhere in the package.
    const all = (await Promise.all(paths
      .filter((path) => /\.(?:mjs|js|json|html)$/.test(path))
      .map((path) => readFile(join(fx.dest, ...path.split('/')), 'utf8')))).join('\n');
    assert.doesNotMatch(all, /fly\.io/i, 'nothing forwards to Fly');

    // The manifest matches the files on disk.
    const verified = await verifyCloudflareRelease(fx.dest);
    assert.equal(verified.ok, true, verified.problems.join('; '));
    assert.equal(verified.files, first.manifest.files.length);
    assert.equal(verified.bytes, first.manifest.totals.bytes);

    // A second build produces byte-identical files and an identical manifest.
    const second = await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: join(fx.root, 'out2') });
    assert.deepEqual(second.manifest.files, first.manifest.files, 'deterministic manifest');
    const manifestA = await readFile(join(fx.dest, 'release-manifest.json'));
    const manifestB = await readFile(join(fx.root, 'out2', 'release-manifest.json'));
    assert.equal(sha256(manifestA), sha256(manifestB), 'deterministic manifest bytes');
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification reports tampering, unlisted files and a lost homepage', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    await writeFile(join(fx.dest, 'app/build/web/main.dart.js'), 'tampered');
    await writeFile(join(fx.dest, 'stray.mjs'), 'export const stray = 1;\n');

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.some((problem) => problem.startsWith('size mismatch: app/build/web/main.dart.js')));
    assert.ok(result.problems.some((problem) => problem.startsWith('sha256 mismatch: app/build/web/main.dart.js')));
    assert.ok(result.problems.some((problem) => problem.startsWith('unlisted file: stray.mjs')));

    // A homepage that lost its prepared metadata is reported, not accepted.
    const clean = await fixture();
    try {
      await buildCloudflareRelease({ sourceRoot: clean.flagship, dest: clean.dest });
      const homepagePath = join(clean.dest, 'app/build/web/index.html');
      const html = await readFile(homepagePath, 'utf8');
      await writeFile(homepagePath, html.replace('<meta name="robots" content="noindex,nofollow">', ''));
      const manifestPath = join(clean.dest, 'release-manifest.json');
      const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
      const entry = manifest.files.find((file) => file.path === 'app/build/web/index.html');
      const bytes = await readFile(homepagePath);
      entry.bytes = bytes.length;
      entry.sha256 = sha256(bytes);
      manifest.totals.bytes = manifest.files.reduce((sum, file) => sum + file.bytes, 0);
      await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

      const checked = await verifyCloudflareRelease(clean.dest);
      assert.equal(checked.ok, false);
      assert.ok(checked.problems.includes('homepage lost its noindex robots meta'));
    } finally {
      await rm(clean.root, { recursive: true, force: true });
    }
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification rejects unsafe, duplicate and conflicting manifest paths before reading files', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    // A file outside the package that a traversal path would reach if it were read.
    await writeFile(join(fx.root, 'outside.txt'), 'outside');

    await editManifest(fx.dest, (manifest) => {
      const first = manifest.files[0];
      manifest.files.push(
        { path: '../outside.txt', bytes: 7, sha256: sha256('outside') },
        { path: '/etc/passwd', bytes: 1, sha256: 'a'.repeat(64) },
        { path: 'app/build/web/../escape', bytes: 1, sha256: 'a'.repeat(64) },
        { path: 'app/build/web\\main.dart.js', bytes: 1, sha256: 'a'.repeat(64) },
        { ...first },
        { path: 'app/build/web/main.dart.js/child', bytes: 1, sha256: 'a'.repeat(64) },
      );
      recomputeTotals(manifest);
    });

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.includes('unsafe manifest path: ../outside.txt'));
    assert.ok(result.problems.includes('unsafe manifest path: /etc/passwd'));
    assert.ok(result.problems.includes('unsafe manifest path: app/build/web/../escape'));
    assert.ok(result.problems.includes('unsafe manifest path: app/build/web\\main.dart.js'));
    assert.ok(result.problems.includes('duplicate manifest path: app/build/web/assets/assets/brand/hero.jpg'));
    assert.ok(result.problems.some((problem) => problem.startsWith('conflicting manifest paths:')));
    // The traversal target was never opened, so it is not reported as a size or hash mismatch.
    assert.ok(!result.problems.some((problem) => problem.includes('outside.txt') && !problem.startsWith('unsafe manifest path')));
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification reports missing required files, totals and route mismatches', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    await rm(join(fx.dest, HERO_FILE));
    await editManifest(fx.dest, (manifest) => {
      manifest.files = manifest.files.filter((file) => file.path !== HERO_FILE);
      manifest.routes.files = manifest.routes.files.filter((route) => route !== '/assets/assets/brand/hero.jpg');
      manifest.totals.bytes -= 1;
    });

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.includes(`missing required file: ${HERO_FILE}`));
    assert.ok(result.problems.includes('the route inventory is missing the hero image: /assets/assets/brand/hero.jpg'));
    assert.ok(result.problems.includes('manifest totals do not match the file count'));
    assert.ok(result.problems.includes('manifest totals do not match the file sizes'));
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification reports duplicate routes and routes without packaged files', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    await editManifest(fx.dest, (manifest) => {
      manifest.routes.files.push('/main.dart.js', '/assets/missing.png');
    });

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.includes('duplicate route in the inventory: /main.dart.js'));
    assert.ok(result.problems.includes('route inventory names an unpackaged file: /assets/missing.png'));
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification refuses symlinked ancestors instead of reading through them', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    const assets = join(fx.dest, 'app/build/web/assets');
    const moved = join(fx.root, 'moved-assets');
    await rename(assets, moved);
    await symlink(moved, assets);

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.includes('symlinked path: app/build/web/assets'));
    assert.ok(!result.problems.some((problem) => problem.startsWith('sha256 mismatch')), 'nothing is read through the link');
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('verification reports invalid entry metadata and missing files', async () => {
  const fx = await fixture();
  try {
    await buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest });
    await rm(join(fx.dest, 'app/build/web/version.json'));
    await editManifest(fx.dest, (manifest) => {
      const entry = manifest.files.find((file) => file.path === 'app/build/web/main.dart.js');
      entry.sha256 = 'not-a-hash';
      const other = manifest.files.find((file) => file.path === 'app/build/web/version.json');
      other.bytes = -1;
    });

    const result = await verifyCloudflareRelease(fx.dest);
    assert.equal(result.ok, false);
    assert.ok(result.problems.includes('invalid sha256 for app/build/web/main.dart.js'));
    assert.ok(result.problems.includes('invalid size for app/build/web/version.json'));

    // Once the metadata is valid again, the missing file is reported.
    const clean = await fixture();
    try {
      await buildCloudflareRelease({ sourceRoot: clean.flagship, dest: clean.dest });
      await rm(join(clean.dest, 'app/build/web/version.json'));
      const missing = await verifyCloudflareRelease(clean.dest);
      assert.equal(missing.ok, false);
      assert.ok(missing.problems.includes('missing file: app/build/web/version.json'));
    } finally {
      await rm(clean.root, { recursive: true, force: true });
    }
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('refuses unsafe destinations', async () => {
  const fx = await fixture();
  try {
    await mkdir(fx.dest);
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: fx.flagship, dest: fx.dest }),
      /destination already exists/,
    );
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: fx.flagship, dest: join(fx.flagship, 'inside') }),
      /nested output/,
    );
    // A symlinked parent that resolves back into the source tree is refused.
    await symlink(fx.flagship, join(fx.root, 'alias'));
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: fx.flagship, dest: join(fx.root, 'alias', 'out') }),
      /nested output/,
    );
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});

test('refuses symlinks, secrets, collisions and incomplete builds, and drops debug output', async () => {
  const symlinked = await fixture();
  try {
    await symlink(
      join(symlinked.flagship, 'app/build/web/main.dart.js'),
      join(symlinked.flagship, 'app/build/web/linked.js'),
    );
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: symlinked.flagship, dest: symlinked.dest }),
      /refusing symlink/,
    );
  } finally {
    await rm(symlinked.root, { recursive: true, force: true });
  }

  const secret = await fixture({ build: { ...BUILD_FILES, 'credentials.json': '{"token":"x"}' } });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: secret.flagship, dest: secret.dest }),
      /secret-looking file/,
    );
  } finally {
    await rm(secret.root, { recursive: true, force: true });
  }

  const collision = await fixture({ build: { ...BUILD_FILES, 'storefront-entry.mjs': '// clash' } });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: collision.flagship, dest: collision.dest }),
      /collides with a release path/,
    );
  } finally {
    await rm(collision.root, { recursive: true, force: true });
  }

  // package-preview.mjs skips debug/ before staging, so it never reaches the release.
  const debug = await fixture({ build: { ...BUILD_FILES, 'debug/extra.js': '// debug' } });
  try {
    const built = await buildCloudflareRelease({ sourceRoot: debug.flagship, dest: debug.dest });
    const paths = built.manifest.files.map((file) => file.path);
    assert.ok(!paths.some((path) => path.includes('debug')), 'debug output is skipped before staging');
    await assert.rejects(access(join(debug.dest, 'app/build/web/debug/extra.js')), { code: 'ENOENT' });
    const verified = await verifyCloudflareRelease(debug.dest);
    assert.equal(verified.ok, true, verified.problems.join('; '));
  } finally {
    await rm(debug.root, { recursive: true, force: true });
  }

  const incomplete = await fixture({ build: { 'index.html': SHELL, 'flutter_bootstrap.js': '// b\n' } });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: incomplete.flagship, dest: incomplete.dest }),
      /missing main\.dart\.js/,
    );
  } finally {
    await rm(incomplete.root, { recursive: true, force: true });
  }

  const serverOutput = await fixture({ build: { ...BUILD_FILES, 'leak.ts': 'export const x = 1;' } });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: serverOutput.flagship, dest: serverOutput.dest }),
      /server output/,
    );
  } finally {
    await rm(serverOutput.root, { recursive: true, force: true });
  }
});

test('refuses an invalid catalogue or a shell that cannot be prepared', async () => {
  const short = await fixture({ products: PRODUCTS.slice(0, 8) });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: short.flagship, dest: short.dest }),
      /exactly nine products/,
    );
  } finally {
    await rm(short.root, { recursive: true, force: true });
  }

  const badStage = await fixture({
    products: PRODUCTS.map((row, index) => (index === 0 ? [row[0], row[1], row[2], 'live'] : row)),
  });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: badStage.flagship, dest: badStage.dest }),
      /unknown stage/,
    );
  } finally {
    await rm(badStage.root, { recursive: true, force: true });
  }

  const noBootstrap = await fixture({
    build: { ...BUILD_FILES, 'index.html': SHELL.replace('<script src="flutter_bootstrap.js" async></script>', '') },
  });
  try {
    await assert.rejects(
      buildCloudflareRelease({ sourceRoot: noBootstrap.flagship, dest: noBootstrap.dest }),
      /cannot be prepared for the apex/,
    );
  } finally {
    await rm(noBootstrap.root, { recursive: true, force: true });
  }
});

test('the CLI builds, verifies and refuses with the right exit codes', async () => {
  const fx = await fixture();
  try {
    const built = await run(process.execPath, [BUILDER, '--source', fx.flagship, fx.dest]);
    assert.match(built.stdout, /Cloudflare release package created\./);
    assert.match(built.stdout, /Nothing was uploaded or deployed\./);

    const verified = await run(process.execPath, [BUILDER, '--verify', fx.dest]);
    assert.match(verified.stdout, /^Verified \d+ files/);

    await assert.rejects(run(process.execPath, [BUILDER, '--source', fx.flagship, fx.dest]), (error) => {
      assert.equal(error.code, 1);
      assert.match(error.stderr, /cloudflare-package refused: destination already exists/);
      return true;
    });
  } finally {
    await rm(fx.root, { recursive: true, force: true });
  }
});
