#!/usr/bin/env node
/**
 * Isolated enquiry journey qualification.
 *
 * Runs against a real, locally started intake server (platform/flagship/server/
 * main.ts on 127.0.0.1:8787 with local intake enabled) and the real compiled
 * Flutter web build that server serves. The first real response is dropped or held past the timeout after commit. The browser
 * drives the actual enquiry dialog through Flutter's semantics tree, and the
 * two replays below are real same-origin POSTs to the real endpoint.
 *
 * What it proves, in order:
 *   1. a product deep link or a service chosen from the directory opens the
 *      correct detail page;
 *   2. the enquiry dialog exposes two text fields and separate, unchecked
 *      reply and marketing permissions;
 *   3. the consent gate holds — "Record enquiry" is disabled and sends nothing
 *      until the reply-only box is ticked;
 *   4. a repeated activation makes only one request and retry after a lost
 *      202 recovers the same UUID receipt and the exact original payload;
 *   5. the visitor is told the receipt, and only after the server confirmed it;
 *   6. replaying the identical payload returns the same receipt (idempotent);
 *   7. reusing that request id with a different brief is refused with 409.
 *
 * Field discovery: Flutter web paints its labels onto the canvas, so the visible
 * "Email" and "What would you like to build?" strings never reach the semantics
 * text — only the counters and the buttons do. The accessible names live on the
 * native input/textarea elements Flutter nests inside each `role="textbox"`
 * semantics node, and sometimes on that node itself, so every field is located
 * by the union of those names (aria-label, placeholder, title, name) and filled
 * with real keystrokes. Where a build exposes no name at all the fields are
 * taken in document order, and the server-side payload assertion below is what
 * actually proves the right value reached the right field.
 *
 * Default: AppForge with optional updates declined. --service: marketing
 * service with updates accepted. --consultation: a Spanish mobile visitor
 * plans a website, cancels a draft and submits an edited brief without
 * marketing consent. --timeout: a late Manager acknowledgement after 12s.
 * Each invocation uses fictional data and its
 * own local server process so the real five-request limit stays in force.
 * The supervisor checks the reported request and receipt in disposable SQL.
 */

import { deepStrictEqual } from 'node:assert/strict';
import {
  launchBrowser,
  enableSemantics,
  clickName,
  waitForText,
  waitForTextGone,
  waitForHash,
  isLoopback,
  semanticsText,
  excerpt,
  firstLine,
  assertEqual,
  assertTrue,
} from './support.mjs';

/** The intake server the supervisor starts. Never opened by this script. */
const ORIGIN = 'http://127.0.0.1:8787';
const ENDPOINT = `${ORIGIN}/api/v1/enquiries`;

const TIMEOUT = process.argv[2] === '--timeout';
const SERVICE = process.argv[2] === '--service';
const CONSULTATION = process.argv[2] === '--consultation';
const GOAL = 'Un menú en español para mi cafetería ficticia.';
const DRAFT = [
  'Desarrollo de sitios web',
  'Tengo una idea',
  `Mi objetivo — ${GOAL}`,
  '',
  'Próximos pasos propuestos',
  '1. Escriba una página sobre a quién ayuda, qué problema resuelve y qué quiere que haga quien la visita.',
  '2. Haga una lista de las páginas que necesita (inicio, servicios, contacto) y de las palabras que ya usa para cada servicio.',
  '3. Reúna su logotipo, sus fotos y sus datos de contacto en una sola carpeta.',
].join('\n');
const SUBJECT = TIMEOUT ? 'manager' : CONSULTATION ? 'website-development' : SERVICE ? 'service-marketing' : 'appforge';
const EMAIL = TIMEOUT ? 'timeout@example.invalid' : CONSULTATION ? 'consultation@example.invalid' : SERVICE ? 'service@example.invalid' : 'qa@example.invalid';
const BRIEF = TIMEOUT ? 'Delayed local response qualification' : CONSULTATION ? `${GOAL} Añadir horarios y precios.` : SERVICE
  ? 'Automated local marketing service qualification'
  : 'Automated local enquiry qualification';
