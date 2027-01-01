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
 *
 * Flutter web exposes nothing to assistive technology until its accessibility
 * placeholder is activated, so every assertion here runs against the semantics
 * tree. See support.mjs for how that tree is switched on and how controls are
 * activated through the DOM rather than by pointer position.
 */

import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

import {
  WEB_ROOT,
  assertEqual,
  assertFitsViewport,
  clickName,
  createRecorder,
  diagnose,
  enableSemantics,
  firstLine,
  isLoopback,
  launchBrowser,
  startServer,
  waitForAccessibleName,
  waitForHash,
  waitForText,
  waitForTextGone,
  watchPage,
} from './support.mjs';

/** The three widths the site is qualified at. */
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
];

/** Below this width the header collapses to a menu button. Mirrors router.dart. */
const WIDE_HEADER = 900;

/** The opening of the notice main.dart shows when the catalogue is closed. */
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
  '/ai-and-automation',
  '/custom-development',
  '/security-and-trust',
  '/roadmap',
  '/privacy',
  '/terms',
];

/** No single check may hang the run. */
const STEP_TIMEOUT = 45000;

/** The whole run gives up here rather than stalling a CI job. */
const TOTAL_BUDGET = 300000;

/**
 * Stop a viewport once this many checks have failed.
 *
 * Every check after a broken prerequisite fails for the same reason, so
 * carrying on would bury the one failure that matters under a dozen echoes.
 */
const MAX_FAILURES_PER_VIEWPORT = 3;

const { passes, failures, step } = createRecorder(STEP_TIMEOUT);

// ------------------------------------------------------------ server contract

/**
 * The HTTP contract, checked once against the real server.
 *
 * These are plain fetches, so they cost nothing and need no browser.
 */
async function qualifyServer(origin) {
  console.log('\nserver contract');

  await step('the catalogue is closed, so the notice is expected', async () => {
    const response = await fetch(`${origin}/api/v1/catalogue`);
    assertEqual(response.status, 200, 'catalogue status');
    const body = await response.json();
    assertEqual(body.version, 1, 'catalogue version');
    assertEqual(body.acceptingEnquiries, false, 'acceptingEnquiries');
    assertEqual(body.checkout, false, 'checkout');
    assertEqual(body.products.length, 9, 'product count');
  });

  await step('a direct product URL redirects to its hash route', async () => {
    const response = await fetch(`${origin}/products/appforge`, { redirect: 'manual' });
    assertEqual(response.status, 302, 'redirect status');
    assertEqual(response.headers.get('location'), '/#/products/appforge', 'redirect target');
    assertEqual(
      response.headers.get('x-robots-tag'),
      'noindex, nofollow',
      'redirect is kept out of search',
    );
  });

  await step('every published page redirects to its hash route', async () => {
    for (const route of PUBLIC_PAGES) {
      const response = await fetch(`${origin}${route}`, { redirect: 'manual' });
      assertEqual(response.status, 302, `${route} status`);
      assertEqual(response.headers.get('location'), `/#${route}`, `${route} target`);
    }
  });

  await step('an unpublished path answers a plain 404', async () => {
    const response = await fetch(`${origin}/no-such-page`, { redirect: 'manual' });
    assertEqual(response.status, 404, 'unknown path status');
  });
}

// ---------------------------------------------------------------- the checks

