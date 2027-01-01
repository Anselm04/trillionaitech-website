import { readFileSync } from 'node:fs';

type Question = { message:string; locale:'en'|'es'; context?:string };
type Answer = { reply:string; context:string; action:'book'|'none'|'human' };
const email = 'hello@trillionaitech.com';
const buyerEmail = 'support@trillionaitech.com';
const policy = 'https://trillionaitech.com/refunds.html';
const catalogue: [string,string,string,string][] = JSON.parse(
  readFileSync(new URL('../catalogue.json', import.meta.url), 'utf8'));
const descriptions: Record<string,string> = {
  appforge:'Crear webs, aplicaciones y software a partir de una descripción del negocio.',
  marketing:'Desarrollar marcas y campañas y automatizar el seguimiento comercial.',
  manager:'Organizar clientes, agendas y operaciones del negocio.',
  testlab:'Verificar la calidad y la compatibilidad del software.',
  trillionengine:'Crear juegos y experiencias interactivas en tiempo real.',
  audit:'Organizar evidencias para auditorías y apoyar el cumplimiento normativo.',
  observability:'Supervisar el rendimiento y las operaciones de los sistemas.',
  education:'Desarrollar habilidades prácticas de software, automatización e IA.',
  'trillionos-security':'Proteger la infraestructura y mejorar la resiliencia de los sistemas.',
};

// Labelled utterances, then reviewed answers. The model selects a topic.
// Only these responses and the published catalogue supply customer-facing facts.
const services: Record<string,[string,string,string]> = {
  'website-development': [
    'website|site|website built|make a site|new website|new site|business site|build a website|online store|landing page|web design|sitio web|pagina web|tienda online|crear una web',
    'For a new website, start with the main thing a visitor should do, such as requesting a quote. Which pages and forms do you need?',
    'Para una web nueva, empieza por lo que debe hacer el visitante, como pedir un presupuesto. ¿Qué páginas y formularios necesitas?',
  ],
  'website-redesign': [
    'redesign my website|refresh existing site|update old website|rebuild site|redisenar mi web|renovar sitio actual|actualizar pagina',
    'A redesign starts with the current site and its traffic. List what should change and which pages must keep their existing links.',
    'Para un rediseño revisamos el sitio actual y su tráfico. Indica qué quieres cambiar y qué enlaces hay que conservar.',
  ],
  'mobile-apps': [
    'build a mobile app|iphone app|android|ios|app development|mobile application|aplicacion movil|crear una app|aplicacion para android',
    'For a mobile app, pick the first task to test on a real device. Does it need iOS, Android or both? Should it work offline?',
    'Para una aplicación móvil, elige la primera tarea que probarías en un dispositivo. ¿Necesitas iOS, Android o ambos? ¿Debe funcionar sin conexión?',
  ],
  'custom-software': [
    'custom software|bespoke system|internal tools|customer portal|connect existing software|software a medida|sistema personalizado|portal de clientes',
    'For custom software, describe one process your current tools cannot handle. Which systems and user roles need to work together?',
    'Para software a medida, describe un proceso que tus herramientas actuales no resuelven. ¿Qué sistemas y usuarios deben colaborar?',
  ],
  'game-development': [
    'game|build a game|create a game|video games|playable prototype|game development|videojuego|crear un juego|prototipo jugable',
    'Start with one playable game mechanic. What should the player do, and on which devices? Multiplayer changes the scope.',
    'Empieza con una mecánica jugable. ¿Qué hará el jugador y en qué dispositivos? El modo multijugador cambia el alcance.',
  ],
  'business-automation': [
    'automation|automate repetitive tasks|manual work|retyping data|automate invoices|connect my tools|automatizar tareas|automatizacion de procesos|trabajo manual|automatizar facturas',
    'For automation, choose a repeated task. Which tool starts it, where should the result go and what needs human approval?',
    'Para automatizar, elige una tarea repetitiva. ¿En qué herramienta empieza, dónde acaba y qué requiere aprobación humana?',
  ],
  'service-marketing': [
    'marketing|grow sales|attract more customers|advertising campaign|find leads|marketing digital|conseguir clientes|campana publicitaria',
    'For marketing, describe your audience and the action you want a campaign to produce. Which channels have you tried?',
    'Para una campaña de marketing, describe tu público y el resultado que buscas. ¿Qué canales has probado?',
  ],
  'security-review': [
    'review security|cybersecurity|infrastructure review|access controls|security audit|ciberseguridad|revision de seguridad|revisar accesos',
    'A security review covers access, configuration and a prioritised plan. Describe the systems at a high level without sharing credentials.',
    'Una revisión de seguridad cubre accesos, configuración y prioridades. Describe los sistemas en términos generales sin compartir credenciales.',
  ],
};

