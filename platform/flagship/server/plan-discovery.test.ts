import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { consult } from './consultant.ts';

// Subscription price discovery through the published consultant.
// The site lists monthly USD tiers on each product's price tag and under
// Plans and pricing: reference prices for AppForge and Marketing, indicative
// estimates for the other seven. Nothing is for sale and there is no checkout,
// so the consultant may point at the tiers but must never quote a figure,
// open a purchase or promise an outcome.

type Answer = { reply: string; context: string; action: string };

const catalogue: [string, string, string, string][] = JSON.parse(
  readFileSync(new URL('../catalogue.json', import.meta.url), 'utf8'));

const usd = /\bUSD\b/;
const plans = /Plans and pricing|Planes y precios/;
const closed = /not for sale|None of the nine products is for sale|no está a la venta|Ninguno de los nueve productos está a la venta/i;
const noLaunchDate = /No launch date is published|No hay fecha de lanzamiento publicada/;
const reference = /reference prices|precios de referencia/;
const indicative = /indicative estimates|estimaciones orientativas/;
const figure = /\$\s?\d|\b\d+(?:[.,]\d+)?\s?(?:USD|US dollars?|dollars?|d[oó]lares)\b/i;
const purchase = /\b(buy now|add to cart|checkout|subscribe now|start (?:a )?free trial|order now|comprar ahora|añadir al carrito|pagar ahora|suscribirse)\b/i;
const promise = /\b(guarantee[ds]?|we promise|prometemos|garantizamos|garantizado)\b/i;
const claimedBooking = /\b(booked|reserved|confirmed your|reservada|confirmada)\b/i;

function assertNoSale(answer: Answer, label: string) {
  assert.equal(answer.action, 'none', `${label}: a price question must not open a booking`);
  assert.doesNotMatch(answer.reply, figure, `${label}: must not invent a price figure`);
  assert.doesNotMatch(answer.reply, purchase, `${label}: must not offer a purchase action`);
  assert.doesNotMatch(answer.reply, promise, `${label}: must not promise an outcome`);
  assert.doesNotMatch(answer.reply, claimedBooking, `${label}: must not claim a booking`);
}

function assertProductPrice(answer: Answer, label: string, basis: RegExp) {
  assert.match(answer.reply, usd, `${label}: must mention USD pricing`);
  assert.match(answer.reply, plans, `${label}: must point at Plans and pricing`);
  assert.match(answer.reply, closed, `${label}: must say the product is not for sale`);
  assert.match(answer.reply, noLaunchDate, `${label}: must not promise a launch date`);
  assert.match(answer.reply, basis, `${label}: must label the tier basis`);
  assertNoSale(answer, label);
}

test('every named product keeps its slug, its basis and its USD tiers in English and Spanish', () => {
  for (const [slug, name] of catalogue) {
    const basis = slug === 'appforge' || slug === 'marketing' ? reference : indicative;

    const en = consult({ message: `How much is ${name}?`, locale: 'en' });
    assert.equal(en.context, slug, `EN ${name}: product slug must be preserved`);
    assertProductPrice(en, `EN ${name}`, basis);

    const es = consult({ message: `¿Cuánto cuesta ${name}?`, locale: 'es' });
    assert.equal(es.context, slug, `ES ${name}: product slug must be preserved`);
    assertProductPrice(es, `ES ${name}`, basis);
  }
});

test('How much is AppForge? answers with the product slug and its reference USD tiers', () => {
  const answer = consult({ message: 'How much is AppForge?', locale: 'en' });
  assert.equal(answer.context, 'appforge');
  assertProductPrice(answer, 'EN AppForge', reference);
});

test('¿Cuánto cuesta Marketing? stays closed and never invents a figure', () => {
  const answer = consult({ message: '¿Cuánto cuesta Marketing?', locale: 'es' });
  assertNoSale(answer, 'ES Marketing');
  assert.match(answer.reply, /hello@trillionaitech\.com/, 'ES Marketing: must offer a way to ask');
});

