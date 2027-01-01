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
  const modules = ['/storefront-entry.mjs', '/domain-plan.mjs'];
  const destinations = new Set(['/', '/api/v1/catalogue', '/api/v1/enquiries',
    '/api/v1/consultation/chat', '/api/v1/consultation/slots', '/api/v1/consultation/book', ...modules]);
  for (const path of [...pages, ...files]) {
    if (reserved(path) || modules.includes(path) || path === '/api' || path.startsWith('/api/') || !path.startsWith('/') || path.startsWith('//') ||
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

// Render only the proposed apex homepage in memory. Keep the original
// noindex shell and its closed sales wording. Never use a request Host,
// arbitrary query string or customer text to generate the share links.
export function prepareApexHomepage(html) {
  const titles = [...html.matchAll(/<title>([^<>"]+)<\/title>/g)];
  const descriptions = [...html.matchAll(/<meta name="description" content="([^"<>]+)">/g)];
  if (titles.length !== 1 || descriptions.length !== 1 ||
      !html.includes('<meta name="robots" content="noindex,nofollow">') ||
      html.split('</head>').length !== 2 || /canonical|og:|twitter:/i.test(html)) {
    throw new Error('Review the preview metadata before preparing the apex homepage');
  }
  const url = 'https://' + domain + '/';
  const tags = [
    '<link rel="canonical" href="' + url + '">',
    '<meta property="og:url" content="' + url + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + titles[0][1] + '">',
    '<meta property="og:description" content="' + descriptions[0][1] + '">',
    '<meta property="og:image" content="' + url + 'assets/assets/brand/hero.jpg">',
    '<meta name="twitter:card" content="summary_large_image">',
  ];
  return withStorefrontBookmarks(html).replace('</head>', () => tags.join('\n') + '\n</head>');
}
