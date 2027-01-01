import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { consult } from './consultant.ts';

const ask=(message:string, locale:'en'|'es'='en', context?:string) =>
  consult({message,locale,context});
const contact=/hello@trillionaitech\.com/;

test('existing customers get the digital shop policy without booking or disclosing data', () => {
  for (const [message,locale] of [
    ['How do I get a refund?', 'en'],
    ['I need help with a previous purchase', 'en'],
    ['I paid but my download link has stopped working', 'en'],
    ['My download link expired', 'en'],
    ['I never received the download', 'en'],
    ['Please resend the download', 'en'],
    ['I need help with my download that failed on the website','en'],
    ['My order is missing, contact buyer@example.invalid', 'en'],
    ['No puedo descargar mi pedido', 'es'],
    ['El enlace de descarga no funciona', 'es'],
    ['No recibí el enlace de descarga', 'es'],
    ['Mi enlace de descarga ha caducado', 'es'],
    ['Quiero un reembolso de mi compra', 'es'],
  ] as const) {
    const result=ask(message,locale,'book');
    assert.equal(result.action,'human',message);
    assert.equal(result.context,'order-help',message);
    assert.ok(result.reply.includes('support@trillionaitech.com'));
    assert.ok(result.reply.includes('https://trillionaitech.com/refunds.html'));
    assert.match(result.reply,locale==='es'? /no envía correos/ : /sends no email/);
    assert.doesNotMatch(result.reply,/buyer@example|stripe|slot picker|selector de horarios/);
  }
  for (const [question,locale] of [['Who do I contact?','en'],['¿A quién escribo?','es']] as const) {
    assert.equal(ask(question,locale,'order-help').context,'order-help');
    assert.notEqual(ask(question,locale).context,'order-help');
  }
});

test('buyer support does not take over new projects, general questions or appointments', () => {
  for (const [message,target] of [
    ['Build me a new website for paid downloads','website-development'],
    ['I need software for handling refunds','custom-software'],
    ['Can you automate order refunds?', 'business-automation'],
    ['Desarrollar una aplicación que gestione reembolsos','mobile-apps'],
    ['Automatizar los reembolsos','business-automation'],
  ]) {
    const result=ask(message,'en','order-help');
    assert.equal(result.action,'none',message);
    assert.equal(result.context,target,message);
  }
  for (const message of ['Book a consultation','I need a website to accept orders',
    'Add downloads to my website','What is AppForge?', 'Necesito soporte para AppForge',
    'Crear una tienda online con descargas', 'I want a quote', 'Can I speak with someone?']) {
    const result=ask(message,'en','order-help');
    assert.notEqual(result.context,'order-help',message);
    assert.doesNotMatch(result.reply,/support@|refunds\.html/);
  }
});

test('held-out booking requests give a next step without claiming an appointment', () => {
  for (const [message,locale] of [
    ["I'd like to book a consultation",'en'], ['book me in','en'],
    ['Schedule an appointment for me','en'], ['Quisiera reservar una cita','es'],
    ['Quiero programar una cita','es'], ['Necesito reservar una consulta','es'],
    ['Reserva una cita para mañana','es'], ['¿Puedo reservar una reunión?','es'],
    ['Can I set up a meeting?','en'], ['Do you have any time slots available?','en'],
  ] as const) {
    const {action,reply}=ask(message,locale);
    assert.equal(action,'book',message);
    assert.match(reply,contact);
    assert.match(reply,locale==='es' ? /solo para pruebas/ : /for testing only/);
    assert.match(reply,locale==='es' ? /requiere confirmación directa/ : /No time is reserved/);
    assert.doesNotMatch(reply,/you.re booked|appointment (is )?confirmed|sent an email|cita confirmada|hemos enviado/i);
  }
});

test('negation, cancellation and unrelated bookings do not trigger a new request', () => {
  for (const message of ["Don't book me in", 'I do not want a consultation', 'Cancel my appointment',
    'No quiero reservar una cita', 'No agendar una consulta', 'book a hotel', 'Where can I buy a book?']) {
    assert.notEqual(ask(message).action,'book',message);
  }
});

test('status and changes to existing appointments go to a person, never to the slot picker', () => {
  for (const [message,locale,context] of [
    ['How do I reschedule my consultation?', 'en'],
    ['Is my appointment confirmed?', 'en'],
    ['Can I move my booking?', 'en'],
    ["I didn't ask to book a consultation", 'en'],
    ['Is it confirmed?', 'en', 'book'],
    ['Quiero modificar mi reserva', 'es'],
    ['¿Está confirmada mi cita?', 'es'],
    ['Quiero reprogramar una reunión', 'es'],
    ['¿Se confirmó?', 'es', 'book'],
  ] as const) {
    const answer=ask(message,locale,context);
    assert.equal(answer.action,'human',message);
    assert.match(answer.reply,contact);
    assert.doesNotMatch(answer.reply,/slot picker|selector de horarios/);
  }
});

