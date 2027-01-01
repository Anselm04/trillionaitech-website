/**
 * TrillionAI Tech — Cloudflare flagship serving adapter.
 *
 * Wraps the existing live Worker handler (passed in unchanged) and answers
 * only the selected apex routes of the flagship release. Everything else —
 * www, /index.html, the shop, protected courses, downloads, callbacks,
 * policies, sitemap and unlisted paths — is handed to the existing handler
 * with the exact Request, env and ctx it would have received.
 *
 * The route decision is the one in ../browser/domain-plan.mjs planRoutes().
 * The manifest, the catalogue rows and the enquiry subjects are injected by
 * the assembly step (assemble.mjs); nothing here reads the filesystem, the
 * network or a secret. When a binding is absent the route fails closed with
 * JSON 503 rather than falling through to the shop's /index.html.
 */

import { domain, planRoutes } from '../browser/domain-plan.mjs';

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
    if (host !== domain) return { kind: 'legacy' };

    const path = url.pathname;
    const method = request.method;
    const trimmed = path.replace(/\/$/, '');

    if ((method === 'GET' || method === 'HEAD') && publicPages.has(trimmed)) {
      return { kind: 'redirect', path: trimmed, query: url.search.replaceAll('#', '%23') };
    }

    const decision = owner({ host, method, target: path, candidate: true });
    if (decision === 'existing') return { kind: 'legacy' };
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
      'x-robots-tag': 'noindex, nofollow',
      'x-content-type-options': 'nosniff',
    };
    if (request.method === 'HEAD') {
      await upstream.body?.cancel();
      return new Response(null, { status: 200, headers });
    }
    return new Response(upstream.body, { status: 200, headers });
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
      case 'notFound':
        return json(404, { error: 'not_found' });
      case 'redirect':
        return new Response(null, {
          status: 302,
          headers: { ...NO_STORE, location: '/' + route.query + '#' + route.path },
        });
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
