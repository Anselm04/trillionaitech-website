#!/usr/bin/env node
/**
 * Isolated enquiry journey qualification.
 *
 * Runs against a real, locally started intake server (platform/flagship/server/
 * main.ts on 127.0.0.1:8787 with local intake enabled) and the real compiled
 * Flutter web build that server serves. Nothing here is stubbed: the browser
 * drives the actual enquiry dialog through Flutter's semantics tree, and the
 * two replays below are real same-origin POSTs to the real endpoint.
 *
 * What it proves, in order:
 *   1. a deep link to a product page lands on the product route;
 *   2. the enquiry dialog opens from "Register interest";
 *   3. the consent gate holds — "Record enquiry" is disabled and sends nothing
 *      until the reply-only box is ticked;
 *   4. one submission is recorded with a 202, a UUID receipt, and the exact
 *      payload the form promised (product appforge, reply true, marketing false);
 *   5. the visitor is told the receipt, and only after the server confirmed it;
 *   6. replaying the identical payload returns the same receipt (idempotent);
 *   7. reusing that request id with a different brief is refused with 409.
 *
 * Everything is fictional: qa@example.invalid, a fixed brief, no CRM, no email,
 * no external request. The server is started by the supervisor, not here, so
 * this script never opens a port of its own and never touches a database.
 */

import {
  launchBrowser,
  enableSemantics,
  clickName,
  waitForText,
  waitForHash,
  isLoopback,
  semanticsText,
  excerpt,
  firstLine,
  assertEqual,
  assertTrue,
} from './support.mjs';

/** The intake server the supervisor starts. Never opened by this script. */
const ORIGIN = (process.env.FLAGSHIP_ORIGIN ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const ENDPOINT = `${ORIGIN}/api/v1/enquiries`;

const PRODUCT = 'appforge';
const EMAIL = 'qa@example.invalid';
const BRIEF = 'Automated local enquiry qualification';
const CONSENT = 'You may reply about this enquiry only.';
const SUBMIT = 'Record enquiry';
const OPEN_FORM = 'Register interest';

const STEP_BUDGET = 45_000;
const RUN_BUDGET = 300_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * A font fallback is not a data leak; anything else leaving the origin is.
 * Everything else is aborted before dispatch and asserted absent.
 */
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

let passed = 0;

/** Run one named check. Fail fast: the first failure ends the run. */
async function step(name, body) {
  const started = Date.now();
  try {
    await body();
    passed += 1;
    console.log(`  PASS  ${name} (${Date.now() - started}ms)`);
  } catch (error) {
    console.log(`  FAIL  ${name} (${Date.now() - started}ms)`);
    throw new Error(`${name}: ${firstLine(error)}`);
  }
}

/**
 * Read whether a named control is currently disabled.
 *
 * Flutter web marks a control whose `onPressed` is null with `aria-disabled`,
 * either on the control's own semantics node or on the nearest semantics
 * ancestor. Absence of the attribute means enabled.
 */
async function controlDisabled(page, name) {
  return page.locator('flt-semantics').evaluateAll((nodes, args) => {
    const match = nodes.find((node) => {
      const label = node.getAttribute('aria-label') ?? '';
      const title = node.getAttribute('title') ?? '';
      const text = (node.textContent ?? '').trim();
      return label === args.name || title === args.name || text === args.name;
    });

    if (!match) return { found: false, disabled: null };

    let element = match;
    for (let depth = 0; depth < 6 && element; depth += 1) {
      const value = element.getAttribute('aria-disabled');
      if (value !== null) return { found: true, disabled: value === 'true' };
      const parent = element.parentElement;
      element = parent && parent.tagName === 'FLT-SEMANTICS' ? parent : null;
    }

    return { found: true, disabled: false };
  }, { name });
}

/**
 * Activate a named control, including ones whose role is not `button`.
 *
 * `clickName` walks up to a button or link; a checkbox tile is neither, so it
 * needs the same walk with `checkbox` and `switch` included. The click is a DOM
 * activation of the semantics node, which is the path assistive technology
 * takes — a pointer click can land on the canvas instead.
 */
async function activate(page, name) {
  const outcome = await page.locator('flt-semantics').evaluateAll((nodes, args) => {
    const matches = nodes.filter((node) => {
      const label = node.getAttribute('aria-label') ?? '';
      const title = node.getAttribute('title') ?? '';
      const text = (node.textContent ?? '').trim();
      return label === args.name || title === args.name || text === args.name;
    });

    if (matches.length === 0) return { clicked: false };

    const target = matches[0];
    let element = target;
    for (let depth = 0; depth < 8 && element; depth += 1) {
      const role = element.getAttribute('role') ?? '';
      if (
        role === 'button' ||
        role === 'link' ||
        role === 'checkbox' ||
        role === 'switch' ||
        element.hasAttribute('flt-tappable')
      ) {
        break;
      }
      const parent = element.parentElement;
      element = parent && parent.tagName === 'FLT-SEMANTICS' ? parent : null;
    }

    (element ?? target).click();
    return { clicked: true };
  }, { name });

  if (!outcome.clicked) {
    throw new Error(
      `no control named ${JSON.stringify(name)}; semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
    );
  }
}

/** Every text value currently in the DOM, plus whatever has focus. */
async function readFieldValues(page) {
  const values = await page
    .locator('input, textarea')
    .evaluateAll((nodes) => nodes.map((node) => node.value ?? ''));

  const active = await page
    .evaluate(() => {
      const element = document.activeElement;
      return element && 'value' in element ? String(element.value ?? '') : '';
    })
    .catch(() => '');

  if (active) values.push(active);
  return values;
}

/**
 * Type into the field carrying `label`, with real keystrokes.
 *
 * Focus goes through the semantics node's own tap action, then the characters
 * are typed so Flutter's text handling runs rather than a value being injected
 * behind its back. The result is read back, so a silent no-op fails here rather
 * than three steps later.
 */
async function typeInto(page, label, text) {
  const nodes = page.locator('flt-semantics');

  const index = await nodes.evaluateAll(
    (list, args) =>
      list.findIndex((node) => {
        const aria = node.getAttribute('aria-label') ?? '';
        const content = (node.textContent ?? '').trim();
        return aria === args.label || aria.startsWith(args.label) || content === args.label;
      }),
    { label },
  );

  if (index < 0) {
    throw new Error(
      `no field labelled ${JSON.stringify(label)}; semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
    );
  }

  const node = nodes.nth(index);
  await node.evaluate((element) => element.click());
  await page.waitForTimeout(250);

  const child = node.locator('input, textarea');
  if ((await child.count()) > 0) {
    await child.first().click({ timeout: 5_000 }).catch(() => {});
  }

  await page.keyboard.type(text, { delay: 15 });
  await page.waitForTimeout(250);

  const values = await readFieldValues(page);
  if (!values.some((value) => value === text)) {
    throw new Error(
      `typing into ${JSON.stringify(label)} did not stick; field values: ${JSON.stringify(values)}`,
    );
  }
}

/** POST a payload from the page, so the browser supplies the same-origin Origin. */
async function post(page, payload) {
  return page.evaluate(async ({ url, body }) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    let parsed = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    return { status: response.status, body: parsed };
  }, { url: '/api/v1/enquiries', body: payload });
}