const SUBMIT = CONSULTATION ? 'Registrar consulta' : 'Record enquiry';
const OPEN_FORM = CONSULTATION ? 'Revisar la consulta' : SERVICE ? 'Discuss this service' : 'Register interest';
const RECORDING = CONSULTATION ? 'Registrando…' : 'Recording…';
async function expectNoReceipt(page, reason) {
  const text = await semanticsText(page);
  for (const notice of ['Enquiry recorded.', 'Consulta registrada.']) {
    assertTrue(!text.includes(notice), reason);
  }
}

/** Native fields Flutter nests inside its semantics tree. */
const NATIVE_FIELDS = 'flt-semantics input:not([type="checkbox"]), flt-semantics textarea';
/** The semantics node that owns a text field. */
const TEXTBOX_NODES = 'flt-semantics[role="textbox"]';
/** Anything Flutter exposes as a consent control. */
const CONSENT_CONTROLS =
  'flt-semantics[role="checkbox"], flt-semantics[role="switch"], flt-semantics input[type="checkbox"]';

const STEP_BUDGET = 45_000;
const RUN_BUDGET = 300_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

/** Compare accessible names without caring about case, spacing or a trailing *. */
const normalise = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[*:]+$/, '')
    .trim();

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
 * The label metadata of every text field currently in the tree.
 *
 * Names and attributes only — never a value — so a failure report can say which
 * fields were found without echoing anything a visitor typed.
 */
async function fieldMetadata(page) {
  return page
    .locator(`${NATIVE_FIELDS}, ${TEXTBOX_NODES}`)
    .evaluateAll((nodes) =>
      nodes.map((element) => {
        const host = element.closest('flt-semantics');
        const inner = element.matches('input, textarea')
          ? element
          : element.querySelector('input, textarea');
        const read = (el) =>
          el
            ? {
                ariaLabel: el.getAttribute('aria-label') ?? '',
                placeholder: el.getAttribute('placeholder') ?? '',
                title: el.getAttribute('title') ?? '',
                name: el.getAttribute('name') ?? '',
                role: el.getAttribute('role') ?? '',
              }
            : { ariaLabel: '', placeholder: '', title: '', name: '', role: '' };

        const self = read(element);
        const owner = read(host);
        const nested = read(inner);

        return {
          tag: element.tagName.toLowerCase(),
          role: self.role || owner.role || nested.role,
          ariaLabel: [self.ariaLabel, owner.ariaLabel, nested.ariaLabel]
            .filter(Boolean)
            .join(' '),
          placeholder: [self.placeholder, owner.placeholder, nested.placeholder]
            .filter(Boolean)
            .join(' '),
          title: [self.title, owner.title, nested.title].filter(Boolean).join(' '),
          name: [self.name, owner.name, nested.name].filter(Boolean).join(' '),
        };
      }),
    );
}

/**
 * The text fields to work with.
 *
 * Flutter nests a native input/textarea inside each `role="textbox"` semantics
 * node once semantics is on, so the native elements are preferred; the textbox
 * nodes themselves are the fallback for a build that has not created them yet.
 */
async function textFields(page) {
  const editable = page.locator(NATIVE_FIELDS);
  const editableCount = await editable.count();
  const boxes = page.locator(TEXTBOX_NODES);
  const boxCount = await boxes.count();

  if (editableCount >= 2 || editableCount >= boxCount) {
    return { locator: editable, count: editableCount, kind: 'native' };
  }
  return { locator: boxes, count: boxCount, kind: 'semantics' };
}

/** Every text value currently in the DOM, plus whatever has focus. */
async function readFieldValues(page) {
  const values = await page
    .locator(NATIVE_FIELDS)
    .evaluateAll((nodes) => nodes.map((node) => String(node.value ?? '')));

  const active = await page
    .evaluate(() => {
      const element = document.activeElement;
      return element && 'value' in element ? String(element.value ?? '') : '';
    })
    .catch(() => '');

  if (active) values.push(active);
  return values;
}

/** True once one of the live fields holds exactly `text`. */
async function hasValue(page, text) {
  const values = await readFieldValues(page);
  return values.some((value) => value === text);
}

/**
 * Find the field carrying `label`.
 *
 * Matching walks the accessible names Flutter exposes — on the native element,
 * on the semantics node that owns it, and on any input nested inside it. If none
 * matches, `fallbackIndex` takes the field at that position in document order
 * and says so in the log, because the payload assertion is the real proof.
 */
