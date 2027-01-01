#!/usr/bin/env node

/**
 * Real-browser qualification for the TrillionAI Tech flagship website.
 *
 * Runs the actual Flutter web build in a real Chrome against the real intake
 * server, on 127.0.0.1 only, and asserts what a visitor can actually see and
 * do. Nothing is submitted, no enquiry is created, and no request leaves the
 * machine: every non-loopback request is aborted before it is dispatched.
 *
 *   node platform/flagship/browser/qualify.mjs
 *
 * Prerequisites:
 *   - `flutter build web` has produced platform/flagship/app/build/web
 *   - playwright-core is installed and a Chrome build is available
 *     (`channel: 'chrome'`, or CHROME_PATH, or Playwright's own Chromium)
 *
 * Exit codes:
 *   0  every check passed
 *   1  at least one check failed (each failure is printed with its reason)
 *   2  the build output is missing, so there is nothing to qualify
 *   3  the run exceeded its overall time budget
 */

import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { chromium } from 'playwright-core';

import { website } from '../server/api.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.join(HERE, '..', 'app', 'build', 'web');

/** The three widths the site is qualified at. */
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

/** Below this width the header collapses to a menu button. Mirrors router.dart. */
const WIDE_HEADER = 900;

/** The exact notice the app shows when the catalogue is not accepting enquiries. */
const CLOSED_NOTICE = 'Enquiries are not available on this preview';

/** The Flutter not-found page, reached through an unknown hash route. */
const NOT_FOUND_TEXT = 'That page is not here';

/** Every published page that must redirect to its hash route. */
const PUBLIC_PAGES = [
  '/ecosystem',
  '/products',
  '/services',
  '/solutions',
  '/industries',
  '/portfolio',
  '/about',
  '/faq',
  '/contact',
  '/privacy',
  '/terms',
];

/** No single check may hang the run. */
const STEP_TIMEOUT = 60000;

/** The whole run gives up here rather than stalling a CI job. */
const TOTAL_BUDGET = 600000;

const passes = [];
const failures = [];

// ------------------------------------------------------------------ helpers

const firstLine = (error) =>
  String(error?.message ?? error).split('\n')[0].slice(0, 300);

const excerpt = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, 400);

function assertEqual(actual, expected, what) {
  if (actual !== expected) {
    throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function assertTrue(condition, message) {
  if (!condition) throw new Error(message);
}

/** Race a step against its own budget so one stuck wait cannot stall the run. */
function withTimeout(promise, ms, label) {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} exceeded its ${ms}ms step budget`)), ms);
    timer.unref?.();
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

/** Run one named check, record the outcome, never throw out of the runner. */
async function step(name, body) {
  const started = Date.now();
  try {
    await withTimeout(body(), STEP_TIMEOUT, name);
    passes.push(name);
    console.log(`  PASS  ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    const reason = firstLine(error);
    failures.push({ name, reason });
    console.log(`  FAIL  ${name} (${Date.now() - started}ms)`);
    console.log(`        ${reason}`);
  }
}

// ----------------------------------------------------------------- semantics

/**
 * Turn on Flutter's semantics tree, once.
 *
 * Flutter web paints to a canvas and exposes nothing to a screen reader (or to
 * Playwright) until its accessibility placeholder is activated. Playwright's
 * selector engine pierces open shadow roots, so the placeholder inside
 * flutter-view's shadow tree is reachable without manual traversal.
 *
 * Idempotent: a hash-only route change keeps the tree switched on, so the
 * second call is a no-op rather than a failed click on a detached placeholder.
 */
async function enableSemantics(page) {
  await page.waitForSelector('flutter-view, flt-glass-pane', { timeout: 30000 });

  if ((await page.locator('flt-semantics').count()) > 0) return;

  const placeholder = page.locator('flt-semantics-placeholder');
  await placeholder.waitFor({ state: 'attached', timeout: 15000 });

  try {
    await placeholder.click({ force: true, timeout: 10000 });
  } catch {
    // The placeholder is a 1x1 offscreen target; a synthetic click is the
    // fallback when the real pointer cannot land on it.
    await placeholder.evaluate((node) => node.click());
  }

  await page.waitForSelector('flt-semantics', { timeout: 15000 });
}