async function main() {
  console.log(`Enquiry journey qualification against ${ORIGIN}`);

  await step('preflight: the intake server is accepting enquiries', async () => {
    const response = await fetch(`${ORIGIN}/api/v1/catalogue`, {
      headers: { accept: 'application/json' },
    });
    assertEqual(response.status, 200, 'catalogue status');

    const listing = await response.json();
    assertEqual(listing.version, 1, 'catalogue version');
    assertEqual(listing.acceptingEnquiries, true, 'acceptingEnquiries');
    assertEqual(listing.checkout, false, 'checkout');
    assertEqual(Array.isArray(listing.products) ? listing.products.length : -1, 9, 'product count');
    assertTrue(
      listing.products.some((product) => product.slug === PRODUCT),
      `catalogue does not list ${PRODUCT}`,
    );
  });

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: 'block',
  });

  const blocked = [];
  const posts = [];
  const pageErrors = [];

  try {
    /* Nothing leaves the machine: every non-loopback request is aborted before
       it is dispatched, and the list is asserted empty at the end. */
    await context.route('**/*', async (route) => {
      const url = route.request().url();
      if (isLoopback(url, ORIGIN)) {
        await route.continue();
        return;
      }
      blocked.push(url.slice(0, 200));
      await route.abort('blockedbyclient');
    });

    const page = await context.newPage();
    page.setDefaultTimeout(STEP_BUDGET);

    page.on('pageerror', (error) => pageErrors.push(firstLine(error)));

    page.on('request', (request) => {
      if (request.method() !== 'POST') return;
      if (!request.url().endsWith('/api/v1/enquiries')) return;
      let body = null;
      try {
        body = request.postDataJSON();
      } catch {
        body = null;
      }
      posts.push({ url: request.url(), body });
    });

    await step('a deep link to a product page lands on the product route', async () => {
      const response = await page.goto(`${ORIGIN}/products/${PRODUCT}`, {
        waitUntil: 'domcontentloaded',
      });
      assertTrue(response !== null, 'no navigation response');
      await waitForHash(page, `#/products/${PRODUCT}`);
    });

    await step('the product page exposes Register interest', async () => {
      await enableSemantics(page);
      await waitForText(page, OPEN_FORM);
    });

    await step('Register interest opens the enquiry form', async () => {
      await clickName(page, OPEN_FORM);
      await waitForText(page, 'What would you like to build?');
      await waitForText(page, CONSENT);
    });

    await step('consent gate: Record enquiry is disabled before consent', async () => {
      const state = await controlDisabled(page, SUBMIT);
      assertTrue(
        state.found,
        `no control named ${JSON.stringify(SUBMIT)}; semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
      );
      assertEqual(state.disabled, true, 'Record enquiry disabled before consent');
    });

    await step('consent gate: clicking the disabled button sends nothing', async () => {
      await clickName(page, SUBMIT);
      await page.waitForTimeout(1_200);
      assertEqual(posts.length, 0, 'POSTs sent while consent was unticked');
    });

    await step('the form accepts a fictional email and brief', async () => {
      await typeInto(page, 'Email', EMAIL);
      await typeInto(page, 'What would you like to build?', BRIEF);
    });

    await step('ticking reply-only consent enables Record enquiry', async () => {
      await activate(page, CONSENT);
      await page.waitForTimeout(400);

      const state = await controlDisabled(page, SUBMIT);
      assertTrue(state.found, 'Record enquiry disappeared after consent');
      assertEqual(state.disabled, false, 'Record enquiry enabled after consent');
    });

    let receipt = '';
    let payload = null;

    await step('one submission is recorded with a 202 and a UUID receipt', async () => {
      const settled = page.waitForResponse(
        (response) => response.url() === ENDPOINT && response.request().method() === 'POST',
        { timeout: STEP_BUDGET },
      );

      await clickName(page, SUBMIT);
      const response = await settled;

      assertEqual(response.status(), 202, 'enquiry status');

      const body = await response.json();
      assertEqual(body.status, 'recorded', 'enquiry status field');
      assertTrue(
        UUID.test(String(body.receipt)),
        `receipt is not a UUID: ${JSON.stringify(body.receipt)}`,
      );

      receipt = String(body.receipt);
      payload = response.request().postDataJSON();

      assertEqual(posts.length, 1, 'POSTs sent by one submission');
    });

    await step('the submission carries the promised payload', async () => {
      assertTrue(payload !== null, 'no payload captured');
      assertEqual(payload.product, PRODUCT, 'product');
      assertEqual(payload.reply, true, 'reply');
      assertEqual(payload.marketing, false, 'marketing');
      assertEqual(payload.email, EMAIL, 'email');
      assertEqual(payload.brief, BRIEF, 'brief');
      assertTrue(
        UUID.test(String(payload.requestId)),
        `requestId is not a UUID: ${JSON.stringify(payload.requestId)}`,
      );
    });

    await step('the visitor is told the receipt only after the server confirmed it', async () => {
      await waitForText(page, `Enquiry recorded. Reference ${receipt}`);
    });

    await step('replaying the identical payload returns the same receipt', async () => {
      const replay = await post(page, payload);
      assertEqual(replay.status, 202, 'replay status');
      assertEqual(replay.body?.status, 'recorded', 'replay status field');
      assertEqual(replay.body?.receipt, receipt, 'replay receipt');
    });

    await step('reusing the request id with a different brief is refused', async () => {
      const conflict = await post(page, { ...payload, brief: `${BRIEF} (revised)` });
      assertEqual(conflict.status, 409, 'conflict status');
      assertEqual(conflict.body?.error, 'idempotency_conflict', 'conflict error');
    });

    await step('the run made no external request', async () => {
      const external = blocked.filter((url) => {
        try {
          return !FONT_HOSTS.has(new URL(url).host);
        } catch {
          return true;
        }
      });
      assertEqual(external.length, 0, `external requests: ${external.join(' | ')}`);
    });

    await step('the page raised no uncaught error', async () => {
      assertEqual(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`);
    });

    console.log(`\nRecorded receipt ${receipt}`);
    console.log(`${passed} checks passed`);
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

const watchdog = setTimeout(() => {
  console.error(`FAIL  run exceeded its ${RUN_BUDGET / 1000}s budget`);
  process.exit(1);
}, RUN_BUDGET);

main()
  .then(() => {
    clearTimeout(watchdog);
    console.log('Enquiry journey qualification passed.');
  })
  .catch((error) => {
    clearTimeout(watchdog);
    console.error(`\nEnquiry journey qualification failed: ${firstLine(error)}`);
    process.exitCode = 1;
  });
