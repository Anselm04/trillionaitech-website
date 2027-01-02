#!/usr/bin/env node
// Applies the owner-confirmed USD monthly prices to the flagship source.
//
// Owner directive (final): 27 amounts across the three paid tiers of the nine
// products. Tier names, layout, allowances and Enterprise configuration are
// untouched. The script is idempotent: running it on already-updated files
// changes nothing.
//
//   node platform/flagship/tool/apply-owner-prices.mjs [repo-root]

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? process.cwd();
const F = (p) => join(root, 'platform/flagship', p);

/** slug -> every tier price, in the order the tiers appear in product_plans.dart */
const PRICES = {
  appforge: ['$0', '$79', '$249', '$699', 'From $2,499'],
  marketing: ['$149', '$499', '$1,499', '$2,499'],
  manager: ['$99', '$299', '$899'],
  testlab: ['$149', '$499', '$1,499'],
  trillionengine: ['$99', '$349', '$999'],
  audit: ['$199', '$699', '$1,999'],
  observability: ['$99', '$349', '$999'],
  education: ['$79', '$199', '$599'],
  'trillionos-security': ['$99', '$399', '$999'],
};

/** slug -> tier -> monthly amount in cents, for the two self-serve products */
const CENTS = {
  appforge: [['Starter', 7900], ['Builder', 24900], ['Studio', 69900]],
  marketing: [['Starter', 14900], ['Growth', 49900], ['Agency', 149900]],
};

let changed = 0;
function write(path, before, after) {
  if (before !== after) {
    writeFileSync(F(path), after);
    changed++;
    console.log(`updated ${path}`);
  } else {
    console.log(`unchanged ${path}`);
  }
}

/* 1. Displayed prices ---------------------------------------------------- */
{
  const path = 'app/lib/product_plans.dart';
  const before = readFileSync(F(path), 'utf8');
  let src = before;
  for (const [slug, prices] of Object.entries(PRICES)) {
    const marker = `  '${slug}': ProductPlans(`;
    const start = src.indexOf(marker);
    if (start < 0) throw new Error(`product_plans.dart: no block for ${slug}`);
    let end = src.indexOf("\n  '", start + marker.length);
    const close = src.indexOf('\n};', start);
    if (end < 0 || (close >= 0 && close < end)) end = close;
    if (end < 0) throw new Error(`product_plans.dart: unterminated block ${slug}`);
    let i = 0;
    const block = src.slice(start, end).replace(/price: r'([^']*)',/g, () => {
      const next = prices[i++];
      if (next === undefined) throw new Error(`product_plans.dart: extra tier in ${slug}`);
      return `price: r'${next}',`;
    });
    if (i !== prices.length) {
      throw new Error(`product_plans.dart: ${slug} has ${i} tiers, expected ${prices.length}`);
    }
    src = src.slice(0, start) + block + src.slice(end);
  }
  write(path, before, src);
}

/* 2. Flutter price test --------------------------------------------------- */
{
  const path = 'app/test/product_plans_test.dart';
  const before = readFileSync(F(path), 'utf8');
  let src = before;
  for (const [slug, prices] of Object.entries(PRICES)) {
    const re = new RegExp(`expect\\(prices\\('${slug}'\\), <String>\\[[\\s\\S]*?\\]\\);`);
    if (!re.test(src)) throw new Error(`product_plans_test.dart: no expectation for ${slug}`);
    const list = prices.map((p) => `r'${p}'`).join(', ');
    src = src.replace(re, `expect(prices('${slug}'), <String>[${list}]);`);
  }
  write(path, before, src);
}

/* 3. Worker checkout amounts --------------------------------------------- */
{
  const path = 'cloudflare/handler.mjs';
  const before = readFileSync(F(path), 'utf8');
  const rows = Object.entries(CENTS).map(([slug, tiers]) => {
    const inner = tiers.map(([t, c]) => `['${t}',${c}]`).join(',');
    return `  ['${slug}', new Map([${inner}])],`;
  });
  const block = `const SELF_SERVE = new Map([\n${rows.join('\n')}\n]);`;
  if (!/const SELF_SERVE = new Map\(\[[\s\S]*?\]\);/.test(before)) {
    throw new Error('handler.mjs: SELF_SERVE table not found');
  }
  write(path, before, before.replace(/const SELF_SERVE = new Map\(\[[\s\S]*?\]\);/, block));
}

/* 4. Serving test amounts ------------------------------------------------- */
{
  const path = join(root, 'tests/flagship-cloudflare-serving.test.mjs');
  let before = null;
  try {
    before = readFileSync(path, 'utf8');
  } catch {
    before = null;
  }
  if (before === null) {
    console.log('unchanged tests/flagship-cloudflare-serving.test.mjs (absent)');
  } else {
    // Ordered so an amount written by one rule is never rewritten by a later one.
    const src = before
      .replace(/\b19900\b/g, '24900')
      .replace(/\b49900\b/g, '69900')
      .replace(/\b39900\b/g, '49900')
      .replace(/\b99900\b/g, '149900');
    if (src !== before) {
      writeFileSync(path, src);
      changed++;
      console.log('updated tests/flagship-cloudflare-serving.test.mjs');
    } else {
      console.log('unchanged tests/flagship-cloudflare-serving.test.mjs');
    }
  }
}

console.log(`\n${changed} file(s) updated.`);
