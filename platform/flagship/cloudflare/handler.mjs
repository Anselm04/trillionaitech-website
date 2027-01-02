// Public release boundary. Only receipt, customer and policy requests may
// reach the existing private guard. An unknown path must never fall through
// to its static origin. Local domain rehearsals keep their own old fixtures.
import { domain, planRoutes } from '../browser/domain-plan.mjs';

const CUSTOMER_FILES = new Set([
  '/api/stripe-webhook', '/privacy.html', '/terms.html', '/refunds.html',
  '/affiliate-disclosure.html', '/disclosure.html', '/styles.css',
  '/assets/mark.svg', '/assets/favicon.svg', '/assets/logo.svg',
]);
const CUSTOMER_PREFIXES = ['/downloads/r/', '/courses/', '/assets/course-starter/', '/.well-known/'];
const RETIRED = /^\/(?:shop|store|index(?:\.html)?|learn|free|ai-business-starter-kit\.html|404\.html|assets\/hero-trillionai\.svg|app\.js|boot\.js|domain-plan\.mjs)(?:\/|$)/i;
const ENTRY = '<script type="module" src="/storefront-entry.mjs"></script>';
const FALLBACK = `<div id="startup" class="preview" role="status">
  <h1>TrillionAI Tech</h1>
  <p>Any business. Every ambition. One intelligent ecosystem.</p>
  <p>Loading the website…</p>
  <p id="slow" hidden>Taking longer than expected? <a href="/" style="color:inherit">Try again</a>
  or <a href="mailto:hello@trillionaitech.com" style="color:inherit">email our team</a>.</p>
</div>
<script>
  const startup = document.getElementById('startup');
  const slow = setTimeout(() => document.getElementById('slow').hidden = false, 12000);
  window.addEventListener('flutter-first-frame', () => {
    clearTimeout(slow);
    startup.remove();
  }, { once: true });
</script>
<script src="flutter_bootstrap.js" async></script>`;
const META = 'Explore TrillionAI Tech’s nine software products and custom development services in New Zealand. Compare plans and discuss your project with our team.';

function publicShell(source) {
  if (source.split(ENTRY).length !== 2) throw new Error('invalid bootstrap');
  return source.replace(ENTRY, FALLBACK)
    .replace('content="noindex,nofollow"', 'content="index,follow"')
    .replace(/(<meta (?:name="description"|property="og:description") content=")[^"]*"/g, '$1' + META + '"')
    .replace('TrillionAI Tech — preview build', 'TrillionAI Tech — New Zealand');
}

const RESOURCES = new Map([
  ['/robots.txt', ['text/plain', 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /downloads/\nDisallow: /courses/\nSitemap: https://' + domain + '/sitemap.xml\n']],
  ['/sitemap.xml', ['application/xml', '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://' + domain + '/</loc></url></urlset>']],
  // Older cached documents still request this module. Never navigate away.
  ['/storefront-entry.mjs', ['text/javascript', "const s=document.createElement('script');s.src='/flutter_bootstrap.js';s.async=true;document.head.appendChild(s);"]],
]);

const ASSET_ORIGIN = 'https://assets.invalid';
const HOMEPAGE_ASSET = '/flagship-home.html';
const MAX_BODY_BYTES = 12288;
const MAX_MESSAGE = 800;
const CHAT_LIMIT = 40;
const WINDOW_MS = 60000;
const ACTIVE_LIMIT = 8;
const USAGE_ENTRIES = 4096;

const EXPECTED_MODULES = ['/domain-plan.mjs', '/storefront-entry.mjs'];
const SERVICE_SLUGS = [
  'website-development', 'website-redesign', 'mobile-apps', 'custom-software',
  'game-development', 'business-automation', 'marketing', 'security-review',
];
const STAGES = ['planned', 'in_development'];
const SLUG = /^[a-z][a-z0-9-]+$/;

const NO_STORE = Object.freeze({
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
});
const JSON_TYPE = 'application/json; charset=utf-8';

function json(status, body, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...NO_STORE, 'content-type': JSON_TYPE, ...extra },
  });
}

const validText = (value) => typeof value === 'string' && !/[\p{Cc}\p{Cs}]/u.test(value);