const training: Record<string,string> = {
  ...Object.fromEntries(Object.entries(services).map(([slug,[examples]]) => [slug,examples])),
  unknown:'opening hours|directions|weather forecast|buy a book|flight booking|restaurant booking|book a hotel|buy tickets|comprar libro|reservar hotel|horario de apertura',
  greeting:'hello|hi|hey|good morning|hola|buenas|buenos dias|gracias|thanks',
  book:'book appointment|book|book a call|consultation|schedule a meeting|arrange a call|appointment|meeting|set up meeting|available time slots|appointment slots|booking|agendar consulta|reservar consulta|reservar reunion|reserva cita|reservar cita|pedir una consulta|programar una reunion|solicitar cita',
  human:'human|speak with someone|chat with someone|talk to real person|person|customer support|support|agent|help with an order|refund|download problem|email address|contact details|email|contact|persona|hablar con alguien|agente|soporte|contacto|correo electronico|reembolso|problema de descarga',
  price:'charge|pricing|prices|price|how much|cost|costs|written estimate|quote|rates|budget|precio|precios|cuanto cuesta|coste|costo|presupuesto|cotizacion',
  availability:'pay for products|products available|products available now|available|availability|buy now|purchase|release date|launch|ready yet|when can i get it|disponibilidad|disponible|productos disponibles|comprar|fecha de lanzamiento|cuando sale',
  services:'what do you do|services|what can you build|what do you offer|servicios|que ofrecen|que hacen|que pueden crear',
  products:'catalogue|products|product range|ecosystem|catalogo|productos|ecosistema',
  next:'next steps|get started|what next|how to proceed|tell me more|more details|siguiente paso|como empezar|mas informacion|cuentame mas',
};

function normalise(text:string):string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
}

const filler = new Set('a the an please my our your i id like want need can you me for to it is do are of in with us tell about we would on and de la el las los un una para mi necesito quiero quisiera puedo por favor con su me sobre y es'.split(' '));
function features(text:string) {
  const words = text.split(' ').filter(w => w && !filler.has(w));
  const terms = new Map<string,number>();
  for (const [i,word] of words.entries()) {
    terms.set(word,1);
    if (i) terms.set(words[i-1]+' '+word,0.65);
    if (word.length < 4) continue;
    for (let j=0;j<=word.length-3;j++) terms.set('~'+word.slice(j,j+3),0.26);
  }
  return terms;
}

// Fit a supervised cosine nearest-neighbour classifier once, in memory.
// Learn inverse document frequencies from both languages. Unseen terms still
// contribute to the query norm so an isolated weak overlap can be rejected.
function train(samples:Record<string,string>) {
  const rows = Object.entries(samples).flatMap(([label,examples]) =>
    examples.split('|').map(example => ({label,terms:features(normalise(example))})));
  const frequency = new Map<string,number>();
  for (const {terms} of rows) {
    for (const key of terms.keys()) frequency.set(key,(frequency.get(key) ?? 0)+1);
  }
  function unit(terms:Map<string,number>) {
    let squared=0;
    for (const [key,weight] of terms) {
      const value=weight*(1+Math.log((rows.length+1)/((frequency.get(key) ?? 0)+1)));
      squared+=value*value;
      terms.set(key,value);
    }
    for (const [key,value] of terms) terms.set(key,value/Math.sqrt(squared));
    return terms;
  }
  for (const row of rows) unit(row.terms);
  return (text:string) => {
    const query=unit(features(text));
    let best=0, second=0, result='unknown';
    for (const {label,terms} of rows) {
      let score=0;
      for (const [key,value] of terms) score+=value*(query.get(key) ?? 0);
      if (score>best) {
        if (label!==result) second=best;
        best=score;
        result=label;
      } else if (label!==result) second=Math.max(second,score);
    }
    return best>=0.37 && best-second>=0.035 ? result : 'unknown';
  };
}
const predict=train(training);