/**
 * Everything the semantics tree exposes, as one searchable string.
 *
 * Read from the `flt-semantics` nodes themselves rather than document.body, so
 * the canvas, the loader and the script tags never pollute the result.
 */
async function semanticsText(page) {
  const parts = await page.locator('flt-semantics').evaluateAll((nodes) =>
    nodes.map((node) => {
      const label = node.getAttribute('aria-label') ?? '';
      const title = node.getAttribute('title') ?? '';
      const text = node.textContent ?? '';
      return [label, title, text].filter(Boolean).join(' ');
    }),
  );
  return parts.join('\n');
}

/** Poll the semantics tree until `needle` appears, or fail with what was there. */
async function waitForText(page, needle, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let seen = '';
  while (Date.now() < deadline) {
    seen = await semanticsText(page);
    if (seen.includes(needle)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(
    `text ${JSON.stringify(needle)} never appeared; semantics held: ${excerpt(seen)}`,
  );
}

/**
 * Is a control exposed under `name`?
 *
 * Flutter surfaces a tooltip or label as `aria-label` on the semantics node,
 * and sometimes as a plain `title`. Both are checked, plus the semantics text
 * itself, so the assertion never depends on a CSS class or a body attribute.
 */
async function hasAccessibleName(page, name) {
  const locators = [
    page.getByLabel(name, { exact: true }),
    page.getByTitle(name, { exact: true }),
    page.locator(`[aria-label="${name}"]`),
    page.locator(`[title="${name}"]`),
  ];
  for (const locator of locators) {
    if ((await locator.count()) > 0) return true;
  }
  return (await semanticsText(page)).includes(name);
}

async function waitForAccessibleName(page, name, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await hasAccessibleName(page, name)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(
    `no control exposed the name ${JSON.stringify(name)}; semantics held: ${excerpt(await semanticsText(page))}`,
  );
}

/**
 * Click the control a screen reader would call `name`.
 *
 * `which` picks the first or last match, because the mobile sheet and the
 * footer can both contain the same label.
 */
async function clickName(page, name, which = 'first') {
  const builders = [
    () => page.getByRole('button', { name, exact: true }),
    () => page.getByLabel(name, { exact: true }),
    () => page.getByTitle(name, { exact: true }),
    () => page.locator(`[aria-label="${name}"]`),
    () => page.getByText(name, { exact: true }),
  ];

  const reasons = [];
  for (const build of builders) {
    const locator = which === 'last' ? build().last() : build().first();
    try {
      await locator.waitFor({ state: 'visible', timeout: 5000 });
      await locator.click({ timeout: 5000 });
      return;
    } catch (error) {
      reasons.push(firstLine(error));
    }
  }
  throw new Error(
    `nothing clickable named ${JSON.stringify(name)}: ${reasons.join(' | ')}; semantics held: ${excerpt(await semanticsText(page))}`,
  );
}

// ---------------------------------------------------------------- navigation

/** The route the browser is actually showing, as Flutter's hash strategy writes it. */
const currentHash = (page) => new URL(page.url()).hash;

async function waitForHash(page, expected, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let seen = '';
  while (Date.now() < deadline) {
    seen = currentHash(page);
    if (seen === expected) return;
    await page.waitForTimeout(150);
  }
  throw new Error(`url hash: expected ${JSON.stringify(expected)}, got ${JSON.stringify(seen)}`);
}

/** Assert the rendered page does not scroll sideways. */
async function assertFitsViewport(page, label) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return Math.max(doc.scrollWidth, body?.scrollWidth ?? 0) - window.innerWidth;
  });
  assertTrue(overflow <= 1, `${label}: horizontal overflow of ${overflow}px`);
}

// -------------------------------------------------------------- environment

function isLoopback(url, origin) {
  if (/^(data|blob|about):/i.test(url)) return true;
  try {
    return new URL(url).origin === origin;
  } catch {
    return false;
  }
}

