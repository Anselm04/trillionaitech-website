#!/usr/bin/env node

/**
 * Real-browser qualification for the TrillionAI Tech flagship website.
 *
 * This serves the actual Flutter web build through the actual intake server on
 * 127.0.0.1 and drives it in real Chrome, asserting what a visitor can see and
 * do. Nothing is submitted, no enquiry is created, and no request leaves the
 * machine.
 *
 *   node platform/flagship/browser/qualify.mjs
 *
 * Prerequisites:
 *   - `flutter build web` has produced platform/flagship/app/build/web
 *   - playwright-core is installed and a Chrome build is available
 *     (CHROME_PATH, or channel 'chrome', or Playwright's own Chromium)
 *
 * Exit codes:
 *   0  every check passed
 *   1  at least one check failed (each failure printed with its reason)
 *   2  the build output is missing, so there is nothing to qualify
 *   3  the run exceeded its overall time budget
 */

import { existsSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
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

/** The exact notice the app shows when the catalogue is not accepting. */
const CLOSED_NOTICE = 'Enquiries are not available on this preview';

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

const passes = [];
const failures = [];
const observations = [];

// ------------------------------------------------------------------ helpers

const firstLine = (error) =>
  String(error?.message ?? error).split('\n')[0].slice(0, 300);

function assertEqual(actual, expected, what) {
  if (actual !== expected) {
    throw new Error(
      `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function assertTrue(condition, message) {
  if (!condition) throw new Error(message);
}

/** Reject rather than hang, so one stuck check cannot stall the whole run. */
function withTimeout(promise, ms, what) {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

/** Run one named check, record the outcome, never throw out of the runner. */
async function step(name, body) {
  try {
    await withTimeout(body(), 90000, name);
    passes.push(name);
    console.log(`  ok   ${name}`);
  } catch (error) {
    failures.push({ name, reason: firstLine(error) });
    console.log(`  FAIL ${name}\n       ${firstLine(error)}`);
  }
}

/**
 * Switch Flutter's accessibility tree on.
 *
 * Flutter web renders to a canvas and exposes nothing to a screen reader (or to
 * Playwright) until its semantics placeholder is activated. Clicking it is the
 * documented way to enable the tree, so every assertion below is made against
 * what assistive technology would actually receive.
 */
async function enableSemantics(page) {
  await page.waitForSelector('flutter-view, flt-glass-pane', { timeout: 60000 });

  const placeholder = page.locator('flt-semantics-placeholder');
  await placeholder.waitFor({ state: 'attached', timeout: 60000 });

  try {
    await placeholder.click({ force: true, timeout: 10000 });
  } catch {
    // The placeholder is a 1x1 offscreen target; a synthetic click is the
    // fallback when the real pointer cannot land on it.
    await placeholder.evaluate((node) => node.click());
  }

  await page.waitForSelector('flt-semantics', { timeout: 30000 });
  await waitForText(page, 'TrillionAI Tech', 30000);
}

/** Everything the semantics tree currently exposes, as one searchable string. */
async function semanticsText(page) {
  return page.evaluate(() => {
    const host = document.querySelector('flt-semantics-host') ?? document.body;
    const labels = Array.from(host.querySelectorAll('[aria-label]')).map(
      (node) => node.getAttribute('aria-label') ?? '',
    );
    return [host.textContent ?? '', ...labels].join('\n');
  });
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
  const excerpt = seen.replace(/\s+/g, ' ').trim().slice(0, 400);
  throw new Error(`text ${JSON.stringify(needle)} never appeared; semantics held: ${excerpt}`);
}

/**
 * Click the control a screen reader would call `name`.
 *
 * Flutter exposes a button's accessible name either as `aria-label` or as its
 * text content, so both are tried, plus a plain text match as a last resort.
 * `which` picks the first or last match, because the mobile sheet and the
 * footer can both contain the same label.
 */
async function clickName(page, name, which = 'first') {
  const escaped = name.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  const attempts = [
    () => page.getByRole('button', { name, exact: true }),
    () => page.locator(`[aria-label="${escaped}"]`),
    () => page.getByText(name, { exact: true }),
  ];

  for (const build of attempts) {
    const locator = build();
    const count = await locator.count().catch(() => 0);
    if (!count) continue;
    const target = which === 'last' ? locator.nth(count - 1) : locator.first();
    try {
      await target.click({ timeout: 10000 });
      return;
    } catch {
      // Fall through to the next strategy.
    }
  }
  throw new Error(`no clickable control named ${JSON.stringify(name)}`);
}

/** The hash route the app is currently showing. */
function currentHash(page) {
  const url = new URL(page.url());
  return url.hash || '/';
}

// ------------------------------------------------------------------- server

async function startServer() {
  const root = realpathSync(WEB_ROOT);
  const handler = website(undefined, undefined, root);

  const server = createServer((request, response) => {
    Promise.resolve(handler(request, response)).catch((error) => {
      if (!response.headersSent) response.statusCode = 500;
      response.end(`server error: ${firstLine(error)}`);
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  const { port } = server.address();
  return { server, origin: `http://127.0.0.1:${port}` };
}

// ------------------------------------------------------------------ browser

async function launchBrowser() {
  const args = ['--disable-dev-shm-usage'];
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    // Chrome refuses to start as root with its sandbox on; nothing here is
    // browsing untrusted sites, so the sandbox is not protecting anything.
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
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);

  const external = new Set();
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(origin) || /^(data|blob|about):/.test(url)) return;
    try {
      external.add(new URL(url).origin);
    } catch {
      external.add(url);
    }
  });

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

    await step(`${viewport.name}: the deep link renders the product page`, async () => {
      await page.goto(`${origin}/products/appforge`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      assertEqual(currentHash(page), '#/products/appforge', 'hash after redirect');
      await waitForText(page, 'AppForge');
    });

    await step(`${viewport.name}: a reload keeps the visitor on the same page`, async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      assertEqual(currentHash(page), '#/products/appforge', 'hash after reload');
      await waitForText(page, 'AppForge');
    });

    await step(`${viewport.name}: Register interest is honest while the catalogue is closed`, async () => {
      await clickName(page, 'Register interest');
      await waitForText(page, CLOSED_NOTICE);
    });

    await step(`${viewport.name}: back and forward follow the visitor's history`, async () => {
      await page.goBack({ waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await page.goForward({ waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      assertEqual(currentHash(page), '#/products/appforge', 'hash after forward');
    });

    await step(`${viewport.name}: the theme toggle changes the appearance`, async () => {
      const before = await page.evaluate(() => document.body.className);
      await clickName(page, 'Switch appearance');
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => document.body.className);
      assertTrue(before !== after, `appearance did not change (still ${JSON.stringify(after)})`);
    });

    if (viewport.width < WIDE_HEADER) {
      await step(`${viewport.name}: the menu opens and Products is reachable`, async () => {
        await clickName(page, 'Open menu');
        await waitForText(page, 'Products');
        await clickName(page, 'Products');
        await page.waitForTimeout(600);
        assertEqual(currentHash(page), '#/products', 'hash after menu navigation');
      });
    } else {
      await step(`${viewport.name}: the header links straight to Products`, async () => {
        await clickName(page, 'Products');
        await page.waitForTimeout(600);
        assertEqual(currentHash(page), '#/products', 'hash after header navigation');
      });
    }

    await step(`${viewport.name}: an unknown route shows the not-found page`, async () => {
      await page.goto(`${origin}/#/no-such-page`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, 'That page is not here');
    });

    await step(`${viewport.name}: an unpublished path fails honestly, never white-screens`, async () => {
      const response = await fetch(`${origin}/no-such-page`, { redirect: 'manual' });
      const contentType = response.headers.get('content-type') ?? '';
      if (response.status !== 404) {
        assertEqual(response.status, 200, 'unknown path status');
        assertTrue(
          contentType.includes('text/html'),
          'an unknown path must serve the app shell, never a JSON body',
        );
      }
      await page.goto(`${origin}/no-such-page`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      assertTrue(
        (await semanticsText(page)).includes('TrillionAI'),
        'the app must still render its own chrome on an unknown path',
      );
    });

    await step(`${viewport.name}: every request stayed on 127.0.0.1`, async () => {
      assertEqual([...external].join(', '), '', 'external origins contacted');
    });

    await step(`${viewport.name}: the page fits the viewport width`, async () => {
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assertTrue(overflow <= 1, `horizontal overflow of ${overflow}px`);
    });
  } finally {
    if (pageErrors.length) {
      observations.push(
        `${viewport.name}: ${pageErrors.length} uncaught page error(s): ${pageErrors.join(' | ')}`,
      );
    }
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
    console.error('\nQualification exceeded its 300s budget.');
    process.exit(3);
  }, 300000);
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
  for (const observation of observations) console.log(`note: ${observation}`);

  if (failures.length) {
    console.log('\nFailures');
    for (const failure of failures) console.log(`  - ${failure.name}\n    ${failure.reason}`);
    process.exit(1);
  }
  process.exit(0);
}

await main();