// A booking can be the feature being commissioned. Determine who is
// scheduling before allowing a word like "appointment" to open the calendar.
// A declined appointment ("no quiero una cita", "please don't schedule a
// meeting") is not a request to meet. It is removed before any index is taken,
// so a refusal plus a website or app for the visitor's own clients stays a
// build project rather than an appointment change.
const declinedAppointment=/\b(?:no quiero|no deseo|no necesito|mejor no|please dont|dont|do not|does not|not|never|without|sin|no)\b[^.,;]{0,30}\b(?:citas?|consultas?|reuniones?|reunion|llamadas?|appointments?|consultations?|meetings?|calls?|bookings?|reservas?)\b/g;
function bookingProject(raw:string):string|undefined {
  const text=raw.replace(declinedAppointment,' ');
  const booking=text.search(/\b(book(?:ings?)?|schedul(?:e|ing)|appointments?|reservations?|reserv\w*|citas?|agendar|turnos?)\b/);
  if (booking<0) return;
  const customers=text.search(/\b(clients?|customers?|patients?|users?|visitors?|clientes?|pacientes?|usuarios?|visitantes?)\b/);
  const automation=text.search(/\b(automate|automation|automatizar|automatizacion)\b/);
  const portal=text.search(/\b(portal|software|tool|system|platform|booking calendar|sistema|herramienta|plataforma|calendario de reservas)\b/);
  const app=text.search(/\b(app|application|android|iphone|ios|aplicacion)\b/);
  const site=text.search(/\b(website|site|web|landing page|(?:booking|reservation|appointment) (?:page|form)|pagina|sitio|formulario (?:de|para) reservas?)\b/);
  const start=Math.min(...[customers,automation,portal,app,site].filter(i=>i>=0));
  if (!Number.isFinite(start)) return;
  // "Book a consultation about my app" differs from "an app where customers
  // book a consultation". A clear visitor request comes before the deliverable.
  const prefix=text.slice(0,start);
  if (/\b(book|schedule|arrange|reserve|agendar|reservar|programar|concertar|solicitar|consultation|meeting|call|consulta|reunion|cita)\b/.test(prefix)) return;
  if (booking<start && !/\b(bookings?|scheduling|appointment|reservation) (?:mobile |online )?$/.test(prefix) &&
      !/\b(build|develop|make|create|design|add|integrate|crear|hacer|desarrollar|disenar|anadir|integrar)\b/.test(prefix)) return;
  if (automation>=0) return 'business-automation';
  if (portal>=0) return 'custom-software';
  if (app>=0) return 'mobile-apps';
  if (site>=0) return 'website-development';
  return 'custom-software';
}

// A call can describe the requested software itself. Match a noun phrase
// as a unit, leaving earlier invitations to meet about it intact.
const communicationNoun=/\b(?:calls?|calling|meetings?|chat|consultation) (?:(?:handling|room|management|centre|center|mobile|web|video|scheduling) )?(?:app|application|system|tool|platform|software|website|site|portal)\b|\b(?:app|aplicacion|sistema|herramienta|plataforma|software|sitio|pagina|web|portal) (?:de|para) (?:hacer )?(?:llamadas?|reuniones?|videollamadas?)\b/;
function communicationFeature(text:string):string|undefined {
  const match=communicationNoun.exec(text);
  if (!match || /\b(call|meeting|appointment|consultation|book|schedule|llamada|reunion|consulta|reservar|agendar)\b/.test(text.slice(0,match.index))) return;
  if (/\b(app|application|aplicacion)\b/.test(match[0])) return 'mobile-apps';
  if (/\b(website|site|sitio|pagina|web)\b/.test(match[0])) return 'website-development';
  return 'custom-software';
}

