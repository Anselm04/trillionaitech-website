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

test('short contact follow-ups keep the support mailbox only in a purchase conversation', () => {
  const prior=ask('My download link expired').context;
  assert.equal(prior,'order-help');
  for (const [message,locale] of [
    ['What is the email address?', 'en'], ['Who should I email?', 'en'],
    ['Email address please', 'en'], ['What’s your support email?', 'en'],
    ['¿Cuál es su correo electrónico?', 'es'], ['¿A quién debo escribir?', 'es'],
    ['Correo de soporte, por favor', 'es'],
  ] as const) {
    const follow=ask(message,locale,prior);
    assert.equal(follow.context,'order-help',message);
    assert.equal(follow.action,'human');
    assert.ok(follow.reply.includes('support@trillionaitech.com'));
    assert.notEqual(ask(message,locale).context,'order-help');
  }
  for (const message of ['Who should I email about a booking app?',
    'What is the email address for a consultation?', 'Correo para una nueva web']) {
    const contactResult=ask(message,'en',prior);
    assert.equal(contactResult.context,'human',message);
    assert.match(contactResult.reply,contact);
    assert.doesNotMatch(contactResult.reply,/support@/);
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

test('declining an invitation closes the booking topic without restarting the introduction', () => {
  for (const [locale,invitation,decline] of [
    ['en','Can we arrange a call?', 'No, thanks.'],
    ['en','Book a consultation', 'Not now'],
    ['en','Book a consultation', 'No, thank you for now'],
    ['es','Quisiera reservar una cita', 'No gracias'],
    ['es','Agendar consulta', 'Ahora no'],
    ['es','Quiero programar una cita', 'No, gracias por ahora'],
  ] as const) {
    const open=ask(invitation,locale);
    assert.equal(open.action,'book',invitation);
    const result=ask(decline,locale,open.context);
    assert.equal(result.action,'none',decline);
    assert.equal(result.context,'declined');
    assert.match(result.reply,locale==='es' ? /De acuerdo/ : /No problem/);
    assert.doesNotMatch(result.reply,/websites|webs|@|cancel|reserv|book|hora|slot/i);
    assert.equal(ask(invitation,locale,result.context).action,'book');
  }
  assert.equal(ask('No thanks, how much is a mobile app?', 'en','book').context,'mobile-apps');
});

test('a visitor asking about a prior appointment needs a status check, not a second appointment', () => {
  for (const [message,locale,context] of [
    ['What time is my meeting?', 'en'],
    ['I have a booking', 'en'],
    ['I have an appointment', 'en'],
    ['My appointment was cancelled', 'en'],
    ['My booking on your website was canceled', 'en'],
    ['We already booked a call', 'en'],
    ['The app says my appointment is canceled', 'en'],
    ['What time did I book?', 'en'],
    ['I already made a booking', 'en'],
    ['Can you check my reservation?', 'en'],
    ['What time is it?', 'en', 'book'],
    ['I booked a consultation about a mobile app', 'en'],
    ['¿A qué hora es mi reunión?', 'es'],
    ['Tengo una reserva', 'es'],
    ['Mi cita fue cancelada', 'es'],
    ['Ya reservé una consulta', 'es'],
    ['¿A qué hora es?', 'es', 'book'],
    ['Cancelaron mi cita en la web', 'es'],
  ] as const) {
    const result=ask(message,locale,context);
    assert.equal(result.action,'human',message);
    assert.equal(result.context,'human',message);
    assert.match(result.reply,locale==='es' ? /no puede confirmar/ : /cannot confirm/);
    assert.match(result.reply,contact);
  }
});

test('booking tools are service enquiries even after an invitation or a product discussion', () => {
  for (const [message,locale,service] of [
    ['Can you help my clients book appointments online?', 'en', 'custom-software'],
    ['I need a website where clients can schedule appointments', 'en', 'website-development'],
    ['I have a website where customers can book appointments', 'en', 'website-development'],
    ['A website for bookings', 'en', 'website-development'],
    ['I need a booking page', 'en', 'website-development'],
    ['Un formulario de reserva', 'es', 'website-development'],
    ['I want a booking app with email reminders', 'en', 'mobile-apps'],
    ['Quiero una app de reservas con recordatorios por correo electrónico', 'es', 'mobile-apps'],
    ['Build a booking app for a salon', 'en', 'mobile-apps'],
    ['An app for booking appointments', 'en', 'mobile-apps'],
    ['Can you build an appointment booking app?', 'en', 'mobile-apps'],
    ['I want a customer portal for booking', 'en', 'custom-software'],
    ['Automate my appointment reminders', 'en', 'business-automation'],
    ['Quiero una web para reservar citas', 'es', 'website-development'],
    ['Una aplicación de reservas', 'es', 'mobile-apps'],
    ['Quiero una aplicación móvil para agendar citas', 'es', 'mobile-apps'],
    ['Un portal donde mis clientes puedan reservar citas', 'es', 'custom-software'],
    ['Necesito un sistema de reservas', 'es', 'custom-software'],
    ['Quiero que mis clientes puedan agendar citas', 'es', 'custom-software'],
    ['Automatizar las reservas de mis clientes', 'es', 'business-automation'],
  ] as const) {
    for (const prior of [undefined,'book','products']) {
      const result=ask(message,locale,prior);
      assert.equal(result.action,'none',message);
      assert.equal(result.context,service,message);
      assert.match(result.reply,locale==='es' ? /citas|reservas/ : /appointments|bookings/);
      assert.doesNotMatch(result.reply,/slot picker|selector de horarios|@/);
      const followUp=ask(locale==='es'?'¿Cuánto cuesta?':'How much?',locale,result.context);
      assert.equal(followUp.context,service);
      assert.match(followUp.reply,locale==='es'?/presupuesto por escrito/:/written estimate/);
    }
  }
  assert.match(ask('How much to build a booking website?').reply,/written estimate/);
  assert.match(ask('How much does it cost to book an appointment?').reply,/written estimate/);
  assert.match(ask('¿Cuánto cuesta una app de reservas?', 'es').reply,/presupuesto por escrito/);
  assert.equal(ask('Can AppForge build a booking app?').context,'appforge');
});

test('direct visitor requests to meet about a project still open the consultation options', () => {
  for (const [message,locale] of [
    ['Can I have an appointment?', 'en'],
    ['Please book my appointment', 'en'],
    ['Can I book a consultation about my booking website?', 'en'],
    ['Schedule a meeting to discuss a booking app', 'en'],
    ['I would like a meeting with you to discuss my booking app', 'en'],
    ['Can I book a call for a quote?', 'en'],
    ['Please arrange a call about our customer portal', 'en'],
    ['Book a call to discuss appointment automation', 'en'],
    ['Quiero agendar mi consulta', 'es'],
    ['Reservar una cita para hablar de mi sistema de reservas', 'es'],
    ['Quiero reservar una consulta para mi página web', 'es'],
  ] as const) {
    const result=ask(message,locale,'custom-software');
    assert.equal(result.action,'book',message);
    assert.match(result.reply,locale==='es'? /solo para pruebas/ : /for testing only/);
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
    assert.match(ask('Is it available now?', 'en',slug).reply,/No launch date has been announced/);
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

test('a form or automated email is a feature unless the visitor asks to contact someone',()=>{
  for(const [message,locale,topic] of [
    ['I need a contact form on my website','en','website-development'],
    ['I need a website to send email reminders','en','website-development'],
    ['I want an app with email notifications','en','mobile-apps'],
    ['Necesito un formulario de contacto en mi web','es','website-development'],
    ['Quiero una app con recordatorios por correo','es','mobile-apps'],
    ['I need a website with a contact form','en','website-development'],
    ['How much is an app with email reminders?','en','mobile-apps'],
  ] as const){
    const answer=ask(message,locale);
    assert.equal(answer.context,topic,message);
    assert.equal(answer.action,'none');
  }
  assert.match(ask('How much is an app with email reminders?').reply,/written estimate/);
  for(const message of ['I want to email a human about a contact form for my website',
    'Contact me about a contact form for my site','Email me a copy of the quote for my booking app',
    'Email the contact form to me','Quiero hablar con alguien sobre el formulario de contacto de mi web']){
    assert.equal(ask(message).action,'human',message);
  }
  assert.equal(ask('Please book a consultation to discuss a contact form for my website').action,'book');
});

test('buyers seeking a refund or a lost download keep priority over a website or app mention',()=>{
  for(const message of ['I need a refund, is there a contact form on your website?',
    'I need a refund from your app','I did not receive my download',
    'Necesito un reembolso de su aplicación','No he recibido mi descarga']){
    const result=ask(message);
    assert.equal(result.context,'order-help',message);
    assert.match(result.reply,/support@trillionaitech.com/);
  }
});

test('finding our form differs from commissioning a form or meeting to discuss one',()=>{
  for(const message of ['Where is the contact form on your website?',
    '¿Dónde está el formulario de contacto en su sitio web?','How do I use your contact form?']){
    assert.equal(ask(message).action,'human',message);
    assert.equal(ask(message,'es','order-help').context,'order-help',message);
  }
  for (const message of ['Can I book a consultation to talk about a contact form for my website?',
    'Quiero reservar una consulta para hablar del formulario de contacto de mi sitio web']){
    assert.equal(ask(message).action,'book',message);
  }
  assert.equal(ask('I need a customer portal with email reminders').context,'custom-software');
  assert.equal(ask('Necesito un portal con notificación por correo','es').context,'custom-software');
});

test('direct calls, existing calls, refusals and calling software follow separate paths',()=>{
  for(const [text,locale] of [
    ['Can we have a call?','en'],['Can we arrange a call?','en'],
    ['Could we have a quick call?','en'],['¿Podemos tener una llamada?','es'],
    ['¿Podría tener una reunión?','es'],['¿Podemos hacer una llamada?','es'],
  ] as const) assert.equal(ask(text,locale).action,'book',text);
  for(const [text,locale] of [
    ['I do not want a call','en'],['Where is my scheduled call?','en'],
    ['No quiero una llamada','es'],['¿Cuándo es mi llamada programada?','es'],
  ] as const) assert.equal(ask(text,locale).action,'human',text);
  for(const [text,locale] of [
    ['Necesito una aplicación de llamadas','es'],['I want to build a calling app','en'],
  ] as const) assert.equal(ask(text,locale).context,'mobile-apps',text);
});

test('the object of a call invitation cannot be a software deliverable',()=>{
  for(const [message,context] of [
    ['Can we have a call app built?','mobile-apps'],
    ['Can we have a meeting room application?','mobile-apps'],
    ['I need a call app for my team','mobile-apps'],
    ['Can you build a call handling app?','mobile-apps'],
    ['Can we have a call management system?','custom-software'],
    ['Necesito una plataforma de llamadas','custom-software'],
    ['I want a video call website','website-development'],
  ]){
    const result=ask(message,'en','book');
    assert.equal(result.action,'none',message);
    assert.equal(result.context,context,message);
  }
  for(const message of ['Can we have a call with you?', 'Can we have a call about my calling app?',
    'Book a meeting to discuss our call handling app','Can we schedule a meeting about a meeting room application?']){
    assert.equal(ask(message).action,'book',message);
  }
});

test('a person or a meeting can be requested about software whose name also contains call',()=>{
  for(const context of [undefined,'book','order-help','mobile-apps']){
    for(const message of ['I need to speak to someone about a call app',
      'Could I speak to a person about a booking app?', 'I want to contact you about a calling app',
      'Quiero hablar con alguien sobre una plataforma de llamadas']){
      assert.equal(ask(message,'en',context).action,'human',message);
    }
    for(const message of ['Can we have a call about my call handling app?',
      'Can we have a call about my meeting room application?']){
      assert.equal(ask(message,'en',context).action,'book',message);
    }
  }
});

test('each product has an honest USD plan comparison without a payment promise', () => {
  const catalogue:string[][] = JSON.parse(readFileSync(new URL('../catalogue.json',import.meta.url),'utf8'));
  for (const [slug,name] of catalogue) {
    for (const [locale, message] of [['en','How much is '+name+'?'], ['es','¿Cuánto cuesta '+name+'?']] as const) {
      const reply = ask(message,locale);
      assert.equal(reply.context,slug,message);
      assert.match(reply.reply,/USD/);
      assert.match(reply.reply,locale==='en' ? /not for sale/i : /No está a la venta/i);
      assert.equal(reply.action,'none');
      assert.doesNotMatch(reply.reply,/no product prices|no se han publicado precios|buy\.stripe|checkout\.stripe/i);
    }
  }
  assert.equal(ask('How much does a security audit cost?').context,'security-review');
});