// JSON.parse keeps the last value of a repeated name, including escaped
// equivalents. The chat body has only scalar fields, so each colon outside a
// string must correspond to one distinct key in the parsed object.
function countFieldSeparators(source) {
  let count = 0;
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    if (quoted && source[i] === '\\') i++;
    else if (source[i] === '"') quoted = !quoted;
    else if (!quoted && source[i] === ':') count++;
  }
  return count;
}

async function readFields(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new RangeError('body too large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const source = new TextDecoder('utf8', { fatal: true }).decode(bytes);
  const parsed = JSON.parse(source);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (countFieldSeparators(source) !== Object.keys(parsed).length) return null;
  return parsed;
}

// Product services, never the public marketing site, own the authenticated
// customer, Stripe keys, idempotent orders and verified invoice fulfilment.
// No checkout binding or expired readiness attestation means no new payment.
const SELF_SERVE = new Map([
  ['appforge', new Map([['Starter',7900],['Builder',24900],['Studio',69900]])],
  ['marketing', new Map([['Starter',14900],['Growth',49900],['Agency',149900]])],
]);

async function planCheckout(request, env) {
  const unavailable = () => json(503, {error:'checkout_closed'});
  const invalid = () => json(400, {error:'invalid_plan'});
  if (request.method !== 'POST') return json(405, {error:'post_only'}, {allow:'POST'});
  const url = new URL(request.url);
  if (url.protocol !== 'https:' || url.port || url.search ||
      ![domain, 'www.' + domain].includes(url.host) ||
      request.headers.get('origin') !== url.origin ||
      ![null,'same-origin'].includes(request.headers.get('sec-fetch-site'))) {
    return json(403, {error:'origin'});
  }
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return json(415, {error:'json_required'});
  }
  let input;
  try { input = await readFields(request); } catch { return invalid(); }
  if (!input || Object.keys(input).sort().join(',') !== 'requestId,slug,tier') return invalid();
  const {slug,tier,requestId} = input;
  const cents = SELF_SERVE.get(slug)?.get(tier);
  if (!cents || typeof requestId !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)) return invalid();

  const gateway = slug === 'appforge' ? env?.APPFORGE_CHECKOUT : env?.MARKETING_CHECKOUT;
  const deadline = slug === 'appforge' ? env?.APPFORGE_RELEASE_UNTIL : env?.MARKETING_RELEASE_UNTIL;
  const now = Date.now();
  if (!gateway || typeof gateway.fetch !== 'function' ||
      typeof deadline !== 'string' || !/^\d{13}$/.test(deadline) ||
      Number(deadline) <= now) return unavailable();

  // Only an HttpOnly host-bound opaque ticket issued for this product is
  // eligible. The backend must redeem it and check account and tier before
  // calling its existing checkout service. Never forward the cookie jar.
  const cookie = '__Host-' + slug + '-order=';
  const tickets = (request.headers.get('cookie') || '').split(';')
      .map(v => v.trim()).filter(v => v.startsWith(cookie));
  const ticket = tickets[0]?.slice(cookie.length);
  if (tickets.length !== 1 || !ticket || !/^[A-Za-z0-9_-]{43,128}$/.test(ticket)) {
    return json(401, {error:'product_sign_in_required'});
  }
  try {
    const reply = await gateway.fetch(new Request('https://billing.internal/v1/plan-session', {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8000),
      headers:{'content-type':'application/json', 'authorization':'Bearer '+ticket,
        'idempotency-key':requestId},
      body:JSON.stringify({slug,tier,requestId}),
    }));
    if (reply.status === 401) return json(401, {error:'product_sign_in_required'});
    if (reply.status === 409) return json(409, {error:'existing_order'});
    if (reply.status !== 200 || reply.redirected ||
        reply.headers.get('content-type')?.split(';')[0] !== 'application/json') return unavailable();
    const s = await readFields(reply);
    if (!s || s.requestId !== requestId || s.tier !== tier || s.slug !== slug ||
        s.live !== true || s.mode !== 'subscription' || s.currency !== 'usd' ||
        s.interval !== 'month' || s.unitAmount !== cents || s.status !== 'open' ||
        !Number.isSafeInteger(s.expiresAt) || s.expiresAt < Date.now()+60000 ||
        Date.now() >= Number(deadline) || typeof s.url !== 'string' || s.url.length > 8192 ||
        !/^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_live_[a-zA-Z0-9]{6,160}(?:#[^\s]*)?$/.test(s.url)) return unavailable();
    return json(200, {slug,tier,requestId,unitAmount:cents,currency:'usd',testMode:false,url:s.url});
  } catch { return unavailable(); }
}