async function locateField(page, label, fallbackIndex) {
  const fields = await textFields(page);
  if (fields.count === 0) {
    throw new Error(
      `no text field is exposed; field metadata: ${JSON.stringify(await fieldMetadata(page))}`,
    );
  }

  const needle = normalise(label);
  const metadata = [];

  for (let index = 0; index < fields.count; index += 1) {
    const node = fields.locator.nth(index);
    const meta = await node.evaluate((element) => {
      const host = element.closest('flt-semantics');
      const inner = element.matches('input, textarea')
        ? element
        : element.querySelector('input, textarea');
      const read = (el) =>
        el
          ? {
              ariaLabel: el.getAttribute('aria-label') ?? '',
              placeholder: el.getAttribute('placeholder') ?? '',
              title: el.getAttribute('title') ?? '',
              name: el.getAttribute('name') ?? '',
              role: el.getAttribute('role') ?? '',
            }
          : { ariaLabel: '', placeholder: '', title: '', name: '', role: '' };

      const self = read(element);
      const owner = read(host);
      const nested = read(inner);

      return {
        tag: element.tagName.toLowerCase(),
        role: self.role || owner.role || nested.role,
        ariaLabel: [self.ariaLabel, owner.ariaLabel, nested.ariaLabel]
          .filter(Boolean)
          .join(' '),
        placeholder: [self.placeholder, owner.placeholder, nested.placeholder]
          .filter(Boolean)
          .join(' '),
        title: [self.title, owner.title, nested.title].filter(Boolean).join(' '),
        name: [self.name, owner.name, nested.name].filter(Boolean).join(' '),
      };
    });
    metadata.push(meta);

    const haystack = normalise(
      [meta.ariaLabel, meta.placeholder, meta.title, meta.name]
        .filter(Boolean)
        .join(' '),
    );
    if (haystack && haystack.includes(needle)) {
      return { locator: node, meta, matched: 'accessible name', kind: fields.kind };
    }
  }

  if (fallbackIndex < fields.count) {
    console.log(
      `        note: no accessible name matched ${JSON.stringify(label)}; using field ${fallbackIndex} of ${fields.count} in document order`,
    );
    return {
      locator: fields.locator.nth(fallbackIndex),
      meta: metadata[fallbackIndex],
      matched: 'document order',
      kind: fields.kind,
    };
  }

  throw new Error(
    `no field matched ${JSON.stringify(label)} and there is no field ${fallbackIndex}; field metadata: ${JSON.stringify(metadata)}`,
  );
}

/**
 * Focus a field the way assistive technology would.
 *
 * The click goes to the `role="textbox"` semantics node, which is what Flutter
 * listens on; a pointer click at a coordinate can land on the canvas instead.
 */
async function focusField(page, locator) {
  await locator.evaluate((element) => {
    const host = element.closest('flt-semantics[role="textbox"]') ?? element;
    host.click();
    if (typeof element.focus === 'function') element.focus();
  });
  await page.waitForTimeout(200);
}

/**
 * Type into the field carrying `label`, with real keystrokes.
 *
 * The characters are typed so Flutter's own text handling runs rather than a
 * value being injected behind its back, and the result is read back so a silent
 * no-op fails here rather than three steps later.
 */
export async function typeInto(page, label, text, fallbackIndex) {
  const field = await locateField(page, label, fallbackIndex);

  await focusField(page, field.locator);
  await page.keyboard.type(text, { delay: 20 });
  await page.waitForTimeout(250);
  if (await hasValue(page, text)) return;

  // Some builds only accept an inserted composition rather than key events.
  await focusField(page, field.locator);
  await page.keyboard.insertText(text);
  await page.waitForTimeout(250);
  if (await hasValue(page, text)) return;

  const lengths = (await readFieldValues(page)).map((value) => value.length);
  throw new Error(
    `typing into ${JSON.stringify(label)} did not stick (matched by ${field.matched}, ${field.kind} fields); ` +
      `field metadata: ${JSON.stringify(field.meta)}; field value lengths: ${JSON.stringify(lengths)}`,
  );
}

