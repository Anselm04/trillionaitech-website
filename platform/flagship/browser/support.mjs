/**
 * Support for the real-browser qualification of the flagship website.
 *
 * Everything here exists because Flutter web paints to a canvas: a check can
 * only assert what assistive technology receives, so the semantics tree has to
 * be switched on deliberately and controls activated through the DOM rather
 * than by pointer position.
 */

import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { chromium } from 'playwright-core';

import { website } from '../server/api.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The Flutter web build this run qualifies. */
export const WEB_ROOT = path.join(HERE, '..', 'app', 'build', 'web');

/** How long Flutter gets to paint a frame and expose a populated tree. */
export const SEMANTICS_TIMEOUT = 45000;

// ------------------------------------------------------------------ helpers

export const firstLine = (error) =>
  String(error?.message ?? error).split('\n')[0].slice(0, 300);

export const excerpt = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, 400);

/** Escape a value for use inside a double-quoted CSS attribute selector. */
export const cssAttr = (value) =>
  String(value).replaceAll('\\', '\\\\').replaceAll('"', '\\"');

export function assertEqual(actual, expected, what) {
  if (actual !== expected) {
    throw new Error(
      `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

export function assertTrue(condition, message) {
  if (!condition) throw new Error(message);
}

/** Race a step against its own budget so one stuck wait cannot stall the run. */
function withTimeout(promise, ms, label) {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} exceeded its ${ms}ms step budget`)),
      ms,
    );
    timer.unref?.();
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}

/**
 * Collect outcomes so the runner can report every check, pass or fail.
 *
 * `step` never throws: a failed check is recorded with its reason and the run
 * carries on, except where the caller decides the rest of a viewport is moot.
 * `diagnostics` runs only on failure, so a passing check pays nothing for it.
 */
export function createRecorder(stepTimeout) {
  const passes = [];
  const failures = [];

  async function step(name, body, diagnostics) {
    const started = Date.now();
    try {
      await withTimeout(body(), stepTimeout, name);
      passes.push(name);
      console.log(`  PASS  ${name} (${Date.now() - started}ms)`);
      return true;
    } catch (error) {
      const reason = firstLine(error);
      let extra = '';
      if (diagnostics) {
        try {
          extra = await diagnostics();
        } catch {
          extra = '';
        }
      }
      failures.push({ name, reason: extra ? `${reason} | ${extra}` : reason });
      console.log(`  FAIL  ${name} (${Date.now() - started}ms)`);
      console.log(`        ${reason}`);
      if (extra) console.log(`        ${extra}`);
      return false;
    }
  }

  return { passes, failures, step };
}

// --------------------------------------------------------------- diagnostics

/**
 * Collect the signals that explain a Flutter failure.
 *
 * A blank canvas is almost always a console error or a resource that never
 * loaded, and neither is visible from an assertion message alone.
 */
export function watchPage(page, origin) {
  const log = { consoleErrors: [], pageErrors: [], failedResources: [] };

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = firstLine(message.text());
    if (text) log.consoleErrors.push(text);
  });

  page.on('pageerror', (error) => {
    log.pageErrors.push(firstLine(error));
  });

  page.on('requestfailed', (request) => {
    const failure = request.failure();
    log.failedResources.push(
      `${request.url()} ${failure ? failure.errorText : 'failed'}`.slice(0, 200),
    );
  });

  page.on('response', (response) => {
    if (response.status() < 400) return;
    if (!response.url().startsWith(origin)) return;
    log.failedResources.push(`${response.status()} ${response.url()}`.slice(0, 200));
  });

  return log;
}

/** A one-line account of why the page looks the way it does. */
export async function diagnose(page, log) {
  const parts = [];
  try {
    parts.push(`url ${page.url()}`);
    const nodes = await page.locator('flt-semantics').count();
    parts.push(`semantics nodes ${nodes}`);
    if (nodes > 0) {
      parts.push(`semantics ${excerpt(await semanticsText(page)) || '(empty text)'}`);
    } else {
      const placeholders = await page.locator('flt-semantics-placeholder').count();
      const views = await page.locator('flutter-view, flt-glass-pane').count();
      parts.push(`placeholder ${placeholders}, flutter view ${views}`);
    }
  } catch (error) {
    parts.push(`diagnosis failed: ${firstLine(error)}`);
  }
  if (log) {
    if (log.pageErrors.length) {
      parts.push(`page errors ${log.pageErrors.slice(0, 3).join(' | ')}`);
    }
    if (log.consoleErrors.length) {
      parts.push(`console errors ${log.consoleErrors.slice(0, 3).join(' | ')}`);
    }
    if (log.failedResources.length) {
      parts.push(`failed resources ${log.failedResources.slice(0, 3).join(' | ')}`);
    }
  }
  return parts.join(' ; ');
}

// ----------------------------------------------------------------- semantics

/**
 * Everything the semantics tree exposes, as one searchable string.
 *
 * Read from the `flt-semantics` nodes themselves rather than document.body, so
 * the canvas, the loader and the script tags never pollute the result.
 * Playwright's locators pierce Flutter's shadow root, which a bare
 * `document.querySelectorAll` would not.
 */
