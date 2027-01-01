// Offline routing plan. Nothing here registers a route, fetches a network
// resource or changes the Worker. Keep the existing handler as the default.
export const domain = 'trillionaitech.com';
const protectedPaths = [
  '/courses', '/assets/course-starter', '/downloads', '/learn', '/free',
  '/api/stripe-webhook', '/.well-known',
];
const reservedFiles = new Set([
  '/robots.txt', '/sitemap.xml', '/privacy.html', '/terms.html', '/refunds.html',
  '/affiliate-disclosure.html', '/disclosure.html', '/index.html',
  '/ai-business-starter-kit.html', '/styles.css', '/app.js', '/boot.js', '/assets/mark.svg',
]);
const fragment = new Set(['#main', '#top', '#shop', '#free', '#learn', '#about', '#how', '#what']);

// URL fragments never reach the server. Evaluate this part in a candidate
// browser shell before Flutter starts. Only known legacy anchors are mapped.
export function previousBookmark(path, hash, search = '') {
  if (search && (!search.startsWith('?') || search.includes('#'))) return null;
  return path === '/' && fragment.has(hash) ? '/index.html' + search + hash : null;
}

function reserved(path) {
  return reservedFiles.has(path) ||
    protectedPaths.some(prefix => path === prefix || path.startsWith(prefix + '/'));
}

export function planRoutes({ pages, files }) {
  const destinations = new Set(['/', '/api/v1/catalogue', '/api/v1/enquiries']);
  for (const path of [...pages, ...files]) {
    if (reserved(path) || path === '/api' || path.startsWith('/api/') || !path.startsWith('/') || path.startsWith('//') ||
        path.includes('\\') || path.includes('?') || path.includes('#') ||
        path.split('/').some(part => part.startsWith('.')) || path.endsWith('.map')) {
      throw new Error('Review reserved or unsafe candidate path ' + path);
    }
    destinations.add(path);
  }
  return function owner({ host, method, target, candidate = false }) {
    if (candidate !== true || host !== domain) return 'existing';
    const raw = target.split('?', 1)[0];
    if (reserved(raw)) return 'existing';
    if (raw.startsWith('/api/v1/')) {
      // Unknown API requests must never fall through to a sales endpoint.
      return destinations.has(raw) ? 'candidate' : 'reject';
    }
    if (method !== 'GET' && method !== 'HEAD') return 'existing';
    return destinations.has(raw) ? 'candidate' : 'existing';
  };
}

// For an explicitly selected candidate only. A normal preview has no separate
// /index.html storefront, so it must keep its original Flutter bootstrap.
export function withStorefrontBookmarks(html) {
  const bootstrap = '<script src="flutter_bootstrap.js" async></script>';
  const parts = html.split(bootstrap);
  if (parts.length !== 2 || parts.some(part => part.includes('flutter_bootstrap.js'))) {
    throw new Error('Expected a single Flutter bootstrap before installing storefront routing');
  }
  return parts.join('<script type="module" src="/storefront-entry.mjs"></script>');
}
