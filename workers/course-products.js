export const COURSE_PRODUCTS = Object.freeze({
  bundle: {
    id: 'bundle',
    page: '/downloads/r/a84d39f62c17-bundle.html',
    paymentLinks: ['plink_1UMkGNKFfiU4ONpq7iAAyHg9'],
    assets: ['/downloads/r/a84d39f62c17-bundle.html','/courses/bundle-course.js','/courses/depth/bundle-depth.js'],
    grants: ['bundle','starter','offer-pricing','digital-launch','content-planner','automation-audit','growth-90day','prompt-systems'],
  },
  'offer-pricing': {
    id: 'offer-pricing',
    page: '/downloads/r/4c8d72a19e34-offer-pricing.html',
    paymentLinks: ['plink_1UMnY1KFfiU4ONpqNAr5eE4Z'],
    assets: ['/downloads/r/4c8d72a19e34-offer-pricing.html','/courses/offer-pricing-course.js','/courses/depth/offer-pricing-depth.js'],
    grants: ['offer-pricing'],
  },
  'digital-launch': {
    id: 'digital-launch',
    page: '/downloads/r/63ad9e7c4f12-digital-launch.html',
    paymentLinks: ['plink_1UMnYCKFfiU4ONpqI4nmJQs1'],
    assets: ['/downloads/r/63ad9e7c4f12-digital-launch.html','/courses/digital-launch-course.js','/courses/depth/digital-launch-depth.js'],
    grants: ['digital-launch'],
  },
  'content-planner': {
    id: 'content-planner',
    page: '/downloads/r/2d6e1c9b73af-planner.html',
    paymentLinks: ['plink_1UMkGKKFfiU4ONpqOOP7cIem'],
    assets: ['/downloads/r/2d6e1c9b73af-planner.html','/courses/content-planner-course.js','/courses/depth/content-planner-depth.js'],
    grants: ['content-planner'],
  },
  'automation-audit': {
    id: 'automation-audit',
    page: '/downloads/r/91b6f0e3a247-automation-audit.html',
    paymentLinks: ['plink_1UMnY9KFfiU4ONpqPKYFdwza'],
    assets: ['/downloads/r/91b6f0e3a247-automation-audit.html','/courses/automation-audit-course.js','/courses/depth/automation-audit-depth.js'],
    grants: ['automation-audit'],
  },
  'growth-90day': {
    id: 'growth-90day',
    page: '/downloads/r/c2719ab84d55-90day-growth.html',
    paymentLinks: ['plink_1UMnYEKFfiU4ONpqu0euTdxL'],
    assets: ['/downloads/r/c2719ab84d55-90day-growth.html','/courses/90day-growth-course.js','/courses/depth/90day-growth-depth.js'],
    grants: ['growth-90day'],
  },
  'prompt-systems': {
    id: 'prompt-systems',
    page: '/downloads/r/e5f49c20b713-prompt-systems.html',
    paymentLinks: ['plink_1UMnYGKFfiU4ONpqAyUNUk5A'],
    assets: ['/downloads/r/e5f49c20b713-prompt-systems.html','/courses/prompt-systems-course.js','/courses/depth/prompt-systems-depth.js'],
    grants: ['prompt-systems'],
  },
});

export const STARTER_PAYMENT_LINK = 'plink_1UMkGIKFfiU4ONpqOgPMoTBR';
export const STARTER_PAGE = '/downloads/r/7f9c2a4e8b61-starter.html';

const PATH_TO_PRODUCT = new Map();
const PAYMENT_LINK_TO_GRANTS = new Map([[STARTER_PAYMENT_LINK,['starter']]]);
for (const product of Object.values(COURSE_PRODUCTS)) {
  for (const asset of product.assets) PATH_TO_PRODUCT.set(asset, product.id);
  for (const paymentLink of product.paymentLinks) PAYMENT_LINK_TO_GRANTS.set(paymentLink, [...product.grants]);
}

export function productForPaidPath(path) {
  return PATH_TO_PRODUCT.get(String(path || '')) || null;
}

export function grantsForPaymentLink(paymentLink) {
  return [...(PAYMENT_LINK_TO_GRANTS.get(String(paymentLink || '')) || [])];
}

export function productCookieName(product) {
  if (product === 'starter') return 'tat_starter_access';
  return `tat_course_${String(product || '').replace(/[^a-z0-9]+/gi,'_').toLowerCase()}`;
}

export function isProductLandingPage(path, product) {
  if (product === 'starter') return path === STARTER_PAGE;
  return COURSE_PRODUCTS[product]?.page === path;
}

export const PAID_COURSE_ASSETS = Object.freeze(
  [...new Set(Object.values(COURSE_PRODUCTS).flatMap(product=>product.assets))].sort()
);