export function bookingFeature(message:string):string|undefined {
  return bookingProject(normalise(message.slice(0,1000)));
}

// A bare mailbox question inherits purchase support. A new subject such as
// "Who should I email about a consultation?" must choose its own recipient.
function asksForAddress(text:string):boolean {
  const question=text.replace(/ (?:please|por favor)$/,'');
  return /^(?:(?:what is|whats|can you send me) )?(?:(?:the|your) )?(?:support )?email(?: address)?$/.test(question) ||
    /^(?:who (?:do|should|can) i (?:contact|email)|how do i contact support)$/.test(question) ||
    /^(?:cual es )?(?:(?:el|su|tu) )?correo(?: electronico)?(?: de soporte)?$/.test(question) ||
    /^a quien (?:escribo|(?:debo|puedo) escribir)$/.test(question);
}

export function consult({message,locale,context}:Question):Answer {
  const es=locale==='es';
  const text=normalise(message.slice(0,1000));
  const answer=(topic:string,en:string,spanish:string,action:Answer['action']='none'):Answer =>
    ({context:topic,reply:es ? spanish : en,action});
  const fallback=()=>answer('unknown',
    'I’m not sure about that. Ask about a service or product, or email '+email+' for help.',
    'No tengo una respuesta segura. Pregunta por un servicio o producto o escribe a '+email+' para recibir ayuda.', 'human');
  if (!text) return fallback();
  const intent=predict(text);
  const prior=context && Object.hasOwn(services,context) ? context : undefined;
  const product=catalogue.find(([slug,name]) =>
    (' '+text+' ').includes(' '+normalise(name)+' ') ||
    (slug==='appforge' && /\bapp forge\b/.test(text)) ||
    (slug==='trillionengine' && /\btrillion engine\b/.test(text)) ||
    (slug==='trillionos-security' && /\btrillion os security\b/.test(text)) ||
    ((slug==='marketing' || slug==='audit') &&
      new RegExp('^(?:(?:how much is|cuanto cuesta|price of|precio de|plans for|planes de) '+slug+'|'+slug+' (?:pricing|plans|precios|planes))$').test(text)) ||
    (slug!=='marketing' && slug!=='audit' && (' '+text+' ').includes(' '+normalise(slug)+' ')));
  const negative=/\b(no|not|never|dont|didnt|wont|cannot|cant|avoid|without|cancel|cancelar|cancela|sin|nunca|tampoco)\b/.test(text);
  // Previous digital purchases have separate support. A new website that
  // handles orders or downloads is still a project enquiry.
  const order=/\b(refunds?|reembolsos?|my (digital )?(order|purchase)|(?:previous|existing|past) (order|purchase)|help with an order|mi (pedido|compra)|(?:pedido|compra) anterior|i (bought|purchased)|compre)\b/.test(text);
  const download=/\b(downloads?|descargas?|descargar)\b/.test(text) &&
    /\b(paid|broken|failed|not working|doesnt work|stopped working|problem|missing|lost|wont|cant|cannot|issue|expired|resend|send again|never (got|received)|(?:didnt|did not) (get|receive)|(?:have not|havent) received|pague|no puedo|no funciona|fallo|perdi|no se abre|no recibi|(?:no|nunca) he recibido|nunca recibi|no (me )?llego|caducad[oa]|caduco|vencio|vencid[oa]|reenviar)\b/.test(text);
  const formHelp=/\b(contact form|formulario de contacto)\b/.test(text) &&
    /\b(where|how (?:do|can) i (?:use|find)|your (?:contact form|website|site)|donde|como (?:uso|encuentro)|(?:su|tu) (?:formulario|sitio|pagina|web))\b/.test(text);
  const projectRequest=/\b(build|make|design|develop|create|crear|hacer|desarrollar|disenar)\b/.test(text) ||
    /\b(?:need|want|new|nuev[oa]|necesito|quiero) (?:an? |un[ao]? )?(?:new |nuev[oa] |custom |mobile )?(?:website|site|web|app|aplicacion|software|system|sistema|tienda online)\b/.test(text);
  if ((order || download) && projectRequest &&
      !/\b(my (order|purchase|download)|mi (pedido|compra|descarga)|i paid|pague)\b/.test(text)) {
    const service=/\b(website|site|web|tienda online)\b/.test(text) ? 'website-development'
      : /\b(app|aplicacion)\b/.test(text) ? 'mobile-apps'
      : /\b(software|system|sistema)\b/.test(text) ? 'custom-software' : null;
    if (service) return answer(service,services[service][1],services[service][2]);
  }
  if (order && /\b(automate|automatizar)\b/.test(text)) {
    return answer('business-automation',services['business-automation'][1],services['business-automation'][2]);
  }
  const buyerFollowUp=context==='order-help' && (asksForAddress(text) || formHelp);
  if (order || download || buyerFollowUp) {
    return answer('order-help',
      'For a past digital purchase or a failed download, email '+buyerEmail+'. Read the refund policy at '+policy+'. Leave out passwords and payment details. This chat sends no email. For new projects, use '+email+'.',
      'Para una compra digital anterior o una descarga fallida, escribe a '+buyerEmail+'. Consulta la política de reembolso en '+policy+'. Omite las contraseñas y los datos de pago. Este chat no envía correos. Para nuevos proyectos, escribe a '+email+'.',
      'human');
  }
  if (/^(?:no(?: thanks| thank you| gracias)?|not (?:right now|now|today)|maybe later|ahora no|por ahora no|mejor luego)(?: for now| por ahora)?$/.test(text)) {
    return answer('declined','No problem. We can leave it there.', 'De acuerdo. Lo dejamos aquí.');
  }
  const appointment=/\b(appointments?|consultations?|bookings?|reservations?|calls?|meetings?|citas?|consultas?|reservas?|reuniones|reunion|llamadas?)\b/.test(text);
  const followUp=context==='book' && !product && !Object.hasOwn(services,intent) &&
    !/\b(products?|productos?)\b/.test(text);
  const existing=/\b(reschedule|change|move|postpone|remove|cancel(?:led|ed|lation)?|confirm|confirmed|confirmation|already booked|status|cambiar|modificar|reprogramar|posponer|anular|cancel(?:ar|a|aron|ada|ado|acion)|confirmar|confirmad[ao]|confirmo|confirmacion|ya tengo)\b/.test(text);
  const statusQuestion=/\b(?:what time (?:is|was)|when (?:is|was)|a que hora (?:es|era)|cuando (?:es|era))\b/.test(text);
  const pastRequest=/\b(?:did (?:i|we) (?:book|schedule|reserve)|(?:i|we) (?:already )?(?:booked|scheduled|reserved|made a booking|made a reservation)|ya (?:reserve|agende))\b/.test(text);
  const held=/^(?:(?:i|we) (?:already )?(?:have|had)|ive (?:got|booked)|weve (?:got|booked)|(?:ya )?(?:tengo|tenemos|reserve|agende))\b/.test(text);
  const project=bookingProject(text);
  const personal=/\b(?:(?:my|our|existing) (?:scheduled |booked )?(?:meeting|call|booking|reservation|appointment|consultation)|mi (?:cita|consulta|reserva|reunion|llamada))\b(?! (?:app|site|website|portal|system|software|tool)\b)/.test(text.replace(communicationNoun,' '));
  const requesting=/\b(book|schedule|arrange|agendar|reservar|programar|concertar|solicitar)\b/.test(text);
  // This chat cannot inspect or modify an existing booking. A second
  // booking prompt would be misleading for a status or cancellation request.
  // A refusal of an appointment ("no quiero una cita") is not a booking to
  // check, so the negative clause reads the text with those refusals removed.
  const declinedText=text.replace(declinedAppointment,' ');
  const declinedAppointmentMention=/\b(appointments?|consultations?|bookings?|reservations?|calls?|meetings?|citas?|consultas?|reservas?|reuniones|reunion|llamadas?)\b/.test(declinedText) ||
    /\b(book|schedule|arrange|agendar|reservar|programar|concertar|solicitar)\b/.test(declinedText);
  const needsCheck=pastRequest || ((appointment || followUp) && (existing || statusQuestion || held)) ||
    (personal && !requesting) || (negative && declinedAppointmentMention);
  if ((personal && existing) || (!project && needsCheck)) {
    return answer('human','This chat cannot confirm, change or cancel appointments. Email '+email+' to check with the team.',
      'Este chat no puede confirmar, cambiar ni cancelar citas. Escribe a '+email+' para consultar al equipo.', 'human');
  }
  // Remove named features only for software enquiries. An independent
  // request to speak to a person still takes priority over the feature.
  const communication=communicationFeature(text);
  const channel=project ?? communication ?? (/\b(app|aplicacion|android|ios|iphone)\b/.test(text) ? 'mobile-apps'
    : /\b(portal|software|system|sistema)\b/.test(text) ? 'custom-software'
    : /\b(website|site|web|pagina|sitio)\b/.test(text) ? 'website-development' : undefined);
  const contactText=channel ? text.replace(
    /\b(?:contact forms?|formularios? de contacto|email (?:reminders?|notifications?|confirmations?)|(?:reminders?|notifications?|confirmations?) (?:by|via) email|(?:recordatorios?|notificacion(?:es)?|confirmacion(?:es)?) por correo(?: electronico)?)\b/g,' ') : text;
  const feature=contactText!==text ? channel : undefined;
  if (formHelp || (!feature && !communication && intent==='human') ||
      /\b(support|soporte|refund|reembolso|human|persona|agent|agente|email|correo)\b/.test(contactText) ||
      /\b(?:speak (?:to|with)|talk (?:to|with)|contact (?:you|me|the team)|hablar con|someone|alguien)\b/.test(contactText)) {
    return answer('human','Email '+email+' to speak with the team. For support, describe the issue without passwords or payment details. This chat sends no email.',
      'Escribe a '+email+' para hablar con el equipo. Para soporte, describe el problema sin contraseñas ni datos de pago. Este chat no envía correos.', 'human');
  }
  const availability=/\b(available|availability|slots?|disponibles?|disponibilidad|horarios?|huecos?|libres?)\b/.test(text);
  const timeQuestion=!product && /\b(when are you free|are you available tomorrow|what times are available|horarios disponibles)\b/.test(text);
  const callInvitation=/\b(?:(?:can|could) (?:we|i) have (?:a |an )?(?:quick |short )?(?:call|meeting|consultation)|(?:podemos|puedo|podria|podriamos) (?:tener|hacer) (?:una )?(?:llamada|reunion|consulta|cita))\b/.test(text);
  const scheduling=callInvitation || /\bbook me in\b/.test(text) ||
    (appointment && (requesting || /\b(get|reservo|dar|can i have|would like a|id like a)\b/.test(text)));
  const unrelated=/\b(hotel|flight|table|restaurant|tickets?|buy|libro|vuelo|mesas?|restaurante|comprar)\b/.test(text);
  const pricing=intent==='price' || /\b(price|pricing|costs?|how much|quote|precio|cuanto cuesta|presupuesto)\b/.test(text);
  const discussPrice=scheduling && /\b(about pricing|to discuss|for a quote|para hablar|para pedir un presupuesto)\b/.test(text);
  if (!negative && !unrelated && !project && !communication && (!pricing || discussPrice) &&
      (intent==='book' || scheduling || timeQuestion || (availability && (appointment || followUp)))) {
    return answer('book','To request a consultation, email '+email+' with your goal, time zone and preferred times. If shown, the slot picker is for testing only. No time is reserved until the team confirms it directly.',
      'Para solicitar una consulta, escribe a '+email+' con tu objetivo, zona horaria y horarios preferidos. Si aparece el selector de horarios, es solo para pruebas. La cita requiere confirmación directa del equipo.', 'book');
  }
  // A new named service takes precedence over the previous catalogue topic.
  const topic=pricing ? predict(text.replace(/^no (?:thanks|thank you|gracias) /,'')
    .replace(/\b(price|pricing|costs?|how much|quote|precio|cuanto cuesta|presupuesto)\b/g,'')) : intent;
  const declinedProject=declinedText!==text ? channel : undefined;
  const service=project ?? communication ?? feature ?? declinedProject ?? (Object.hasOwn(services,topic) ? topic : undefined);
  const useProductContext=!service && !appointment;
  const planGuide='Plans and pricing — select a product’s price tag to compare monthly USD plans. AppForge and Marketing show reference prices. The other seven show indicative estimates.';
  const planes='Planes y precios — selecciona el precio de un producto para comparar los planes mensuales en USD. AppForge y Marketing muestran precios de referencia. Los otros siete muestran estimaciones orientativas.';
  if (pricing && !product && useProductContext && context==='products') {
    return answer('products','None of the nine products is for sale. '+planGuide+' Email '+email+' to register interest.',
      'Ninguno de los nueve productos está a la venta. '+planes+' Escribe a '+email+' para mostrar tu interés.');
  }
  const item=product ?? (useProductContext && (pricing || intent==='availability' || intent==='next')
    ? catalogue.find(([slug])=>slug===context) : undefined);
  if (item) {
    const [slug,name,summary,stage]=item;
    const planned=stage==='planned';
    const reference=slug==='appforge' || slug==='marketing';
    return answer(slug,name+' is '+(planned?'planned':'in development')+'. '+summary+
      ' It is not for sale. No launch date is published. Plans and pricing — select the price tag to see monthly USD '+(reference?'reference prices':'indicative estimates')+', included features and limits. For details, email '+email+'.',
      name+(planned?' está en fase de planificación. ':' está en desarrollo. ')+descriptions[slug]+
      ' No está a la venta. No hay fecha de lanzamiento publicada. Planes y precios — selecciona el precio para ver '+(reference?'los precios de referencia':'las estimaciones orientativas')+' en USD al mes, las funciones y los límites. Escribe a '+email+'.');
  }
  if (project && !pricing) {
    return answer(project,
      'For customer bookings, which services and staff need a calendar? How should customers change or cancel appointments?',
      'Para gestionar las reservas de tus clientes, ¿qué servicios y empleados necesitan una agenda? ¿Cómo podrán cambiar o cancelar sus citas?');
  }
  const subject=service ?? prior;
  if (pricing || (intent==='next' && subject)) {
    const details=subject ? services[subject][es?2:1]+' ' : '';
    return answer(subject ?? 'price',details+(subject?'':planGuide+' None of the nine products is for sale. For custom projects, please send a brief. ')+'Costs depend on scope. Email '+email+' with a short brief to request a written estimate.',
      details+(subject?'':planes+' Ninguno de los nueve productos está a la venta. Para proyectos a medida, cuéntanos tu idea. ')+'El coste depende del alcance. Envía una breve descripción a '+email+' para pedir un presupuesto por escrito.');
  }
  if (service) return answer(service,services[service][1],services[service][2]);
  if (intent==='availability' || intent==='products' || (context==='products' && intent==='next')) {
    return answer(intent,'None of the nine products is for sale. Seven are in development and two are planned. '+planGuide,
      'Ninguno de los nueve productos está a la venta. Siete están en desarrollo y dos están previstos. '+planes);
  }
  if (intent==='greeting' || intent==='services' || intent==='next') {
    return answer(intent,'I can help with websites, mobile apps, custom software, games, automation, marketing and security reviews. What would you like to achieve?',
      'Puedo orientarte sobre webs, aplicaciones móviles, software a medida, juegos, automatización, marketing y revisiones de seguridad. ¿Qué quieres conseguir?');
  }
  return fallback();
}