/** True once a control with this accessible name is in the tree. */
async function controlPresent(page, name) {
  return page.locator('flt-semantics').evaluateAll(
    (nodes, args) =>
      nodes.some((node) => {
        const label = node.getAttribute('aria-label') ?? '';
        const title = node.getAttribute('title') ?? '';
        const text = (node.textContent ?? '').trim();
        return label === args.name || title === args.name || text === args.name;
      }),
    { name },
  );
}

/**
 * Wait until the dialog is really open.
 *
 * The painted labels never reach the semantics text, so the evidence is
 * structural: two text fields, the submit control, and a consent control.
 */
async function waitForForm(page, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  let seen = 'nothing yet';

  while (Date.now() < deadline) {
    const editable = await page.locator(NATIVE_FIELDS).count();
    const boxes = await page.locator(TEXTBOX_NODES).count();
    const fields = Math.max(editable, boxes);
    const submit = await controlPresent(page, SUBMIT);
    const consent = await page.locator(CONSENT_CONTROLS).count();

    if (fields >= 2 && submit && consent >= 2) return;

    seen = `${fields} text field(s), ${consent} consent control(s), submit ${submit ? 'present' : 'absent'}`;
    await page.waitForTimeout(200);
  }

  throw new Error(
    `the enquiry form never exposed two text fields, both consent controls and ${JSON.stringify(SUBMIT)} (${seen}); ` +
      `field metadata: ${JSON.stringify(await fieldMetadata(page))}; ` +
      `semantics held: ${excerpt(await semanticsText(page)) || '(nothing)'}`,
  );
}

/**
 * Flutter may nest a native input in its semantics checkbox. Count each
 * control once, using the visible order only when names are not exposed.
 */
async function consents(page, toggle = null) {
  return page.locator(CONSENT_CONTROLS).evaluateAll((nodes, action) => {
    const controls = [...new Set(nodes.map((node) =>
      node.closest('flt-semantics[role="checkbox"], flt-semantics[role="switch"]') ??
      node.closest('flt-semantics') ?? node,
    ))];
    if (controls.length !== 2) throw new Error(`expected two consent controls, found ${controls.length}`);
    const label = (node) => [node.getAttribute('aria-label'), node.textContent,
      node.querySelector('input')?.getAttribute('aria-label')].join(' ').toLowerCase();
    const marketing = controls.find((node) => /updates|novedades/.test(label(node))) ?? controls[1];
    const reply = controls.find((node) => /reply|respuesta/.test(label(node))) ?? controls[0];
    if (reply === marketing) throw new Error('reply and marketing must be distinct controls');
    if (action) {
      (action === 'marketing' ? marketing : reply).click();
      return;
    }
    const checked = (node) => {
      const input = node.querySelector('input[type="checkbox"]');
      const aria = node.getAttribute('aria-checked') ?? input?.getAttribute('aria-checked');
      return aria ?? String(input?.checked);
    };
    return { reply: checked(reply), marketing: checked(marketing) };
  }, toggle);
}

async function expectConsents(page, reply, marketing) {
  const deadline = Date.now() + 4000;
  let actual;
  do {
    actual = await consents(page);
    if (actual.reply === String(reply) && actual.marketing === String(marketing)) return;
    await page.waitForTimeout(100);
  } while (Date.now() < deadline);
  assertEqual(actual.reply, String(reply), 'reply permission');
  assertEqual(actual.marketing, String(marketing), 'marketing permission');
}

// Check the actual dialog input rather than matching a copy of the worksheet
// behind it. Use Chromium's text insertion for accented characters.
async function editField(page, label, index, before, after) {
  const { locator } = await locateField(page, label, index);
  await locator.scrollIntoViewIfNeeded({ timeout: 7000 });
  await focusField(page, locator);
  const expectValue = async (expected, when) => {
    const deadline = Date.now() + 4000;
    do {
      const matches = await locator.evaluate((node, value) => {
        const input = node.matches('input, textarea') ? node : node.querySelector('input, textarea');
        const current = input ?? document.activeElement;
        return current?.value === value;
      }, expected);
      if (matches) return;
      await page.waitForTimeout(100);
    } while (Date.now() < deadline);
    throw new Error(`${label} did not match the expected value ${when} editing`);
  };
  await expectValue(before, 'before');
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(after);
  await expectValue(after, 'after');
}