/**
 * Start the intake server.
 *
 * `website()` already returns a listening-capable http.Server, so it is used
 * directly: there is no handler to wrap and no second server to create.
 */
function startServer() {
  const server = website(undefined, undefined, realpathSync(WEB_ROOT));
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('server did not report a port'));
        return;
      }
      resolve({ server, origin: `http://127.0.0.1:${address.port}` });
    });
  });
}

async function launchBrowser() {
  const args = ['--disable-dev-shm-usage'];
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    // Chrome refuses to start as root without this. The run is local and
    // isolated, so the sandbox it disables is not protecting anything here.
    args.push('--no-sandbox');
  }

  const attempts = [];
  if (process.env.CHROME_PATH) attempts.push({ executablePath: process.env.CHROME_PATH });
  attempts.push({ channel: 'chrome' });
  attempts.push({});

  const reasons = [];
  for (const options of attempts) {
    try {
      return await chromium.launch({ headless: true, args, ...options });
    } catch (error) {
      reasons.push(firstLine(error));
    }
  }
  throw new Error(`no Chrome available: ${reasons.join(' | ')}`);
}

// ---------------------------------------------------------------- the checks

async function qualifyViewport(browser, origin, viewport) {
  console.log(`\n${viewport.name} ${viewport.width}x${viewport.height}`);

  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    // A service worker would serve a stale build and hide a real regression.
    serviceWorkers: 'block',
  });

  // Abort anything that is not this loopback origin before it is dispatched,
  // so the run cannot make a live call even by accident.
  const blocked = new Set();
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (isLoopback(url, origin)) return route.continue();
    let key = url;
    try {
      key = new URL(url).origin;
    } catch {
      /* keep the raw url as the key */
    }
    blocked.add(key);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(firstLine(error)));

  try {
    await step(`${viewport.name}: the catalogue is closed, so the notice is expected`, async () => {
      const response = await fetch(`${origin}/api/v1/catalogue`);
      assertEqual(response.status, 200, 'catalogue status');
      const body = await response.json();
      assertEqual(body.version, 1, 'catalogue version');
      assertEqual(body.acceptingEnquiries, false, 'acceptingEnquiries');
      assertEqual(body.checkout, false, 'checkout');
      assertEqual(body.products.length, 9, 'product count');
    });

    await step(`${viewport.name}: a direct product URL redirects to its hash route`, async () => {
      const response = await fetch(`${origin}/products/appforge`, { redirect: 'manual' });
      assertEqual(response.status, 302, 'redirect status');
      assertEqual(response.headers.get('location'), '/#/products/appforge', 'redirect target');
      assertEqual(
        response.headers.get('x-robots-tag'),
        'noindex, nofollow',
        'redirect is kept out of search',
      );
    });

    await step(`${viewport.name}: every published page redirects to its hash route`, async () => {
      for (const route of PUBLIC_PAGES) {
        const response = await fetch(`${origin}${route}`, { redirect: 'manual' });
        assertEqual(response.status, 302, `${route} status`);
        assertEqual(response.headers.get('location'), `/#${route}`, `${route} target`);
      }
    });

    await step(`${viewport.name}: an unpublished path answers a plain 404`, async () => {
      const response = await fetch(`${origin}/no-such-page`, { redirect: 'manual' });
      assertEqual(response.status, 404, 'unknown path status');
    });

    await step(`${viewport.name}: the home page renders and fits the viewport`, async () => {
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, 'TrillionAI');
      await assertFitsViewport(page, 'home');
    });

    await step(`${viewport.name}: the deep link renders the product page`, async () => {
      await page.goto(`${origin}/products/appforge`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForHash(page, '#/products/appforge');
      await waitForText(page, 'AppForge');
      await waitForText(page, 'Register interest');
    });

    await step(`${viewport.name}: a reload keeps the same page`, async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForHash(page, '#/products/appforge');
      await waitForText(page, 'AppForge');
      await waitForText(page, 'Register interest');
    });

    await step(`${viewport.name}: Register interest shows the closed-enquiry notice`, async () => {
      await clickName(page, 'Register interest');
      await waitForText(page, CLOSED_NOTICE);
      // Close the dialog before anything else is clicked.
      await clickName(page, 'Close');
      await page.waitForTimeout(400);
    });

    await step(
      `${viewport.name}: the appearance toggle reports the state it will switch to`,
      async () => {
        await waitForAccessibleName(page, 'Switch to light appearance');
        await clickName(page, 'Switch to light appearance');
        await waitForAccessibleName(page, 'Switch to dark appearance');
        await clickName(page, 'Switch to dark appearance');
        await waitForAccessibleName(page, 'Switch to light appearance');
      },
    );

    const needsMenu = viewport.width < WIDE_HEADER;

    await step(
      `${viewport.name}: ${needsMenu ? 'the menu' : 'the header'} opens the products list`,
      async () => {
        if (needsMenu) {
          await clickName(page, 'Open menu');
          await page.waitForTimeout(500);
        }
        // The sheet is the last thing in the tree; the footer also says
        // "Products", so the sheet's entry is the last match.
        await clickName(page, 'Products', needsMenu ? 'last' : 'first');
        await waitForHash(page, '#/products');
        await waitForText(page, 'AppForge');
        await assertFitsViewport(page, 'products list');
      },
    );

    await step(`${viewport.name}: history back returns to the product page`, async () => {
      const navigation = page.goBack({ waitUntil: 'commit', timeout: 15000 }).catch(() => null);
      await waitForHash(page, '#/products/appforge');
      await navigation;
      await waitForText(page, 'Register interest');
    });

    await step(`${viewport.name}: history forward returns to the products list`, async () => {
      const navigation = page.goForward({ waitUntil: 'commit', timeout: 15000 }).catch(() => null);
      await waitForHash(page, '#/products');
      await navigation;
      await waitForText(page, 'AppForge');
    });

    await step(`${viewport.name}: an unknown hash route shows the not-found page`, async () => {
      // A hash-only goto may be treated as same-document, so reload to be sure
      // the route is resolved from a cold start.
      await page.goto(`${origin}/#/no-such-page`, { waitUntil: 'commit' }).catch(() => {});
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, NOT_FOUND_TEXT);
    });

    await step(`${viewport.name}: no request left the loopback origin`, async () => {
      assertEqual([...blocked].join(', '), '', 'blocked external origins');
    });

    await step(`${viewport.name}: no uncaught page errors`, async () => {
      assertEqual(pageErrors.join(' | '), '', 'uncaught page errors');
    });
  } finally {
    await context.close().catch(() => {});
  }
}