export async function semanticsText(page) {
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

/**
 * Switch Flutter's semantics tree on and wait until it holds something.
 *
 * Idempotent and self-healing: a hash-only route change keeps the tree on, a
 * full load or a rebuild can drop it, and a pointer that reaches the glass
 * pane can toggle it back off. So the placeholder is re-activated whenever the
 * tree is empty, using a synthetic DOM click that the canvas cannot intercept.
 */
export async function enableSemantics(page, timeout = SEMANTICS_TIMEOUT) {
  await page.waitForSelector('flutter-view, flt-glass-pane', { timeout });

  const deadline = Date.now() + timeout;
  let attempts = 0;

  while (Date.now() < deadline) {
    if ((await page.locator('flt-semantics').count()) > 0) {
      const text = await semanticsText(page);
      if (text.trim()) return text;
    }

    const placeholder = page.locator('flt-semantics-placeholder');
    if ((await placeholder.count()) > 0) {
      attempts += 1;
      await placeholder
        .first()
        .evaluate((node) => node.click())
        .catch(() => {});
    }

    await page.waitForTimeout(250);
  }

  throw new Error(
    `semantics never populated after ${attempts} activation attempts; ${await diagnose(page)}`,
  );
}

/** Poll the semantics tree until `needle` appears, or fail with what was there. */
export async function waitForText(page, needle, timeout = 20000) {
  const deadline = Date.now() + timeout;
  let seen = '';
  while (Date.now() < deadline) {
    seen = await semanticsText(page);
    if (seen.includes(needle)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(
    `text ${JSON.stringify(needle)} never appeared; semantics held: ${excerpt(seen) || '(nothing)'}`,
  );
}

/** Poll until `needle` has gone, so a stale dialog cannot satisfy a later check. */
export async function waitForTextGone(page, needle, timeout = 15000) {
  const deadline = Date.now() + timeout;
  let seen = '';
  while (Date.now() < deadline) {
    seen = await semanticsText(page);
    if (!seen.includes(needle)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(
    `text ${JSON.stringify(needle)} never cleared; semantics held: ${excerpt(seen)}`,
  );
}

/**
 * Activate the control a screen reader would call `name`.
 *
 * Flutter exposes a control's accessible name as `aria-label`, `title` or its
 * text content, so all three are matched. Activation is a DOM `click` on the
 * nearest tappable semantics node, which is the path assistive technology
 * takes; a pointer click would depend on the node's painted position and can
 * land on the canvas instead.
 *
 * `which` picks the first or last match, because the mobile sheet and the
 * footer can both carry the same label.
 */
export async function clickName(page, name, which = 'first') {
  const outcome = await page.locator('flt-semantics').evaluateAll(
    (nodes, args) => {
      const matches = nodes.filter((node) => {
        const label = node.getAttribute('aria-label') ?? '';
        const title = node.getAttribute('title') ?? '';
        const text = (node.textContent ?? '').trim();
        return label === args.name || title === args.name || text === args.name;
      });
      if (matches.length === 0) return { clicked: false, matches: 0 };

      const target = args.which === 'last' ? matches[matches.length - 1] : matches[0];

      // Walk up to the node that actually carries the action.
      let element = target;
      for (let depth = 0; depth < 8 && element; depth += 1) {
        const role = element.getAttribute('role') ?? '';
        if (role === 'button' || role === 'link' || element.hasAttribute('flt-tappable')) {
          break;
        }
        const parent = element.parentElement;
        element = parent && parent.tagName === 'FLT-SEMANTICS' ? parent : null;
      }

      (element ?? target).click();
      return { clicked: true, matches: matches.length };
    },
    { name, which },
  );

  if (!outcome.clicked) {
    throw new Error(
      `no control named ${JSON.stringify(name)}; semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
    );
  }
}

/** Poll until a control is exposed under `name`. */
export async function waitForAccessibleName(page, name, timeout = 20000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const count = await page
      .locator(
        `flt-semantics[aria-label="${cssAttr(name)}"], flt-semantics[title="${cssAttr(name)}"]`,
      )
      .count();
    if (count > 0) return;
    if ((await semanticsText(page)).includes(name)) return;
    await page.waitForTimeout(200);
  }
  throw new Error(
    `no control exposed the name ${JSON.stringify(name)}; semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
  );
}

// ---------------------------------------------------------------- navigation

/** The route the browser is showing, as Flutter's hash strategy writes it. */
export const currentHash = (page) => new URL(page.url()).hash;

export async function waitForHash(page, expected, timeout = 20000) {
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
export async function assertFitsViewport(page, label) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return Math.max(doc.scrollWidth, body ? body.scrollWidth : 0) - window.innerWidth;
  });
  assertTrue(overflow <= 1, `${label}: horizontal overflow of ${overflow}px`);
}

// -------------------------------------------------------------- environment

export function isLoopback(url, origin) {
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
export function startServer() {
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

export async function launchBrowser() {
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