test('appointment availability and scheduling follow-ups stay separate from product launches', () => {
  for (const [message,locale,context] of [
    ['Do you have any appointments available?', 'en'],
    ['What times are available?', 'en', 'book'],
    ['When are you free?', 'en', 'book'],
    ['Can I get a consultation on a mobile app?', 'en'],
    ['¿Tienen disponibilidad para una consulta?', 'es'],
    ['¿Hay citas disponibles mañana?', 'es', 'appforge'],
    ['¿Qué horarios hay disponibles?', 'es', 'book'],
    ['¿Puedo reservar una consulta para mi página web?', 'es'],
    ['¿Cómo reservo una cita?', 'es'],
    ['¿Tienen horarios disponibles esta semana?', 'es'],
  ] as const) {
    const answer=ask(message,locale,context);
    assert.equal(answer.action,'book',message);
    assert.match(answer.reply,locale==='es' ? /solo para pruebas/ : /for testing only/);
  }
  assert.equal(ask('Is AppForge available now?', 'en','book').context,'appforge');
  assert.equal(ask('¿Cuándo estará disponible TrillionEngine?', 'es','book').context,'trillionengine');
  assert.equal(ask('Can I change my website?', 'en','book').context,'website-development');
  assert.notEqual(ask('Can you build an appointment booking app?').action,'book');
  assert.notEqual(ask('¿Hay mesas disponibles en el restaurante?').action,'book');
});

test('a new service quote overrides product context without breaking product price follow-ups', () => {
  for (const context of ['appforge','products']) {
    const mobile=ask('How much for a mobile app?', 'en',context);
    assert.equal(mobile.context,'mobile-apps');
    assert.match(mobile.reply,/written estimate/);
    const website=ask('¿Qué precio tiene una página web?', 'es',context);
    assert.equal(website.context,'website-development');
    assert.match(website.reply,/presupuesto por escrito/);
    assert.equal(ask('How much does it cost?', 'en',context).context,context);
    assert.equal(ask('¿Cuánto cuesta AppForge?', 'es',context).context,'appforge');
    assert.equal(ask('How much is a consultation?', 'en',context).context,'price');
    assert.equal(ask('¿Cuánto cuesta una consulta?', 'es',context).context,'price');
  }
});

test('service paraphrases distinguish all eight services, including product overlaps', () => {
  for (const [message,topic] of [
    ['I need a website for my business','website-development'],
    ['Could you make a site for my bakery?','website-development'],
    ['We are looking to get a website built','website-development'],
    ['Me interesa una página web para mi empresa','website-development'],
    ['Can you refresh my existing site?','website-redesign'],
    ['Necesito una aplicación móvil','mobile-apps'],
    ['I need a bespoke internal system','custom-software'],
    ['Can you build a game?','game-development'],
    ['Could you automate my invoices?','business-automation'],
    ['I need more customers','service-marketing'],
    ['We need a security audit','security-review'],
  ]) {
    const answer=ask(message);
    assert.equal(answer.context,topic,message);
    assert.equal(answer.action,'none');
  }
});

test('price and next-step follow-ups preserve a known service and allow switching topics', () => {
  const initial=ask('A new website for a restaurant');
  const cost=ask('How much does it cost?','en',initial.context);
  assert.equal(cost.context,'website-development');
  assert.match(cost.reply,/website/);
  assert.match(cost.reply,/written estimate/);
  assert.match(cost.reply,contact);
  const next=ask('How do I get started?','en',cost.context);
  assert.match(next.reply,/website/);
  const changed=ask('Necesito una aplicación móvil','es',cost.context);
  assert.equal(changed.context,'mobile-apps');
  const spanish=ask('¿Cuánto cuesta?','es',changed.context);
  assert.match(spanish.reply,/aplicación móvil/);
  assert.match(spanish.reply,/presupuesto por escrito/);
  assert.doesNotMatch(spanish.reply,/[$€£]/);
});

test('all nine named products preserve real stages, including Spanish follow-ups', () => {
  const rows:string[][]=JSON.parse(readFileSync(new URL('../catalogue.json',import.meta.url),'utf8'));
  assert.equal(rows.length,9);
  for (const [slug,name,summary,stage] of rows) {
    const answer=ask('Tell me about '+name);
    assert.equal(answer.context,slug);
    assert.equal(answer.action,'none');
    assert.ok(answer.reply.includes(summary));
    assert.match(answer.reply,stage==='planned' ? /is planned/ : /is in development/);
    assert.match(answer.reply,/not for sale/);
    const follow=ask('¿Cuánto cuesta?','es',slug);
    assert.ok(follow.reply.includes(name));
    assert.match(follow.reply,stage==='planned' ? /planificación/ : /en desarrollo/);
    assert.match(follow.reply,/No está a la venta/);
    assert.doesNotMatch(follow.reply,/undefined/);
    assert.match(ask('Is it available now?', 'en',slug).reply,/No launch date or price/);
  }
  assert.match(ask('Are these products available today?').reply,/None of the nine products/);
});

test('direct human, support and public email requests route to the team', () => {
  for (const message of ['Can I speak to a person?', 'I want to talk to someone',
    'I need help with an order','What is your email?', '¿Cómo puedo hablar con una persona?',
    'Necesito soporte para AppForge']) {
    const answer=ask(message);
    assert.equal(answer.action,'human',message);
    assert.match(answer.reply,contact);
    assert.match(answer.reply,/sends no email/);
  }
});

test('unknowns use a safe fallback and private text never becomes reply or context', () => {
  for (const message of ['', 'Who won the rugby match?', 'What are your opening hours?', '雪']) {
    const answer=ask(message,'es','appforge');
    assert.equal(answer.context,'unknown',message);
    assert.equal(answer.action,'human');
    assert.match(answer.reply,contact);
  }
  for (const context of ['__proto__','constructor','sensitive@example.invalid']) {
    for (const message of ['Support for sensitive@example.invalid 54128100','How much is it?', 'What next?']) {
      assert.doesNotMatch(JSON.stringify(ask(message,'en',context)),/sensitive|54128100|__proto__|constructor/);
    }
  }
});