function readProducts(catalogue) {
  if (!Array.isArray(catalogue) || catalogue.length !== 9) {
    throw new Error('the catalogue must list exactly nine products');
  }
  const products = catalogue.map((row) => {
    if (!Array.isArray(row) || row.length !== 4) throw new Error('invalid catalogue row');
    const [slug, name, tagline, stage] = row;
    if (typeof slug !== 'string' || !SLUG.test(slug) || typeof name !== 'string' || !name ||
        typeof tagline !== 'string' || !tagline || !STAGES.includes(stage)) {
      throw new Error('invalid catalogue row: ' + String(slug));
    }
    return { slug, name, tagline, stage };
  });
  if (new Set(products.map((product) => product.slug)).size !== 9) {
    throw new Error('duplicate catalogue slug');
  }
  return products;
}

function readSubjects(subjects, products) {
  const rows = Array.isArray(subjects) ? subjects : subjects?.subjects;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('the enquiry subjects are missing');
  if (new Set(rows).size !== rows.length ||
      rows.some((row) => typeof row !== 'string' || !SLUG.test(row))) {
    throw new Error('invalid enquiry subjects');
  }
  if (!rows.includes('not-sure')) throw new Error('the enquiry subjects must include not-sure');
  if (products.some((product) => !rows.includes(product.slug))) {
    throw new Error('every catalogue slug must be an enquiry subject');
  }
  return rows;
}

function readManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') throw new Error('a release manifest is required');
  if (manifest.domain !== domain) throw new Error('the manifest is for another domain');
  const routes = manifest.routes;
  if (!routes || typeof routes !== 'object') throw new Error('the manifest has no route inventory');
  if (routes.homepage !== '/') throw new Error('the manifest homepage must be /');
  if (!Array.isArray(routes.reserved) || !routes.reserved.includes('/index.html')) {
    throw new Error('/index.html must stay reserved for the existing handler');
  }
  const modules = Array.isArray(routes.modules) ? routes.modules : [];
  if ([...modules].sort().join('|') !== [...EXPECTED_MODULES].sort().join('|')) {
    throw new Error('the manifest must list the two browser modules');
  }
  const files = Array.isArray(routes.files) ? routes.files : [];
  if (files.length === 0) throw new Error('the manifest file inventory is empty');
  return { modules, files };
}

/**
 * @param {object} options
 * @param {{ fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response }} options.legacy
 * @param {object} options.manifest  the release manifest (domain, routes)
 * @param {unknown} options.catalogue  the nine catalogue rows
 * @param {unknown} options.subjects  enquiry-subjects.json
 * @param {(question: { message: string, locale: string, context?: string }) => { reply: string, context: string, action: string }} options.consult
 */
