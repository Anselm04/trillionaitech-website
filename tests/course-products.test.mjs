import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  COURSE_PRODUCTS,
  PAID_COURSE_ASSETS,
  STARTER_PAGE,
  STARTER_PAYMENT_LINK,
  grantsForPaymentLink,
  productForPaidPath,
  productCookieName,
} from '../workers/course-products.js';

const deployer=fs.readFileSync('scripts/deploy-platform-assets.mjs','utf8');

const expectedProducts=['bundle','offer-pricing','digital-launch','content-planner','automation-audit','growth-90day','prompt-systems'];

test('paid course registry contains every current paid course product',()=>{
  assert.deepEqual(Object.keys(COURSE_PRODUCTS),expectedProducts);
  for(const product of Object.values(COURSE_PRODUCTS)){
    assert.ok(product.page.startsWith('/downloads/r/'));
    assert.ok(product.assets.includes(product.page));
    assert.ok(product.assets.some(path=>path.startsWith('/courses/')));
    assert.ok(product.paymentLinks.every(id=>id.startsWith('plink_')));
  }
  assert.equal(STARTER_PAGE,'/downloads/r/7f9c2a4e8b61-starter.html');
  assert.equal(STARTER_PAYMENT_LINK,'plink_1UMkGIKFfiU4ONpqOgPMoTBR');
});

test('bundle grants starter and every specialist product',()=>{
  const grants=grantsForPaymentLink('plink_1UMkGNKFfiU4ONpq7iAAyHg9');
  assert.deepEqual(grants,['bundle','starter','offer-pricing','digital-launch','content-planner','automation-audit','growth-90day','prompt-systems']);
});

test('individual payment links grant only their purchased product',()=>{
  assert.deepEqual(grantsForPaymentLink('plink_1UMnY1KFfiU4ONpqNAr5eE4Z'),['offer-pricing']);
  assert.deepEqual(grantsForPaymentLink('plink_1UMnYCKFfiU4ONpqI4nmJQs1'),['digital-launch']);
  assert.deepEqual(grantsForPaymentLink('plink_1UMkGKKFfiU4ONpqOOP7cIem'),['content-planner']);
  assert.deepEqual(grantsForPaymentLink('plink_1UMnY9KFfiU4ONpqPKYFdwza'),['automation-audit']);
  assert.deepEqual(grantsForPaymentLink('plink_1UMnYEKFfiU4ONpqu0euTdxL'),['growth-90day']);
  assert.deepEqual(grantsForPaymentLink('plink_1UMnYGKFfiU4ONpqAyUNUk5A'),['prompt-systems']);
});

test('every registered paid path resolves to the correct entitlement and stable cookie name',()=>{
  for(const product of Object.values(COURSE_PRODUCTS)){
    for(const asset of product.assets) assert.equal(productForPaidPath(asset),product.id);
    assert.match(productCookieName(product.id),/^tat_course_[a-z0-9_]+$/);
  }
  assert.equal(productCookieName('starter'),'tat_starter_access');
});

test('registry paid assets are unique and deployment derives from the registry',()=>{
  assert.equal(PAID_COURSE_ASSETS.length,new Set(PAID_COURSE_ASSETS).size);
  assert.match(deployer,/PAID_COURSE_ASSETS/);
  assert.match(deployer,/Paid course registry contains missing deploy assets/);
  assert.match(deployer,/registry-protected paid assets/);
});