// The native editing element can update before Flutter finishes moving the
// canvas for the focused field. Wait for an enabled, stationary pointer
// target in the visible page, then perform exactly one ordinary click.
async function previewSpanishPlan(page) {
  const name = 'Ver mi plan';
  const button = page.getByRole('button', { name, exact: true });
  const { width, height } = page.viewportSize();
  const deadline = Date.now() + 10_000;
  let previous;
  let stable = 0;
  let status;
  await page.mouse.move(width / 2, height / 2);
  while (Date.now() < deadline) {
    const box = await button.boundingBox({ timeout: 1500 });
    const enabled = await button.isEnabled();
    const y = box && box.y + box.height / 2;
    status = { enabled, y, stable };
    if (box && enabled && previous != null && Math.abs(previous - y) < 1) {
      if (y < 110 || y > height - 50) {
        await page.mouse.wheel(0, y - height / 2);
        stable = 0;
      } else if (++stable >= 3) {
        await button.click({ timeout: 5000 });
        await waitForText(page, 'Su plan');
        await waitForText(page, 'Revisar la consulta');
        return;
      }
    } else {
      stable = 0;
    }
    previous = y;
    await page.waitForTimeout(100);
  }
  throw new Error('Spanish plan button never became actionable: ' + JSON.stringify(status));
}

