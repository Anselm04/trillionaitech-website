import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consult } from './consultant.ts';

const ask=(message:string, locale:'en'|'es'='en', context?:string) =>
  consult({message,locale,context});
const hello=/hello@trillionaitech\.com/;
const support=/support@trillionaitech\.com/;
const policy=/https:\/\/trillionaitech\.com\/refunds\.html/;
const bookingReply=/No time is reserved|requiere confirmación directa/;

// A refusal of an appointment is not a request to meet. When the visitor says
// no to an appointment and asks for a website, app or system for their own
// clients, the answer is the build project, never the appointment desk.
test('a declined appointment plus a build request stays a project (English)', () => {
  for (const [message, expected] of [
    ["I need a booking app, but please don't schedule a meeting", 'mobile-apps'],
    ['No meeting needed, I just need a booking app', 'mobile-apps'],
    ["I don't want an appointment, I need a booking app for my clients", 'mobile-apps'],
    ["I don't want a call, I want to build a booking app", 'mobile-apps'],
    ['Can you help my clients book appointments online?', 'custom-software'],
  ] as const) {
    const result=ask(message);
    assert.equal(result.context,expected,message);
    assert.notEqual(result.action,'book',message);
    assert.doesNotMatch(result.reply,bookingReply,message);
    assert.doesNotMatch(result.reply,/cannot confirm, change or cancel/i,message);
  }
});

test('a declined appointment plus a build request stays a project (Spanish)', () => {
  for (const [message, expected] of [
    ['No quiero una cita, necesito una web para que mis clientes reserven', 'website-development'],
    ['No quiero agendar una cita, quiero una web de reservas', 'website-development'],
    ['Sin cita, necesito una web para que mis clientes reserven', 'website-development'],
    ['No necesito una cita, necesito una app para mis clientes', 'mobile-apps'],
    ['No quiero una reunión, necesito un sistema de reservas', 'custom-software'],
    ['No quiero una consulta, necesito automatizar las reservas', 'business-automation'],
    ['Necesito una app para que mis clientes reserven citas', 'mobile-apps'],
  ] as const) {
    const result=ask(message,'es');
    assert.equal(result.context,expected,message);
    assert.notEqual(result.action,'book',message);
    assert.doesNotMatch(result.reply,bookingReply,message);
    assert.doesNotMatch(result.reply,/no puede confirmar, cambiar ni cancelar/i,message);
  }
  // The booking-website project question is asked in Spanish, not English.
  const website=ask('No quiero una cita, necesito una web para que mis clientes reserven','es');
  assert.match(website.reply,/reservas|agenda/);
  assert.doesNotMatch(website.reply,/For customer bookings/);
});

// A request to meet about the same project is still a request to meet.
test('asking for a call about a booking project still offers the consultation', () => {
  for (const [message, locale] of [
    ['Can we have a call about my booking app?', 'en'],
    ['I would like a meeting with you to discuss my booking app', 'en'],
    ['Can we have a call?', 'en'],
    ['Can we arrange a call?', 'en'],
    ['¿Podemos tener una llamada?', 'es'],
    ['Can I book a consultation?', 'en'],
    ['Quiero reservar una cita', 'es'],
  ] as const) {
    const result=ask(message,locale);
    assert.equal(result.action,'book',message);
    assert.equal(result.context,'book',message);
    assert.match(result.reply,hello,message);
    assert.match(result.reply,bookingReply,message);
    assert.doesNotMatch(result.reply,/you.re booked|appointment (is )?confirmed|cita confirmada|hemos enviado/i,message);
  }
});

// Refusals, existing appointments and calling software never open a booking.
test('refusals, existing appointments and calling software never start a booking', () => {
  for (const [message, locale] of [
    ["Please don't book a consultation", 'en'],
    ['I do not want a call', 'en'],
    ['No quiero reservar una cita', 'es'],
    ['No agendar una consulta', 'es'],
    ['I want to build a calling app', 'en'],
    ['Necesito una aplicación de llamadas', 'es'],
  ] as const) {
    const result=ask(message,locale);
    assert.notEqual(result.action,'book',message);
    assert.doesNotMatch(result.reply,bookingReply,message);
  }
  for (const [message, locale] of [
    ['I already booked, can I reschedule?', 'en'],
    ['I need to cancel my appointment', 'en'],
    ['What time is my meeting?', 'en'],
    ['My appointment was cancelled', 'en'],
    ['Where is my scheduled call?', 'en'],
    ['Ya tengo una cita y necesito cambiarla', 'es'],
  ] as const) {
    const result=ask(message,locale);
    assert.equal(result.action,'human',message);
    assert.equal(result.context,'human',message);
    assert.match(result.reply,hello,message);
    assert.doesNotMatch(result.reply,bookingReply,message);
  }
});

// A polite decline after an offer closes the topic in both languages.
test('a polite decline after a booking offer does not reopen a booking', () => {
  for (const [locale, invitation, decline] of [
    ['en', 'Can we have a call about my booking app?', 'no thanks'],
    ['es', '¿Podemos tener una llamada?', 'no gracias'],
  ] as const) {
    const offer=ask(invitation,locale);
    assert.equal(offer.action,'book',invitation);
    const result=ask(decline,locale,offer.context);
    assert.equal(result.action,'none',decline);
    assert.equal(result.context,'declined',decline);
    assert.doesNotMatch(result.reply,bookingReply,decline);
  }
});

// A past purchase keeps the buyer mailbox; a new project that mentions refunds
// or downloads is still a project.
test('past purchase support stays separate from projects that mention refunds', () => {
  for (const [message, locale] of [
    ['My download link expired, can we talk?', 'en'],
    ['No recibí el enlace de descarga', 'es'],
    ['Mi enlace de descarga ha caducado', 'es'],
  ] as const) {
    const result=ask(message,locale);
    assert.equal(result.context,'order-help',message);
    assert.equal(result.action,'human',message);
    assert.match(result.reply,support,message);
    assert.match(result.reply,policy,message);
    assert.doesNotMatch(result.reply,bookingReply,message);
  }
  for (const [message, locale, expected] of [
    ['Build me a new website for paid downloads', 'en', 'website-development'],
    ['I need software for handling refunds', 'en', 'custom-software'],
    ['Automatizar los reembolsos', 'es', 'business-automation'],
  ] as const) {
    const result=ask(message,locale);
    assert.equal(result.context,expected,message);
    assert.notEqual(result.context,'order-help',message);
    assert.doesNotMatch(result.reply,support,message);
  }
});

// Private details in a mixed message never come back out.
test('private details in a mixed message are not echoed', () => {
  const result=ask('No quiero una cita, necesito una web. Soy ana@example.invalid','es');
  assert.equal(result.context,'website-development');
  assert.doesNotMatch(result.reply,/ana@example\.invalid/);
  assert.doesNotMatch(result.context,/ana@example\.invalid/);
});
