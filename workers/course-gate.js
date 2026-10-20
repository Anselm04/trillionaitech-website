const STARTER_PAGE = '/downloads/r/7f9c2a4e8b61-starter.html';
const STARTER_PAYMENT_LINK = 'plink_1UMkGIKFfiU4ONpqOgPMoTBR';
const BUNDLE_PAYMENT_LINK = 'plink_1UMkGNKFfiU4ONpq7iAAyHg9';
const STARTER_COOKIE = 'tat_starter_access';
const ACCESS_SECONDS = 60 * 60 * 24 * 180;
const ENTITLEMENT_PREFIX = 'entitlement:starter:';

const PROTECTED = new Map([
  [STARTER_PAGE, 'starter'],
  ['/courses/starter-course.js', 'starter'],
  ['/courses/depth/starter-depth.js', 'starter'],
  ['/courses/gold-standard-starter.js', 'starter'],
  ['/courses/gold-standard-starter.css', 'starter'],
  ['/courses/gold-standard-starter-visuals.css', 'starter'],
  ['/courses/knowledge/ai-business-starter.json', 'starter'],
  ['/platform/capabilities.js', 'starter'],
  ['/platform/tutor/course-guide-provider.js', 'starter'],
  ['/platform/tutor/course-retrieval.js', 'starter'],
  ['/platform/tutor/tutor-controller.js', 'starter'],
  ['/platform/tutor/tutor-policy.js', 'starter'],
  ['/platform/tutor/tutor-provider.js', 'starter'],
  ['/platform/tutor/webllm-provider.js', 'starter'],
  ['/platform/tutor/tutor-ui.js', 'starter'],
  ['/platform/tutor/tutor.css', 'starter'],
  ['/assets/course-starter/customer-evidence-map.svg', 'starter'],
  ['/assets/course-starter/offer-engine.svg', 'starter'],
  ['/assets/course-starter/pricing-engine.svg', 'starter'],
]);

const PUBLIC_KV = new Map([
  ['/ai-business-starter-kit.html', '/ai-business-starter-kit.html'],
]);

function protectedProductFor(path) {
  if (PROTECTED.has(path)) return PROTECTED.get(path);
  if (path.startsWith('/platform/tutor/')) return 'starter';
  if (path.startsWith('/platform/voice/')) return 'starter';
  if (path.startsWith('/platform/xr/')) return 'starter';
  if (path.startsWith('/platform/video/')) return 'starter';
  if (path.startsWith('/courses/xr/')) return 'starter';
  if (path.startsWith('/courses/video/')) return 'starter';
  if (path.startsWith('/vendor/sherpa-onnx/')) return 'starter';
  return null;
}

const COURSE_KV_PATHS = path => path.startsWith('/courses/') || path.startsWith('/platform/tutor/') || path.startsWith('/platform/voice/') || path.startsWith('/platform/xr/') || path.startsWith('/platform/video/') || path.startsWith('/vendor/sherpa-onnx/') || path === '/platform/capabilities.js' || path.startsWith('/assets/course-starter/') || path.startsWith('/downloads/r/');
const SECURITY_BASE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
};

export function permissionsPolicyFor(path) {
  return path === STARTER_PAGE
    ? 'camera=(), microphone=(self), geolocation=(), xr-spatial-tracking=(self)'
    : 'camera=(), microphone=(), geolocation=(), xr-spatial-tracking=()';
}

function securityHeaders(path = '') {
  return { ...SECURITY_BASE, 'permissions-policy': permissionsPolicyFor(path) };
}

function typeFor(path) {
  if (path.endsWith('.html')) return 'text/html; charset=utf-8';
  if (path.endsWith('.css')) return 'text/css; charset=utf-8';
  if (path.endsWith('.js') || path.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (path.endsWith('.json')) return 'application/json; charset=utf-8';
  if (path.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  if (path.endsWith('.vtt')) return 'text/vtt; charset=utf-8';
  if (path.endsWith('.srt')) return 'application/x-subrip; charset=utf-8';
  if (path.endsWith('.txt')) return 'text/plain; charset=utf-8';
  if (path.endsWith('.mp4')) return 'video/mp4';
  if (path.endsWith('.webm')) return 'video/webm';
  if (path.endsWith('.wasm')) return 'application/wasm';
  if (path.endsWith('.data') || path.endsWith('.onnx') || path.endsWith('.bin')) return 'application/octet-stream';
  return 'text/plain; charset=utf-8';
}

function isBinaryPath(path) {
  return path.endsWith('.wasm') || path.endsWith('.data') || path.endsWith('.onnx') || path.endsWith('.bin') || path.endsWith('.mp4') || path.endsWith('.webm');
}

export function binaryMetadataKey(path) { return `binary-meta:${path}`; }

export function parseByteRange(header, size) {
  const total = Number(size);
  if (!header || !Number.isFinite(total) || total <= 0) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match || (!match[1] && !match[2])) return null;
  let start;
  let end;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(match[1]);
    if (!Number.isInteger(start) || start < 0 || start >= total) return null;
    end = match[2] ? Number(match[2]) : total - 1;
    if (!Number.isInteger(end) || end < start) return null;
    end = Math.min(total - 1, end);
  }
  return { start, end };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}