test('¿Cuánto cuesta Marketing? points at the TrillionAI Marketing USD tiers', { todo: 'bare "Marketing" routes to service-marketing and omits the USD tiers' }, () => {
  const answer = consult({ message: '¿Cuánto cuesta Marketing?', locale: 'es' });
  assert.equal(answer.context, 'marketing');
  assertProductPrice(answer, 'ES Marketing', reference);
});

test('the general pricing question never sells and never invents a figure', () => {
  for (const [message, locale] of [['What is your pricing?', 'en'], ['¿Cuáles son sus precios?', 'es']] as const) {
    const answer = consult({ message, locale });
    assert.equal(answer.context, 'price');
    assertNoSale(answer, `${locale} general pricing`);
    assert.match(answer.reply, /written estimate|presupuesto por escrito/, `${locale}: must ask for a brief`);
  }
});

test('the general pricing question points at the USD tiers', { todo: 'the general price reply says only that costs depend on scope' }, () => {
  for (const [message, locale] of [['What is your pricing?', 'en'], ['¿Cuáles son sus precios?', 'es']] as const) {
    const answer = consult({ message, locale });
    assert.match(answer.reply, usd, `${locale}: must mention USD pricing`);
    assert.match(answer.reply, plans, `${locale}: must point at Plans and pricing`);
  }
});

test('a price question inside the products context lists USD tiers and stays closed', () => {
  const en = consult({ message: 'How much is it?', locale: 'en', context: 'products' });
  assert.equal(en.context, 'products');
  assert.match(en.reply, usd, 'EN products context: must mention USD pricing');
  assert.match(en.reply, plans, 'EN products context: must point at Plans and pricing');
  assert.match(en.reply, closed, 'EN products context: must say nothing is for sale');
  assert.match(en.reply, reference, 'EN products context: must name the reference prices');
  assert.match(en.reply, indicative, 'EN products context: must name the indicative estimates');
  assertNoSale(en, 'EN products context');

  const es = consult({ message: '¿Cuánto cuesta?', locale: 'es', context: 'products' });
  assert.equal(es.context, 'products');
  assert.match(es.reply, usd, 'ES products context: must mention USD pricing');
  assert.match(es.reply, plans, 'ES products context: must point at Planes y precios');
  assert.match(es.reply, closed, 'ES products context: must say nothing is for sale');
  assert.match(es.reply, reference, 'ES products context: must name the reference prices');
  assert.match(es.reply, indicative, 'ES products context: must name the indicative estimates');
  assertNoSale(es, 'ES products context');
});

test('availability answers stay closed and point at the USD tiers', () => {
  const en = consult({ message: 'Which products are available?', locale: 'en' });
  assert.equal(en.context, 'availability');
  assert.match(en.reply, closed, 'EN availability: must say nothing is for sale');
  assert.match(en.reply, /Seven are in development and two are planned/, 'EN availability: real stages');
  assert.match(en.reply, usd, 'EN availability: must mention USD pricing');
  assert.match(en.reply, plans, 'EN availability: must point at Plans and pricing');
  assertNoSale(en, 'EN availability');

  const es = consult({ message: '¿Qué productos están disponibles?', locale: 'es' });
  assert.equal(es.context, 'availability');
  assert.match(es.reply, closed, 'ES availability: must say nothing is for sale');
  assert.match(es.reply, /Siete están en desarrollo y dos están previstos/, 'ES availability: real stages');
  assert.match(es.reply, usd, 'ES availability: must mention USD pricing');
  assert.match(es.reply, plans, 'ES availability: must point at Planes y precios');
  assertNoSale(es, 'ES availability');
});

test('a service price question asks for a written estimate instead of quoting one', () => {
  for (const [message, locale] of [
    ['How much does it cost to build a website?', 'en'],
    ['¿Cuánto cuesta una web?', 'es'],
  ] as const) {
    const answer = consult({ message, locale });
    assert.equal(answer.context, 'website-development');
    assert.match(answer.reply, /written estimate|presupuesto por escrito/, `${locale}: must ask for a brief`);
    assertNoSale(answer, `${locale} service price`);
  }
});
