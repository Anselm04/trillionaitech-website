const STARTER_PAGE = '/downloads/r/7f9c2a4e8b61-starter.html';
const STARTER_PAYMENT_LINK = 'plink_1UMkGIKFfiU4ONpqOgPMoTBR';
const STARTER_COOKIE = 'tat_starter_access';
const ACCESS_SECONDS = 60 * 60 * 24 * 180;

const PROTECTED = new Map([
  [STARTER_PAGE, 'starter'],
  ['/courses/starter-course.js', 'starter'],
  ['/courses/depth/starter-depth.js', 'starter'],
  ['/courses/gold-standard-starter.js', 'starter'],
  ['/courses/gold-standard-starter.css', 'starter'],
  ['/courses/gold-standard-starter-visuals.css', 'starter'],
  ['/assets/course-starter/customer-evidence-map.svg', 'starter'],
  ['/assets/course-starter/offer-engine.svg', 'starter'],
  ['/assets/course-starter/pricing-engine.svg', 'starter'],
]);

const COURSE_KV_PATHS = (path) => path.startsWith('/courses/') || path.startsWith('/assets/course-starter/') || path.startsWith('/downloads/r/');

const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

function typeFor(path) {
  if (path.endsWith('.html')) return 'text/html; charset=utf-8';
  if (path.endsWith('.css')) return 'text/css; charset=utf-8';
  if (path.endsWith('.js')) return 'application/javascript; charset=utf-8';
  if (path.endsWith('.json')) return 'application/json; charset=utf-8';
  if (path.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  return 'text/plain; charset=utf-8';
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToString(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return atob(base64);
}

async function hmac(message, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return bytesToBase64Url(new Uint8Array(sig));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

export async function createAccessToken({ product, sessionId, now = Math.floor(Date.now() / 1000) }, secret) {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ p: product, s: sessionId, exp: now + ACCESS_SECONDS })));
  return `${payload}.${await hmac(payload, secret)}`;
}

export async function verifyAccessToken(token, product, secret, now = Math.floor(Date.now() / 1000)) {
  try {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature) return false;
    const expected = await hmac(payload, secret);
    if (!timingSafeEqual(signature, expected)) return false;
    const data = JSON.parse(base64UrlToString(payload));
    return data.p === product && typeof data.s === 'string' && data.s.startsWith('cs_') && Number(data.exp) >= now;
  } catch (_) {
    return false;
  }
}

export function cookieValue(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

export async function verifyStripeSession(sessionId, env) {
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(sessionId || '')) return false;
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  if (!response.ok) return false;
  const session = await response.json();
  return session.livemode === true && session.payment_status === 'paid' && session.payment_link === STARTER_PAYMENT_LINK;
}

function accessRequired() {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Purchase required — TrillionAI Tech</title><style>body{margin:0;background:#050716;color:#f8fbff;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}.card{max-width:680px;border:1px solid #2c496e;border-radius:24px;background:#0b1530;padding:32px}.btn{display:inline-block;margin-top:16px;padding:12px 18px;border-radius:12px;background:#25f4ff;color:#04101d;font-weight:800;text-decoration:none}a{color:#25f4ff}</style></head><body><main class="card"><h1>This course is for purchasers.</h1><p>If you have just paid, use the access page Stripe redirected you to. That link verifies the completed purchase and securely unlocks the course in your browser.</p><p>If you already purchased and need access restored, email <a href="mailto:support@trillionaitech.com">support@trillionaitech.com</a> from the email used at checkout.</p><a class="btn" href="/ai-business-starter-kit.html">View the AI Business Starter Kit</a></main></body></html>`, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SECURITY } });
}

async function serveKv(request, env, path, isProtected) {
  const body = await env.COURSE_KV.get(path);
  if (body === null) return new Response('Course asset unavailable', { status: 502, headers: SECURITY });
  const headers = new Headers({ 'content-type': typeFor(path), ...SECURITY });
  if (isProtected) {
    headers.set('cache-control', 'private, no-store, max-age=0');
    headers.set('x-robots-tag', 'noindex, nofollow, noarchive');
  } else {
    headers.set('cache-control', 'public, max-age=300');
  }
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD', ...SECURITY } });

    const product = PROTECTED.get(path);
    if (product) {
      if (!env.ACCESS_SIGNING_SECRET || !env.STRIPE_SECRET_KEY) return new Response('Course access is temporarily unavailable', { status: 503, headers: { 'cache-control': 'no-store', ...SECURITY } });

      const sessionId = path === STARTER_PAGE ? url.searchParams.get('session_id') : null;
      if (sessionId) {
        const validPurchase = await verifyStripeSession(sessionId, env);
        if (!validPurchase) return accessRequired();
        const token = await createAccessToken({ product, sessionId }, env.ACCESS_SIGNING_SECRET);
        const clean = new URL(request.url);
        clean.searchParams.delete('session_id');
        const headers = new Headers({ Location: clean.toString(), 'cache-control': 'no-store', ...SECURITY });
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
