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
    (slug!=='marketing' && slug!=='audit' && (' '+text+' ').includes(' '+normalise(slug)+' ')));
  const negative=/\b(no|not|never|dont|didnt|wont|cannot|cant|avoid|without|cancel|cancelar|cancela|sin|nunca|tampoco)\b/.test(text);
  // Previous digital purchases have separate support. A new website that
  // handles orders or downloads is still a project enquiry.
  const order=/\b(refunds?|reembolsos?|my (digital )?(order|purchase)|(?:previous|existing|past) (order|purchase)|help with an order|mi (pedido|compra)|(?:pedido|compra) anterior|i (bought|purchased)|compre)\b/.test(text);
  const download=/\b(downloads?|descargas?|descargar)\b/.test(text) &&
    /\b(paid|broken|failed|not working|doesnt work|stopped working|problem|missing|lost|wont|cant|cannot|issue|expired|resend|send again|never (got|received)|didnt (get|receive)|pague|no puedo|no funciona|fallo|perdi|no se abre|no recibi|nunca recibi|no (me )?llego|caducad[oa]|caduco|vencio|vencid[oa]|reenviar)\b/.test(text);
  const projectRequest=/\b(build|make|design|develop|new|create|need|crear|hacer|desarrollar|disenar|nuev[oa]|necesito)\b/.test(text);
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
  const buyerFollowUp=context==='order-help' &&
    /^(what is your email|whats the email|who do i contact|how do i contact support|email|correo|a quien escribo|cual es el correo)$/.test(text);
  if (order || download || buyerFollowUp) {
    return answer('order-help',
      'For a past digital purchase or a failed download, email '+buyerEmail+'. Read the refund policy at '+policy+'. Leave out passwords and payment details. This chat sends no email. For new projects, use '+email+'.',
      'Para una compra digital anterior o una descarga fallida, escribe a '+buyerEmail+'. Consulta la política de reembolso en '+policy+'. Omite las contraseñas y los datos de pago. Este chat no envía correos. Para nuevos proyectos, escribe a '+email+'.',
      'human');
  }
  const appointment=/\b(appointments?|consultations?|bookings?|calls?|meetings?|citas?|consultas?|reservas?|reuniones|reunion|llamadas?)\b/.test(text);
  const followUp=context==='book' && !product && !Object.hasOwn(services,intent) &&
    !/\b(products?|productos?)\b/.test(text);
  const existing=/\b(reschedule|change|move|postpone|remove|cancel|confirm|confirmed|confirmation|already booked|status|cambiar|modificar|reprogramar|posponer|anular|cancelar|confirmar|confirmad[ao]|confirmo|confirmacion|ya tengo)\b/.test(text);
  // This chat cannot inspect or modify an existing booking. A second
  // booking prompt would be misleading for a status or cancellation request.
  if (((appointment || followUp) && existing) ||
      (negative && (appointment || /\b(book|schedule|reservar|agendar)\b/.test(text)))) {
    return answer('human','This chat cannot confirm, change or cancel appointments. Email '+email+' to check with the team.',
      'Este chat no puede confirmar, cambiar ni cancelar citas. Escribe a '+email+' para consultar al equipo.', 'human');
  }
  if (intent==='human' || /\b(support|soporte|refund|reembolso|human|persona|agent|agente|email|correo)\b/.test(text)) {
    return answer('human','Email '+email+' to speak with the team. For support, describe the issue without passwords or payment details. This chat sends no email.',
      'Escribe a '+email+' para hablar con el equipo. Para soporte, describe el problema sin contraseñas ni datos de pago. Este chat no envía correos.', 'human');
  }
  const availability=/\b(available|availability|slots?|disponibles?|disponibilidad|horarios?|huecos?|libres?)\b/.test(text);
  const timeQuestion=!product && /\b(when are you free|are you available tomorrow|what times are available|horarios disponibles)\b/.test(text);
  const scheduling=appointment && /\b(book|schedule|arrange|get|agendar|reservar|reservo|programar|concertar|solicitar|dar)\b/.test(text);
  const unrelated=/\b(hotel|flight|table|restaurant|tickets?|buy|libro|vuelo|mesas?|restaurante|comprar|booking (app|system|website|software)|sistema de reservas)\b/.test(text);
  if (!negative && !unrelated &&
      (intent==='book' || scheduling || timeQuestion || (availability && (appointment || followUp)))) {
    return answer('book','To request a consultation, email '+email+' with your goal, time zone and preferred times. If shown, the slot picker is for testing only. No time is reserved until the team confirms it directly.',
      'Para solicitar una consulta, escribe a '+email+' con tu objetivo, zona horaria y horarios preferidos. Si aparece el selector de horarios, es solo para pruebas. La cita requiere confirmación directa del equipo.', 'book');
  }
  const pricing=intent==='price' || /\b(price|pricing|costs?|how much|quote|precio|cuanto cuesta|presupuesto)\b/.test(text);
  // A new named service takes precedence over the previous catalogue topic.
  const topic=pricing ? predict(text.replace(/\b(price|pricing|costs?|how much|quote|precio|cuanto cuesta|presupuesto)\b/g,'')) : intent;
  const service=Object.hasOwn(services,topic) ? topic : undefined;
  const useProductContext=!service && !appointment;
  if (pricing && !product && useProductContext && context==='products') {
    return answer('products','None of the nine products is for sale. No product prices are published. Email '+email+' to register interest.',
      'Ninguno de los nueve productos está a la venta. No se han publicado precios. Escribe a '+email+' para mostrar tu interés.');
  }
  const item=product ?? (useProductContext && (pricing || intent==='availability' || intent==='next')
    ? catalogue.find(([slug])=>slug===context) : undefined);
  if (item) {
    const [slug,name,summary,stage]=item;
    const planned=stage==='planned';
    return answer(slug,name+' is '+(planned?'planned':'in development')+'. '+summary+
      ' It is not for sale. No launch date or price is published. To register interest, email '+email+'.',
      name+(planned?' está en fase de planificación. ':' está en desarrollo. ')+descriptions[slug]+
      ' No está a la venta. No hay fecha de lanzamiento ni precio publicados. Para mostrar tu interés, escribe a '+email+'.');
  }
  const subject=service ?? prior;
  if (pricing || (intent==='next' && subject)) {
    const details=subject ? services[subject][es?2:1]+' ' : '';
    return answer(subject ?? 'price',details+'Costs depend on scope. Email '+email+' with a short brief to request a written estimate.',
      details+'El coste depende del alcance. Envía una breve descripción a '+email+' para pedir un presupuesto por escrito.');
  }
  if (service) return answer(service,services[service][1],services[service][2]);
  if (intent==='availability' || intent==='products' || (context==='products' && intent==='next')) {
    return answer(intent,'None of the nine products is for sale. Seven are in development and two are planned. Ask about one by name for its purpose and stage.',
      'Ninguno de los nueve productos está a la venta. Siete están en desarrollo y dos están previstos. Pregunta por uno por su nombre para conocer su función y estado.');
  }
  if (intent==='greeting' || intent==='services' || intent==='next') {
    return answer(intent,'I can help with websites, mobile apps, custom software, games, automation, marketing and security reviews. What would you like to achieve?',
      'Puedo orientarte sobre webs, aplicaciones móviles, software a medida, juegos, automatización, marketing y revisiones de seguridad. ¿Qué quieres conseguir?');
  }
  return fallback();
}