async function pressCanvasButton(page, viewport, name) {
  const button = page.getByRole('button', { name, exact: true });
  assertEqual(await button.count(), 1, name);
  // Flutter scrolls a canvas. DOM click() on a semantics label can be
  // ignored during the animated jump. Scroll the actual canvas and
  // deliver a trusted pointer click on the accessible button.
  await page.mouse.move(viewport.width / 2, viewport.height / 2);
  const end = Date.now() + 5500;
  let previousY;
  while (Date.now() < end) {
    const rect = await button.boundingBox();
    if (rect) {
      const y = rect.y + rect.height / 2;
      if (previousY !== undefined && Math.abs(y - previousY) < 1) {
        if (y > 110 && y < viewport.height - 50) break;
        await page.mouse.wheel(0, y - viewport.height / 2);
      }
      previousY = y;
    }
    await page.waitForTimeout(120);
  }
  await button.click({timeout: 5000});
}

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
      const parsed = new URL(url);
      key = parsed.origin;
      if (parsed.hostname === 'fonts.gstatic.com') {
        // Only the public family identifier, never request parameters.
        const family = /^\/s\/([a-z0-9-]+)\//i.exec(parsed.pathname)?.[1];
        if (family) key += ' (font: ' + family + ')';
      }
    } catch {
      /* keep the raw url as the key */
    }
    blocked.add(key);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const log = watchPage(page, origin);
  const seen = () => diagnose(page, log);

  const failuresBefore = failures.length;
  const exhausted = () => failures.length - failuresBefore >= MAX_FAILURES_PER_VIEWPORT;

  const skipRest = (why) => {
    failures.push({ name: `${viewport.name}: remaining checks skipped`, reason: why });
  };

  try {
    // ---------------------------------------------------------- prerequisite
    const home = await step(
      `${viewport.name}: the home page renders and fits the viewport`,
      async () => {
        await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForText(page, 'TrillionAI');
        await assertFitsViewport(page, 'home');
      },
      seen,
    );

    if (!home) {
      skipRest(
        'the app never exposed a usable semantics tree, so nothing downstream can be asserted',
      );
      return;
    }

    await step(`${viewport.name}: restore the full home navigation after Māori and Arabic`, async () => {
      for (const [label, language, code, headline] of [
        ['Te reo Māori', 'Reo: Te reo Māori', 'mi', 'Kotahi te pūnaha atamai.'],
        ['العربية', 'اللغة: العربية', 'ar', 'منظومة ذكية واحدة.'],
      ]) {
        await waitForAccessibleName(page, 'Language: English');
        await clickName(page, 'Language: English');
        await waitForAccessibleName(page, label);
        await clickName(page, label);
        await waitForText(page, headline);
        await assertFitsViewport(page, code);
        await page.reload({waitUntil: 'domcontentloaded'});
        await enableSemantics(page);
        await waitForText(page, headline);
        assertEqual(await page.locator('html').getAttribute('lang'), code, 'language after refresh');
        await waitForAccessibleName(page, language);
        await clickName(page, language);
        await waitForAccessibleName(page, 'English');
        await clickName(page, 'English');
        await waitForText(page, 'One intelligent ecosystem.');
        await waitForAccessibleName(page, 'Language: English');
        assertEqual(await page.locator('html').getAttribute('lang'), 'en-NZ', 'restored homepage');
      }
      if (viewport.width >= WIDE_HEADER) {
        for (const link of ['Ecosystem', 'Products', 'Services', 'Solutions',
          'Industries', 'Portfolio', 'About', 'FAQ', 'Contact']) {
          await waitForAccessibleName(page, link);
        }
      }
    }, seen);

    await step(`${viewport.name}: product cards open details with intake closed`, async () => {
      await waitForText(page, 'Explore the Ecosystem');
      await clickName(page, 'Explore the Ecosystem');
      await waitForText(page, 'View AppForge');
      const card = page.getByRole('button', {name: 'View AppForge', exact: true});
      await card.waitFor({state: 'visible', timeout: 5000});
      await card.click({timeout: 5000});
      await waitForHash(page, '#/products/appforge');
      await waitForText(page, 'Register interest');
    }, seen);

    await step(`${viewport.name}: all nine cards open the right product and development stage`, async () => {
      const { products } = await (await fetch(`${origin}/api/v1/catalogue`)).json();
      const visited = new Set();
      for (const product of products) {
        if (visited.has(product.slug)) throw new Error('duplicate product card');
        visited.add(product.slug);
        // Use Flutter's actual home navigation and button semantics for each card.
        await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForText(page, 'Explore the Ecosystem');
        await clickName(page, 'Explore the Ecosystem');
        const name = 'View ' + product.name;
        await waitForText(page, name);
        await pressCanvasButton(page, viewport, name);
        await waitForHash(page, '#/products/' + product.slug, 5000);
        await waitForText(page, 'Register interest');
        const stage = product.stage === 'planned' ? 'Planned' : 'In development';
        await waitForText(page, stage);
        assertEqual(await page.title(), product.name + ' — TrillionAI Tech', 'product title');
        const description = await page.locator('meta[name="description"]').getAttribute('content');
        assertEqual(description.startsWith(stage + '. '), true, 'stage metadata');
        assertEqual(await page.locator('meta[name="robots"]').getAttribute('content'),
          'noindex,nofollow', 'preview indexing disabled');
        await assertFitsViewport(page, product.slug);
      }
      assertEqual(visited.size, 9, 'product routes reached');
    }, seen);

    await step(`${viewport.name}: search recovers from no matches and opens the correct product`, async () => {
      await page.goto(`${origin}/services`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForHash(page, '#/services');
      await clickName(page, 'Search');
      await waitForAccessibleName(page, 'Close search');
      await page.keyboard.type('zznoresults88');
      await waitForText(page, 'Nothing matches that yet.', 5000);
      await page.keyboard.press('Control+a');
      await page.keyboard.type('AppForge');
      await waitForTextGone(page, 'Nothing matches that yet.', 5000);
      await page.keyboard.press('Enter');
      await waitForHash(page, '#/products/appforge');
      await waitForTextGone(page, 'Close search', 5000);
      await waitForText(page, 'Register interest');
      // Let the browser finish retiring the Flutter editing layer.
      await page.evaluate(() => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      try {
        await assertFitsViewport(page, 'search result');
      } catch (error) {
        const edges = await page.evaluate(() => [...document.querySelectorAll('*')]
          .map(node => [node.tagName, node.getBoundingClientRect().right])
          .filter(([,right]) => right > innerWidth + 1).slice(0, 8));
        throw new Error(`${error.message} (right edges: ${JSON.stringify(edges)})`);
      }
    }, seen);

    await step(`${viewport.name}: switch and reset example plans, then open the matching service`, async () => {
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, 'From a rough idea to a working plan');
      const button = name => page.getByRole('button', { name, exact: true });
      await button('Bakery').click({ timeout: 7000 });
      await waitForText(page, 'a bake list and a pickup schedule', 5000);
      await button('Mobile mechanic').click({ timeout: 7000 });
      await waitForText(page, 'which machines need a return visit', 5000);
      await waitForTextGone(page, 'a bake list and a pickup schedule', 5000);
      await button('Reset').click({ timeout: 7000 });
      await waitForTextGone(page, 'which machines need a return visit', 5000);
      assertEqual(await button('Explore mobile app development').count(), 0, 'reset clears the service link');
      await button('Joinery workshop').click({ timeout: 7000 });
      await waitForText(page, 'one approved job sheet linked to the quote', 5000);
      await assertFitsViewport(page, 'example plan');
      await button('Explore business automation').click({ timeout: 7000 });
      await waitForHash(page, '#/services/business-automation');
      await waitForText(page, 'Discuss this service');
    }, seen);

    await step(`${viewport.name}: a project plan survives closed intake and resets locally`, async () => {
      await page.goto(`${origin}/contact`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      const press = name => page.getByRole('button', {name, exact: true}).click({timeout: 6000});
      await press('Plan my project');
      await press('Website development');
      await press('I have an idea');
      await press('Preview my brief');
      await waitForText(page, 'Your project brief');
      await press('Review enquiry');
      await waitForText(page, CLOSED_NOTICE);
      await clickName(page, 'Close');
      await waitForTextGone(page, CLOSED_NOTICE);
      await waitForText(page, 'Your project brief');
      await press('Start again');
      await waitForTextGone(page, 'Your project brief');
      await waitForText(page, 'Plan my project');
    }, seen);

    await step(`${viewport.name}: general business enquiries keep product choice open`, async () => {
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, 'Build My Business');
      await waitForText(page, 'Our vision for the future');
      await waitForText(page, 'You can plan on this device or ask our AI about your project. No automatic build starts here.');
      const homeDescription = await page.locator('meta[name="description"]').getAttribute('content');
      assertEqual(homeDescription.includes('Seven products are in development and two are planned.'), true, 'honest stage counts');
      assertEqual(homeDescription.includes('Purchases are closed.'), true, 'closed checkout metadata');
      await clickName(page, 'Build My Business');
      await waitForHash(page, '#/contact');
      await waitForText(page, 'does not book a consultation');
      await waitForText(page, 'Send an enquiry');
      await clickName(page, 'Send an enquiry');
      await waitForText(page, 'Not sure yet');
      await waitForText(page, 'Enquiries are not available');
      await clickName(page, 'Close');
    }, seen);

    // ------------------------------------------------------------ deep links
    const deepLink = await step(
      `${viewport.name}: the deep link renders the product page`,
      async () => {
        await page.goto(`${origin}/products/appforge`, { waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForHash(page, '#/products/appforge');
        await waitForText(page, 'AppForge');
        await waitForText(page, 'Register interest');
      },
      seen,
    );

    if (!deepLink) {
      skipRest('the deep link never rendered, so navigation and history cannot be asserted');
      return;
    }

    await step(
      `${viewport.name}: a reload keeps the same page`,
      async () => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForHash(page, '#/products/appforge');
        await waitForText(page, 'AppForge');
        await waitForText(page, 'Register interest');
      },
      seen,
    );

    if (exhausted()) return;

    // -------------------------------------------------------------- enquiry
    await step(
      `${viewport.name}: Register interest shows the closed-enquiry notice`,
      async () => {
        await clickName(page, 'Register interest');
        await waitForText(page, CLOSED_NOTICE);
        await waitForText(page, 'Copy email');
        // Close the dialog before anything else is touched.
        await clickName(page, 'Close');
        await waitForTextGone(page, CLOSED_NOTICE);
      },
      seen,
    );

    if (exhausted()) return;

    // ---------------------------------------------------------------- theme
    await step(
      `${viewport.name}: light and dark choices survive reload on the product route`,
      async () => {
        await waitForAccessibleName(page, 'Switch to dark appearance');
        await clickName(page, 'Switch to dark appearance');
        await waitForAccessibleName(page, 'Switch to light appearance');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForHash(page, '#/products/appforge');
        await waitForText(page, 'Register interest');
        await waitForAccessibleName(page, 'Switch to light appearance');
        await clickName(page, 'Switch to light appearance');
        await waitForAccessibleName(page, 'Switch to dark appearance');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForHash(page, '#/products/appforge');
        await waitForText(page, 'Register interest');
        await waitForAccessibleName(page, 'Switch to dark appearance');
      },
      seen,
    );

    if (exhausted()) return;

    // ----------------------------------------------------------- navigation
    const needsMenu = viewport.width < WIDE_HEADER;

    await step(
      `${viewport.name}: ${needsMenu ? 'the menu' : 'the header'} opens the products list`,
      async () => {
        if (needsMenu) {
          await clickName(page, 'Open menu');
          await waitForAccessibleName(page, 'Products');
        }
        if (needsMenu) {
          await clickName(page, 'Products', 'last');
        } else {
          const products = page.getByRole('button', { name: 'Products', exact: true });
          await products.click({ timeout: 5000 });
        }
        await waitForHash(page, '#/products');
        await enableSemantics(page);
        await waitForText(page, 'AppForge');
        await assertFitsViewport(page, 'products list');
      },
      seen,
    );

    if (exhausted()) return;

    await step(
      `${viewport.name}: history back returns to the product page`,
      async () => {
        const navigation = page.goBack({ waitUntil: 'commit', timeout: 15000 }).catch(() => null);
        await waitForHash(page, '#/products/appforge');
        await navigation;
        await enableSemantics(page);
        await waitForText(page, 'Register interest');
      },
      seen,
    );

    await step(
      `${viewport.name}: history forward returns to the products list`,
      async () => {
        const navigation = page.goForward({ waitUntil: 'commit', timeout: 15000 }).catch(() => null);
        await waitForHash(page, '#/products');
        await navigation;
        await enableSemantics(page);
        await waitForText(page, 'AppForge');
      },
      seen,
    );

    if (exhausted()) return;

    // ------------------------------------------------------------ not found
    await step(
      `${viewport.name}: an unknown hash route shows the not-found page`,
      async () => {
        // A hash-only goto can be treated as same-document, so reload to be
        // sure the route is resolved from a cold start.
        await page.goto(`${origin}/#/no-such-page`, { waitUntil: 'commit' }).catch(() => {});
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForText(page, NOT_FOUND_TEXT);
      },
      seen,
    );

    // ------------------------------------------------------------- isolation
    await step(
      `${viewport.name}: switch to Spanish, reload and restore English`,
      async () => {
        await page.goto(`${origin}/products/appforge`, { waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForText(page, 'Register interest');
        await clickName(page, 'Language: English');
        await waitForText(page, 'Español');
        await clickName(page, 'Español');
        await waitForText(page, 'Registrar interés');
        await waitForText(page, 'En desarrollo');
        assertEqual(await page.locator('html').getAttribute('lang'), 'es', 'Spanish document language');
        const meta = page.locator('meta[name="description"]');
        assertEqual((await meta.getAttribute('content')).startsWith('En desarrollo. '), true, 'Spanish metadata before reload');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await enableSemantics(page);
        await waitForHash(page, '#/products/appforge');
        await waitForText(page, 'Registrar interés');
        await waitForText(page, 'En desarrollo');
        assertEqual(await page.locator('html').getAttribute('lang'), 'es', 'Spanish document language');
        const description = await page.locator('meta[name="description"]').getAttribute('content');
        assertEqual(description.startsWith('En desarrollo. '), true, 'translated product metadata');
        await clickName(page, 'Cambiar idioma: Español');
        await waitForText(page, 'English');
        await clickName(page, 'English');
        await waitForText(page, 'Register interest');
        await waitForAccessibleName(page, 'Language: English');
        assertEqual(await page.locator('html').getAttribute('lang'), 'en-NZ', 'NZ English document language');
        assertEqual((await meta.getAttribute('content')).startsWith('In development. '), true, 'restored English metadata');
      },
      seen,
    );

    await step(`${viewport.name}: find a website service, reset and open it`, async () => {
      await page.goto(`${origin}/solutions`, {waitUntil: 'domcontentloaded'});
      await enableSemantics(page);
      await waitForHash(page, '#/solutions');
      await waitForText(page, 'A new website');
      await page.getByRole('button', {name:'A new website', exact:true}).click({timeout:7000});
      await waitForText(page, 'Open this service');
      await page.getByRole('button', {name:'Reset', exact:true}).click({timeout:7000});
      await waitForTextGone(page, 'Open this service');
      await page.getByRole('button', {name:'A new website', exact:true}).click({timeout:7000});
      await waitForText(page, 'Open this service');
      await page.getByRole('button', {name:'Open this service', exact:true}).click({timeout:7000});
      await waitForHash(page, '#/services/website-development');
      await waitForText(page, 'Discuss this service');
      await assertFitsViewport(page, 'selected service');
    }, seen);

    await step(`${viewport.name}: service deep link opens the matching enquiry`, async () => {
      await page.goto(`${origin}/services/website-development`, {waitUntil:'domcontentloaded'});
      await enableSemantics(page);
      await waitForHash(page, '#/services/website-development');
      await waitForText(page, 'Discuss this service');
      await clickName(page, 'Discuss this service');
      await waitForText(page, CLOSED_NOTICE);
      await waitForText(page, 'Copy email');
      await clickName(page, 'Close');
      await waitForTextGone(page, CLOSED_NOTICE);
    }, seen);

    await step(`${viewport.name}: privacy explains test-only choices and storage`, async () => {
      await page.goto(`${origin}/privacy`, { waitUntil: 'domcontentloaded' });
      await enableSemantics(page);
      await waitForText(page, 'Privacy policy');
      await waitForText(page, 'optional and starts unchecked');
      await waitForText(page, 'adds nobody to a mailing list');
      await waitForText(page, 'local storage');
      await assertFitsViewport(page, 'privacy');
      await clickName(page, 'Language: English');
      await waitForText(page, 'Español');
      await clickName(page, 'Español');
      await waitForText(page, 'Política de privacidad');
      await waitForText(page, 'opcional y está desmarcada');
      await assertFitsViewport(page, 'privacy in Spanish');
      await clickName(page, 'Cambiar idioma: Español');
      await waitForText(page, 'English');
      await clickName(page, 'English');
      await waitForText(page, 'Privacy policy');
    }, seen);

    await step(`${viewport.name}: email drafts use only the chosen recipient and never submit`, async () => {
      // Flutter clicks a detached anchor. A document listener alone would miss
      // that click. Capture the exact target before Chrome invokes a handler.
      await page.addInitScript(() => {
        const click = HTMLAnchorElement.prototype.click;
        window.mailDrafts = [];
        HTMLAnchorElement.prototype.click = function () {
          if (this.protocol !== 'mailto:') return click.call(this);
          window.mailDrafts.push(this.href);
        };
      });
      let writes = 0;
      const readOnly = route => {
        if (['GET', 'HEAD'].includes(route.request().method())) return route.fallback();
        writes++;
        return route.abort();
      };
      await page.route('**/*', readOnly);
      try {
        await page.goto(`${origin}/contact`, {waitUntil: 'domcontentloaded'});
        await enableSemantics(page);
        await waitForText(page, 'Only the address is filled in.');
        const drafts = () => page.evaluate(() => window.mailDrafts.join('|'));
        assertEqual(await drafts(), '', 'no draft on load');
        const expected = [];
        for (const [label, target] of [
          ['Open email app', 'mailto:hello@trillionaitech.com'],
          ['Open email app for support', 'mailto:support@trillionaitech.com'],
        ]) {
          await pressCanvasButton(page, viewport, label);
          expected.push(target);
          await page.waitForFunction(n => window.mailDrafts.length >= n, expected.length,
            {timeout: 5000});
          await waitForText(page, 'If no draft opened', 5000);
          assertEqual(await drafts(), expected.join('|'), 'recipient-only draft sequence');
        }
        await waitForText(page, 'Copy support email');
        await waitForHash(page, '#/contact');
        assertEqual(writes, 0, 'no write requests when opening email');
        await assertFitsViewport(page, 'contact email controls');
      } finally {
        await page.unroute('**/*', readOnly);
      }
    }, seen);

    await step(`${viewport.name}: a malformed catalogue offers recovery without opening intake`, async () => {
      const url = `${origin}/api/v1/catalogue`;
      await page.route(url, async route => {
        const original = await route.fetch({maxRedirects: 0});
        const data = await original.json();
        // The count is still nine. A count-only check would render duplicate
        // cards with a shared widget key and accept this invalid intake flag.
        data.products[1] = data.products[0];
        data.acceptingEnquiries = true;
        await route.fulfill({status: 200, json: data});
      }, {times: 1});
      await page.goto(`${origin}/`, {waitUntil: 'domcontentloaded'});
      await enableSemantics(page);
      await waitForText(page, 'Retry loading products');
      await waitForText(page, 'Browse products');
      assertEqual(await page.getByRole('button', {name:'Register interest', exact:true}).count(), 0, 'no intake on invalid data');
      await page.getByRole('button', {name:'Retry loading products', exact:true}).click({timeout:7000});
      await waitForText(page, 'View AppForge');
      await waitForTextGone(page, 'Retry loading products');
      await assertFitsViewport(page, 'catalogue recovery');
    }, seen);

    await step(`${viewport.name}: no request left the loopback origin`, async () => {
      assertEqual([...blocked].join(', '), '', 'blocked external origins');
    });

    await step(`${viewport.name}: no uncaught page errors`, async () => {
      assertEqual(log.pageErrors.join(' | '), '', 'uncaught page errors');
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

    await qualifyServer(origin);

    browser = await launchBrowser();
    await step('a phone with JavaScript disabled gets readable preview guidance', async () => {
      const context = await browser.newContext({
        javaScriptEnabled: false, serviceWorkers: 'block',
        viewport: { width: 390, height: 844 },
      });
      try {
        const blocked = [];
        await context.route('**/*', route => {
          if (isLoopback(route.request().url(), origin)) return route.continue();
          blocked.push(route.request().url());
          return route.abort();
        });
        const page = await context.newPage();
        const response = await page.goto(origin, { waitUntil: 'load' });
        assertEqual(response.status(), 200, 'preview response');
        const copy = await page.locator('body').innerText();
        assertEqual(/javascript/i.test(copy) && /preview/i.test(copy), true, 'visible fallback');
        assertEqual(await page.locator('html').getAttribute('lang'), 'en-NZ', 'document language');
        assertEqual((await page.locator('base').getAttribute('href')), '/', 'compiled base');
        assertEqual(blocked.length, 0, 'external requests');
      } finally {
        await context.close();
      }
    });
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