function bytesToHex(bytes) { return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join(''); }
function base64UrlToString(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return atob(base64);
}
async function hmacBytes(message, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)));
}
async function hmacBase64Url(message, secret) { return bytesToBase64Url(await hmacBytes(message, secret)); }
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

export async function createAccessToken({ product, sessionId, now = Math.floor(Date.now() / 1000) }, secret) {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ p: product, s: sessionId, exp: now + ACCESS_SECONDS })));
  return `${payload}.${await hmacBase64Url(payload, secret)}`;
}
export async function verifyAccessToken(token, product, secret, now = Math.floor(Date.now() / 1000)) {
  try {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature) return false;
    const expected = await hmacBase64Url(payload, secret);
    if (!timingSafeEqual(signature, expected)) return false;
    const data = JSON.parse(base64UrlToString(payload));
    return data.p === product && typeof data.s === 'string' && data.s.startsWith('cs_') && Number(data.exp) >= now;
  } catch (_) { return false; }
}
export function cookieValue(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

export async function verifyStripeSignature(payload, signatureHeader, signingSecret, now = Math.floor(Date.now() / 1000)) {
  if (!signatureHeader || !signingSecret) return false;
  const fields = signatureHeader.split(',').map(v => v.trim());
  const timestamp = fields.find(v => v.startsWith('t='))?.slice(2);
  const signatures = fields.filter(v => v.startsWith('v1=')).map(v => v.slice(3));
  if (!timestamp || !signatures.length || Math.abs(now - Number(timestamp)) > 300) return false;
  const expected = bytesToHex(await hmacBytes(`${timestamp}.${payload}`, signingSecret));
  return signatures.some(sig => timingSafeEqual(sig, expected));
}

async function recordStripeEntitlement(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response('Webhook unavailable', { status: 503 });
  const payload = await request.text();
  const valid = await verifyStripeSignature(payload, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET);
  if (!valid) return new Response('Invalid signature', { status: 400 });
  let event;
  try { event = JSON.parse(payload); } catch (_) { return new Response('Invalid JSON', { status: 400 }); }
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return new Response('ok', { status: 200 });
  const session = event.data?.object || {};
  if (session.payment_status !== 'paid' || !session.id?.startsWith('cs_')) return new Response('ok', { status: 200 });
  if (![STARTER_PAYMENT_LINK, BUNDLE_PAYMENT_LINK].includes(session.payment_link)) return new Response('ok', { status: 200 });
  await env.COURSE_KV.put(`${ENTITLEMENT_PREFIX}${session.id}`, JSON.stringify({ product: 'starter', payment_link: session.payment_link, created: event.created || Math.floor(Date.now()/1000) }));
  return new Response('ok', { status: 200 });
}

async function hasEntitlement(env, sessionId) {
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId || '')) return false;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (await env.COURSE_KV.get(`${ENTITLEMENT_PREFIX}${sessionId}`)) return true;
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 400));
  }
  return false;
}