async function planWebsite(page, posts) {
  const press = (name) => page.getByRole('button', { name, exact: true })
    .click({ timeout: 10_000 });
  await step('open the planner from the Spanish mobile homepage', async () => {
    await waitForText(page, 'Language: English');
    await clickName(page, 'Language: English');
    await waitForText(page, 'Español');
    await clickName(page, 'Español');
    await waitForText(page, 'Construir mi negocio');
    await waitForText(page, 'Nuestra visión de futuro');
    await waitForText(page, 'Puede planificar en su dispositivo o consultar a nuestra IA sobre su proyecto. No se genera software automáticamente.');
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    assertTrue(description.includes('Siete productos están en desarrollo y dos están planificados.'), 'Spanish stages');
    assertTrue(description.includes('No se admiten compras.'), 'Spanish checkout status');
    assertEqual(await page.locator('html').getAttribute('lang'), 'es', 'Spanish document language');
    await press('Construir mi negocio');
    await waitForHash(page, '#/contact');
    await press('Preparar un plan');
    await press('Desarrollo de sitios web');
    await press('Tengo una idea');
    await editField(page, 'Mi objetivo', 0, '', GOAL);
    await previewSpanishPlan(page);
    assertEqual(posts.length, 0, 'planning must stay local');
  });

  await step('cancel the edited consultation without recording a lead', async () => {
    await press(OPEN_FORM);
    await waitForForm(page);
    await expectConsents(page, false, false);
    await editField(page, 'Correo electrónico', 0, '', 'cancelled@example.invalid');
    await editField(page, '¿Qué le gustaría construir?', 1, DRAFT, 'Descartar este borrador.');
    await consents(page, 'reply');
    await expectConsents(page, true, false);
    await consents(page, 'marketing');
    await expectConsents(page, true, true);
    await press('Cancelar');
    await waitForTextGone(page, SUBMIT);
    await waitForText(page, OPEN_FORM);
    await expectNoReceipt(page, 'no success after cancelling');
    assertEqual(posts.length, 0, 'opening and cancelling a draft must not submit it');
  });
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
  assertEqual(process.argv.length, SERVICE || CONSULTATION || TIMEOUT ? 3 : 2,
    'usage: node enquiry.mjs [--service|--consultation|--timeout]');
  console.log(`Enquiry journey for ${SUBJECT} against ${ORIGIN}`);

  await step('preflight: the intake server is accepting enquiries', async () => {
    const response = await fetch(`${ORIGIN}/api/v1/catalogue`, {
      redirect: 'error',
      headers: { accept: 'application/json' },
    });
    assertEqual(response.status, 200, 'catalogue status');

    const listing = await response.json();
    assertEqual(listing.version, 1, 'catalogue version');
    assertEqual(listing.acceptingEnquiries, true, 'acceptingEnquiries');
    assertEqual(listing.checkout, false, 'checkout');
    assertEqual(Array.isArray(listing.products) ? listing.products.length : -1, 9, 'product count');
    assertTrue(
      listing.products.some((product) => product.slug === (TIMEOUT ? 'manager' : SERVICE ? 'marketing' : 'appforge')),
      'expected product missing from catalogue',
    );
    assertTrue(listing.enquirySubjects.includes(SUBJECT), `catalogue cannot accept ${SUBJECT}`);
  });

  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: CONSULTATION ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
    serviceWorkers: 'block',
  });

  const blocked = [];
  const posts = [];
  const pageErrors = [];

  try {
    /* Nothing leaves the machine: every non-loopback request is aborted before
       it is dispatched, and the list is asserted empty at the end. There is no
       exception for fonts or anything else. */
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

    const entry = CONSULTATION ? '/' : SERVICE ? '/services' : `/products/${SUBJECT}`;
    await step(`open ${entry} in the compiled website`, async () => {
      const response = await page.goto(`${ORIGIN}${entry}`, {
        waitUntil: 'domcontentloaded',
      });
      assertTrue(response !== null, 'no navigation response');
      if (!CONSULTATION) await waitForHash(page, `#${entry}`);
      await enableSemantics(page);
    });

    if (CONSULTATION) {
      await planWebsite(page, posts);
    } else if (SERVICE) {
      await step('choose the marketing service from the directory', async () => {
        await page.getByRole('button', { name: /View Marketing and customer acquisition/i })
          .click({ timeout: 10_000 });
        await waitForHash(page, '#/services/marketing');
      });
    }

    await step(`the page exposes ${OPEN_FORM}`, async () => {
      await waitForText(page, OPEN_FORM);
    });

    await step(`${OPEN_FORM} opens the enquiry form`, async () => {
      await clickName(page, OPEN_FORM);
      await waitForForm(page);
      await expectConsents(page, false, false);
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
      if (CONSULTATION) {
        await editField(page, 'Correo electrónico', 0, '', EMAIL);
        await editField(page, '¿Qué le gustaría construir?', 1, DRAFT, BRIEF);
        return;
      }
      await typeInto(page, 'Email', EMAIL, 0);
      await typeInto(page, 'What would you like to build?', BRIEF, 1);
    });

    await step('optional updates alone cannot authorise a reply', async () => {
      await consents(page, 'marketing');
      await expectConsents(page, false, true);
      assertEqual((await controlDisabled(page, SUBMIT)).disabled, true, 'marketing alone');
      await clickName(page, SUBMIT);
      assertEqual(posts.length, 0, 'POSTs without reply consent');
      if (!SERVICE) {
        await consents(page, 'marketing');
        await expectConsents(page, false, false);
      }
    });

    await step('reply consent enables submission without changing optional updates', async () => {
      await consents(page, 'reply');
      await expectConsents(page, true, SERVICE);

      const state = await controlDisabled(page, SUBMIT);
      assertTrue(state.found, 'Record enquiry disappeared after consent');
      assertEqual(state.disabled, false, 'Record enquiry enabled after consent');
    });

    let receipt = '';
    let payload = null;

    let committed;
    const failure = TIMEOUT ? 'a late response' : 'a lost response';
    await step(`${failure} after commit leaves the form open without claiming success`, async () => {
      // Hold the real response so a second click cannot race the network.
      // Only drop it after the server has committed the enquiry and outbox.
      const release = Promise.withResolvers();
      const returned = Promise.withResolvers();
      const started = performance.now();
      await page.route(ENDPOINT, async (route) => {
        const response = await route.fetch({maxRedirects: 0});
        committed = {status: response.status(), data: await response.json()};
        await release.promise;
        if (TIMEOUT) {
          // Forward the original response, including its real database receipt.
          // Delaying the acknowledgement is the only fault injected.
          await route.fulfill({response});
          returned.resolve();
        } else {
          await route.abort('connectionreset');
        }
      }, {times: 1});
      try {
        await clickName(page, SUBMIT);
        await waitForText(page, RECORDING, 5000);
        assertEqual((await controlDisabled(page, RECORDING)).disabled, true, 'busy submit');
        await clickName(page, RECORDING);
        await expectNoReceipt(page, 'no early receipt');
        if (TIMEOUT) {
          await waitForText(page, 'Connection interrupted', 25_000);
          assertTrue(performance.now() - started >= 12_000, 'real client timeout elapsed');
          await expectNoReceipt(page, 'timeout cannot confirm a receipt');
          assertEqual(posts.length, 1, 'timeout cannot start an automatic second POST');
        }
      } finally {
        release.resolve();
      }
      if (TIMEOUT) {
        await returned.promise;
        await page.evaluate(() => new Promise(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await expectNoReceipt(page, 'a late reply cannot silently close the form');
      }
      await waitForText(page, CONSULTATION ? 'Conexión interrumpida' : 'Connection interrupted');
      assertEqual(posts.length, 1, 'one POST despite repeated activation and lost response');
      await expectConsents(page, true, SERVICE);
      assertEqual(committed.status, 202, 'first response');
      assertEqual(committed.data.status, 'recorded', 'first commit');
      assertTrue(UUID.test(committed.data.receipt), 'first receipt must be a UUID');
      await expectNoReceipt(page, 'no false confirmation');
      const state = await controlDisabled(page, SUBMIT);
      assertTrue(state.found && state.disabled === false, 'manual retry remains available');
    });

    if (TIMEOUT) {
      await step('a delayed 202 leaves the same details ready for manual retry', async () => {
        assertEqual(posts[0].body.email, EMAIL, 'email before retry');
        assertEqual(posts[0].body.brief, BRIEF, 'brief before retry');
        await waitForText(page, 'Retry without changing your details.');
        await expectConsents(page, true, false);
        await expectNoReceipt(page, 'the user has not retried');
      });
    }

    await step('retrying the form recovers the committed 202 and original UUID receipt', async () => {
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

      assertEqual(posts.length, 2, 'one POST per manual attempt');
      assertEqual(payload.requestId, posts[0].body.requestId, 'unchanged request ID');
      deepStrictEqual(payload, posts[0].body, 'unchanged payload after interrupted response');
      assertEqual(receipt, committed.data.receipt, 'receipt after a lost response');
    });

    await step('the submission carries the promised payload', async () => {
      assertTrue(payload !== null, 'no payload captured');
      assertEqual(payload.product, SUBJECT, 'enquiry subject');
      assertEqual(payload.reply, true, 'reply');
      assertEqual(payload.marketing, SERVICE, 'marketing');
      assertEqual(payload.email, EMAIL, 'email');
      assertEqual(payload.brief, BRIEF, 'brief');
      assertTrue(
        UUID.test(String(payload.requestId)),
        `requestId is not a UUID: ${JSON.stringify(payload.requestId)}`,
      );
    });

    await step('the visitor is told the receipt only after the server confirmed it', async () => {
      await waitForText(page, CONSULTATION
        ? `Consulta registrada. Referencia ${receipt}`
        : `Enquiry recorded. Reference ${receipt}`);
      await waitForTextGone(page, SUBMIT);
      if (CONSULTATION) await waitForText(page, OPEN_FORM);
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

    if (SERVICE) {
      await step('replaying a receipt cannot silently change marketing consent', async () => {
        const conflict = await post(page, { ...payload, marketing: false });
        assertEqual(conflict.status, 409, 'changed marketing permission status');
        assertEqual(conflict.body?.error, 'idempotency_conflict', 'changed marketing permission error');
      });
    }
    assertEqual(posts.length, SERVICE ? 5 : 4, 'total POSTs including explicit replays');

    await step('the run made no external request', async () => {
      const external = blocked;
      assertEqual(external.length, 0, `external requests: ${external.join(' | ')}`);
    });

    await step('the page raised no uncaught error', async () => {
      assertEqual(pageErrors.length, 0, `page errors: ${pageErrors.join(' | ')}`);
    });

    console.log(`\nRecorded receipt ${receipt}`);
    console.log(`Recorded request ${payload.requestId}`);
    console.log(`${passed} checks passed`);
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

if (import.meta.main) {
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
}