export function createFlagshipHandler({ legacy, manifest, catalogue, subjects, consult } = {}) {
  if (!legacy || typeof legacy.fetch !== 'function') {
    throw new Error('a legacy handler with fetch() is required');
  }
  if (typeof consult !== 'function') throw new Error('a consult function is required');

  const { files } = readManifest(manifest);
  const products = readProducts(catalogue);
  const subjectRows = readSubjects(subjects, products);

  // planRoutes() adds the two browser modules itself and refuses reserved or
  // unsafe paths, so the inventory is validated before anything is served.
  let owner;
  try {
    owner = planRoutes({ pages: ['/'], files });
  } catch (error) {
    throw new Error('the route inventory is not acceptable: ' + error.message);
  }
  const probe = (target, method = 'GET') => owner({ host: domain, method, target, candidate: true });
  if (probe('/') !== 'candidate') throw new Error('the route plan does not claim the apex homepage');
  if (probe('/index.html') !== 'existing') throw new Error('/index.html must stay with the existing handler');
  if (probe('/api/v1/unknown') !== 'reject') throw new Error('unknown API paths must be rejected');

  const publicPages = new Set([
    '/ecosystem', '/products', '/services', '/solutions', '/industries',
    '/portfolio', '/about', '/faq', '/contact', '/privacy', '/terms',
    '/ai-and-automation', '/custom-development', '/security-and-trust', '/roadmap',
    ...products.map((product) => '/products/' + product.slug),
    ...SERVICE_SLUGS.map((slug) => '/services/' + slug),
  ]);

  const listing = JSON.stringify({
    version: 1,
    acceptingEnquiries: false,
    checkout: false,
    products,
    enquirySubjects: subjectRows,
  });

  let etagPromise;
  function catalogueEtag() {
    if (etagPromise === undefined) {
      etagPromise = crypto.subtle
        .digest('SHA-256', new TextEncoder().encode(listing))
        .then((digest) => '"' + Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') + '"')
        .catch(() => null);
    }
    return etagPromise;
  }

  const usage = new Map();
  let usageReset = Date.now() + WINDOW_MS;
  let active = 0;

  function decide(request) {
    const url = new URL(request.url);
    const host = request.headers.get('host') ?? url.host;
    if (host !== domain && host !== 'www.' + domain) return { kind: 'notFound' };

    const path = url.pathname;
    const method = request.method;
    if (path === '/api/v1/checkout/sessions') return { kind: 'planCheckout' };
    if (RETIRED.test(path)) return { kind: 'gone' };
    if (CUSTOMER_FILES.has(path) || CUSTOMER_PREFIXES.some(prefix => path.startsWith(prefix))) {
      return { kind: 'legacy' };
    }
    if (RESOURCES.has(path) && (method === 'GET' || method === 'HEAD')) {
      return { kind: 'resource', path };
    }
    const trimmed = path.replace(/\/$/, '');

    if ((method === 'GET' || method === 'HEAD') && publicPages.has(trimmed)) {
      return { kind: 'redirect', path: trimmed, query: url.search.replaceAll('#', '%23') };
    }

    const decision = owner({ host: domain, method, target: path, candidate: true });
    if (decision === 'existing') return { kind: 'notFound' };
    if (decision === 'reject') return { kind: 'notFound' };

    if (path === '/api/v1/catalogue') return { kind: 'catalogue' };
    if (path === '/api/v1/enquiries') return { kind: 'intake' };
    if (path === '/api/v1/consultation/chat') return { kind: 'chat' };
    if (path === '/api/v1/consultation/slots') return { kind: 'slots' };
    if (path === '/api/v1/consultation/book') return { kind: 'book' };
    if (path === '/') return { kind: 'homepage' };
    return { kind: 'file', path };
  }

  async function catalogueResponse(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json(405, { error: 'get_only' }, { allow: 'GET, HEAD' });
    }
    const etag = await catalogueEtag();
    const headers = { ...NO_STORE, 'content-type': JSON_TYPE };
    if (etag) headers.etag = etag;
    if (etag && request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers });
    }
    if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
    return new Response(listing, { status: 200, headers });
  }

  async function homepage(request, env) {
    const assets = env?.FLAGSHIP_ASSETS;
    if (!assets || typeof assets.fetch !== 'function') return json(503, { error: 'assets_unavailable' });
    const upstream = await assets.fetch(new Request(new URL(HOMEPAGE_ASSET, ASSET_ORIGIN), { method: 'GET' }));
    if (!upstream.ok) return json(503, { error: 'assets_unavailable' });
    const headers = {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'index, follow',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-frame-options': 'SAMEORIGIN',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'x-content-type-options': 'nosniff',
    };
    if (request.method === 'HEAD') {
      await upstream.body?.cancel();
      return new Response(null, { status: 200, headers });
    }
    return new Response(publicShell(await upstream.text()), { status: 200, headers });
  }

  async function serveFile(request, env, path) {
    const assets = env?.FLAGSHIP_ASSETS;
    if (!assets || typeof assets.fetch !== 'function') return json(503, { error: 'assets_unavailable' });
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    const upstream = await assets.fetch(new Request(new URL(path, ASSET_ORIGIN), { method }));
    if (!upstream.ok) return json(503, { error: 'assets_unavailable' });
    const headers = {
      'content-type': upstream.headers.get('content-type') ?? 'application/octet-stream',
      'cache-control': 'private, no-cache',
      'x-robots-tag': 'noindex, nofollow',
      'x-content-type-options': 'nosniff',
    };
    if (method === 'HEAD') {
      await upstream.body?.cancel();
      return new Response(null, { status: 200, headers });
    }
    return new Response(upstream.body, { status: 200, headers });
  }

  async function chat(request) {
    if (request.method !== 'POST') return json(405, { error: 'post_only' }, { allow: 'POST' });

    const url = new URL(request.url);
    const from = request.headers.get('origin');
    if (!from || from !== url.origin) return json(403, { error: 'origin' });
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
      return json(415, { error: 'json_required' });
    }

    const now = Date.now();
    if (now >= usageReset) {
      usage.clear();
      usageReset = now + WINDOW_MS;
    }
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    const entry = usage.get(ip) ?? { chat: 0 };
    if (entry.chat >= CHAT_LIMIT || active >= ACTIVE_LIMIT || (!usage.has(ip) && usage.size >= USAGE_ENTRIES)) {
      return json(429, { error: 'try_later' }, {
        'retry-after': String(Math.max(1, Math.ceil((usageReset - now) / 1000))),
      });
    }
    entry.chat += 1;
    usage.set(ip, entry);
    active += 1;
    try {
      let body;
      try {
        body = await readFields(request);
      } catch (error) {
        return json(error instanceof RangeError ? 413 : 400, { error: 'invalid_body' });
      }
      if (!body) return json(422, { error: 'invalid_request' });
      const keys = Object.keys(body).sort().join(',');
      if (!['locale,message', 'context,locale,message'].includes(keys) ||
          !['en', 'es'].includes(body.locale) ||
          typeof body.message !== 'string' || !body.message.trim() || body.message.length > MAX_MESSAGE ||
          !validText(body.message.replace(/[\r\n\t]/g, ' ')) ||
          ('context' in body && (typeof body.context !== 'string' || !/^[a-z0-9_-]{0,64}$/.test(body.context)))) {
        return json(422, { error: 'invalid_message' });
      }
      const answer = consult({ message: body.message, locale: body.locale, context: body.context });
      if (!answer || typeof answer !== 'object' || typeof answer.reply !== 'string' ||
          typeof answer.context !== 'string' || !['book', 'none', 'human'].includes(answer.action)) {
        return json(503, { error: 'unconfirmed' });
      }
      return json(200, { reply: answer.reply, context: answer.context, action: answer.action });
    } catch {
      return json(503, { error: 'unconfirmed' });
    } finally {
      active -= 1;
    }
  }

  async function handle(route, request, env) {
    switch (route.kind) {
      case 'resource': {
        const [type, body] = RESOURCES.get(route.path);
        return new Response(request.method === 'HEAD' ? null : body, {
          headers: { 'cache-control': 'no-cache', 'content-type': type + '; charset=utf-8', 'x-content-type-options': 'nosniff' },
        });
      }
      case 'gone':
        return new Response(request.method === 'HEAD' ? null : 'Gone', {
          status: 410, headers: { ...NO_STORE, 'content-type': 'text/plain; charset=utf-8' },
        });
      case 'notFound':
        if (request.method === 'HEAD') return new Response(null, { status: 404, headers: NO_STORE });
        return json(404, { error: 'not_found' });
      case 'redirect':
        return new Response(null, {
          status: 302,
          headers: { ...NO_STORE, location: '/' + route.query + '#' + route.path },
        });
      case 'planCheckout':
        return planCheckout(request, env);
      case 'catalogue':
        return catalogueResponse(request);
      case 'intake':
        if (request.method !== 'POST') return json(405, { error: 'post_only' }, { allow: 'POST' });
        return json(503, { error: 'intake_closed' });
      case 'slots':
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          return json(405, { error: 'read_only' }, { allow: 'GET, HEAD' });
        }
        return json(503, { error: 'calendar_closed' });
      case 'book':
        if (request.method !== 'POST') return json(405, { error: 'post_only' }, { allow: 'POST' });
        return json(503, { error: 'calendar_closed' });
      case 'chat':
        return chat(request);
      case 'homepage':
        return homepage(request, env);
      case 'file':
        return serveFile(request, env, route.path);
      default:
        return json(503, { error: 'unavailable' });
    }
  }

  return {
    async fetch(request, env, ctx) {
      let route;
      try {
        route = decide(request);
      } catch {
        return json(503, { error: 'unavailable' });
      }
      if (route.kind === 'legacy') return legacy.fetch(request, env, ctx);
      try {
        return await handle(route, request, env);
      } catch {
        return json(503, { error: 'unavailable' });
      }
    },
  };
}

export default createFlagshipHandler;