function accessRequired() {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Purchase required — TrillionAI Tech</title><style>body{margin:0;background:#050716;color:#f8fbff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}.card{max-width:680px;border:1px solid #2c496e;border-radius:24px;background:#0b1530;padding:32px}.btn{display:inline-block;margin-top:16px;padding:12px 18px;border-radius:12px;background:#25f4ff;color:#04101d;font-weight:800;text-decoration:none}a{color:#25f4ff}</style></head><body><main class="card"><h1>This course is for purchasers.</h1><p>If you have just paid, use the page Stripe redirected you to. Your completed purchase securely unlocks the course in this browser.</p><p>If you already purchased and need access restored, email <a href="mailto:support@trillionaitech.com">support@trillionaitech.com</a> from the email used at checkout.</p><a class="btn" href="/ai-business-starter-kit.html">View the AI Business Starter Kit</a></main></body></html>`, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...securityHeaders('') } });
}

function responseHeaders(path, isProtected) {
  const headers = new Headers({ 'content-type': typeFor(path), ...securityHeaders(path) });
  if (isProtected) {
    headers.set('cache-control', 'private, no-store, max-age=0');
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
  } else {
    headers.set('cache-control', 'public, max-age=300');
  }
  return headers;
}

async function serveChunkedBinary(request, env, path, isProtected, metadata) {
  const count = Number(metadata?.chunkCount || 0);
  const size = Number(metadata?.size || 0);
  const prefix = String(metadata?.chunkPrefix || '');
  if (!Number.isInteger(count) || count <= 0 || !Number.isFinite(size) || size <= 0 || !prefix) return null;
  const headers = responseHeaders(path, isProtected);
  headers.set('content-type', metadata.contentType || typeFor(path));
  headers.set('content-length', String(size));
  headers.set('accept-ranges', 'none');
  if (request.method === 'HEAD') return new Response(null, { status:200, headers });
  let index = 0;
  const stream = new ReadableStream({
    async pull(controller) {
      if (index >= count) { controller.close(); return; }
      const chunk = await env.COURSE_KV.get(`${prefix}:${index}`, { type:'arrayBuffer' });
      if (chunk === null) {
        controller.error(new Error(`Missing protected binary chunk ${index}`));
        return;
      }
      controller.enqueue(new Uint8Array(chunk));
      index += 1;
    },
  });
  return new Response(stream, { status:200, headers });
}

function serveDirectBinary(request, path, isProtected, body) {
  const bytes = new Uint8Array(body);
  const size = bytes.byteLength;
  const headers = responseHeaders(path, isProtected);
  headers.set('accept-ranges', 'bytes');
  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    const range = parseByteRange(rangeHeader, size);
    if (!range) {
      headers.set('content-range', `bytes */${size}`);
      headers.set('content-length', '0');
      return new Response(null, { status:416, headers });
    }
    const slice = bytes.slice(range.start, range.end + 1);
    headers.set('content-range', `bytes ${range.start}-${range.end}/${size}`);
    headers.set('content-length', String(slice.byteLength));
    return new Response(request.method === 'HEAD' ? null : slice, { status:206, headers });
  }
  headers.set('content-length', String(size));
  return new Response(request.method === 'HEAD' ? null : bytes, { status:200, headers });
}

async function serveKv(request, env, path, isProtected) {
  if (isBinaryPath(path)) {
    const metadata = await env.COURSE_KV.get(binaryMetadataKey(path), { type:'json' });
    if (metadata) {
      const response = await serveChunkedBinary(request, env, path, isProtected, metadata);
      if (response) return response;
    }
    const body = await env.COURSE_KV.get(path, { type:'arrayBuffer' });
    if (body === null) return new Response('Course asset unavailable', { status:502, headers:securityHeaders(path) });
    return serveDirectBinary(request, path, isProtected, body);
  }
  const body = await env.COURSE_KV.get(path);
  if (body === null) return new Response('Course asset unavailable', { status: 502, headers: securityHeaders(path) });
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: responseHeaders(path, isProtected) });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/stripe-webhook') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
      return recordStripeEntitlement(request, env);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', ...securityHeaders(path) } });

    const publicKey = PUBLIC_KV.get(path);
    if (publicKey) return serveKv(request, env, publicKey, false);

    const product = protectedProductFor(path);
    if (product) {
      if (!env.ACCESS_SIGNING_SECRET) return new Response('Course access is temporarily unavailable', { status: 503, headers: { 'cache-control': 'no-store', ...securityHeaders(path) } });
      const sessionId = path === STARTER_PAGE ? url.searchParams.get('session_id') : null;
      if (sessionId) {
        if (!(await hasEntitlement(env, sessionId))) return accessRequired();
        const token = await createAccessToken({ product, sessionId }, env.ACCESS_SIGNING_SECRET);
        const clean = new URL(request.url);
        clean.searchParams.delete('session_id');
        const headers = new Headers({ Location: clean.toString(), 'cache-control': 'no-store', ...securityHeaders(path) });
        headers.append('set-cookie', `${STARTER_COOKIE}=${token}; Path=/; Max-Age=${ACCESS_SECONDS}; HttpOnly; Secure; SameSite=Lax`);
        return new Response(null, { status: 303, headers });
      }
      const token = cookieValue(request, STARTER_COOKIE);
      if (!(await verifyAccessToken(token, product, env.ACCESS_SIGNING_SECRET))) return accessRequired();
      return serveKv(request, env, path, true);
    }

    if (COURSE_KV_PATHS(path)) return serveKv(request, env, path, false);
    return env.ORIGIN.fetch(request);
  },
};