// -------------------------------------------------------------------- runner

async function main() {
  if (!existsSync(path.join(WEB_ROOT, 'index.html'))) {
    console.error(`No Flutter web build at ${WEB_ROOT}`);
    console.error('Run `flutter build web` in platform/flagship/app first.');
    process.exit(2);
  }

  let finished = false;
  const budget = setTimeout(() => {
    if (finished) return;
    console.error(`\nQualification exceeded its ${TOTAL_BUDGET}ms budget.`);
    process.exit(3);
  }, TOTAL_BUDGET);
  budget.unref();

  let server;
  let browser;
  try {
    const started = await startServer();
    server = started.server;
    const { origin } = started;
    console.log(`Serving ${realpathSync(WEB_ROOT)} at ${origin}`);

    browser = await launchBrowser();
    for (const viewport of VIEWPORTS) {
      await qualifyViewport(browser, origin, viewport);
    }
  } catch (error) {
    failures.push({ name: 'runner', reason: firstLine(error) });
    console.error(`\nRunner stopped: ${firstLine(error)}`);
  } finally {
    finished = true;
    clearTimeout(budget);
    if (browser) await browser.close().catch(() => {});
    if (server) {
      await new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    }
  }

  console.log(`\n${passes.length} passed, ${failures.length} failed`);

  if (failures.length) {
    console.log('\nFailures');
    for (const failure of failures) console.log(`  - ${failure.name}\n    ${failure.reason}`);
    process.exit(1);
  }
  process.exit(0);
}

await main();
