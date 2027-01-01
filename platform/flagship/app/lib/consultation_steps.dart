// Planning steps for the consultation journey.
//
// When a visitor picks a service and says where they are — an idea, an
// existing business, or something about to launch — the site shows three short
// steps to plan for. This file is the single source for those steps: pure
// Dart, no Flutter, no network, no prices, no bookings and no promises.
//
// Every step is written to be acted on by the business owner, in plain
// language, and to differ by service and by stage. English and Spanish are
// both authored here rather than translated at runtime.

/// The three stages a visitor can be in. Order is the order shown on screen.
const List<String> consultationStages = <String>['idea', 'existing', 'launch'];

/// The services this module plans for. Kept in step with `services` in
/// `content.dart`; the test suite asserts they match.
const List<String> consultationServiceSlugs = <String>[
  'website-development',
  'website-redesign',
  'mobile-apps',
  'custom-software',
  'game-development',
  'business-automation',
  'marketing',
  'security-review',
];

const Map<String, Map<String, List<String>>> _plansEn =
    <String, Map<String, List<String>>>{
  'website-development': <String, List<String>>{
    'idea': <String>[
      'Write one page on who you help, what you solve and what you want visitors to do.',
      'List the pages you need — home, services, contact — and the words you already use for each service.',
      'Collect your logo, photos and contact details in one folder so nothing is lost later.',
    ],
    'existing': <String>[
      'List the pages you have now and mark which ones bring enquiries.',
      'Note what visitors cannot do today, such as ask for a quote or check your hours.',
      'Decide which existing pages you want to keep unchanged.',
    ],
    'launch': <String>[
      'Check every page on a phone as well as a computer.',
      'Read the contact details and service names aloud to catch mistakes.',
      'Write down who answers new enquiries and how quickly.',
    ],
  },
  'website-redesign': <String, List<String>>{
    'idea': <String>[
      'List three sites you like and say in one line what each does well.',
      'Write down what a visitor should find within ten seconds of arriving.',
      'Note what your current site does that you want to keep.',
    ],
    'existing': <String>[
      'List the pages that get the most visits and the ones nobody opens.',
      'Note where visitors leave, such as a long form or a slow page.',
      'Decide which content can be rewritten and which can be dropped.',
    ],
    'launch': <String>[
      'Compare the new pages against the old ones, page by page.',
      'Check that old links still land somewhere useful.',
      'Ask three customers to find your contact details without help.',
    ],
  },
  'mobile-apps': <String, List<String>>{
    'idea': <String>[
      'Describe the one task the app must do well, in a single sentence.',
      'List the screens a customer needs to finish that task.',
      'Note what the app should work without, such as a signal or an account.',
    ],
    'existing': <String>[
      'Write down the steps customers take today and where they get stuck.',
      'List what the app must do offline and what it can wait to sync.',
      'Decide which existing accounts or systems the app has to work with.',
    ],
    'launch': <String>[
      'Walk through the main task on a small phone and a large one.',
      'Check what happens with no signal, a slow connection and a full screen of data.',
      'Plan how you will tell customers about the app and how they will get it.',
    ],
  },
  'custom-software': <String, List<String>>{
    'idea': <String>[
      'Describe the job that takes the most time each week and who does it.',
      'List the spreadsheets, notebooks and messages that job touches.',
      'Write down what a good result looks like at the end of the week.',
    ],
    'existing': <String>[
      'Map the steps of the current process from first enquiry to final invoice.',
      'Note where details are typed twice or copied between systems.',
      'Decide which steps must stay exactly as they are.',
    ],
    'launch': <String>[
      'Run the new process beside the old one for a short period.',
      'Write a one-page guide for the people who will use it every day.',
      'Decide who fixes problems and how they hear about them.',
    ],
  },
  'game-development': <String, List<String>>{
    'idea': <String>[
      'Describe the game in three lines: who plays, what they do and why it is fun.',
      'Sketch the first level on paper, including the first minute of play.',
      'List the art, sound and controls you already have.',
    ],
    'existing': <String>[
      'Play what you have and note the first moment it stops being fun.',
      'List the features that are finished and the ones still being built.',
      'Decide what the next playable version must include.',
    ],
    'launch': <String>[
      'Set a date to show the game to a small group of players.',
      'Check the controls, text and sound on the devices your players use.',
      'Write down how players will report a bug and what you will fix first.',
    ],
  },
  'business-automation': <String, List<String>>{
    'idea': <String>[
      'Write down the three tasks you repeat most often in a week.',
      'Note where each task starts and where the result ends up.',
      'Pick the one task that would save the most time if it ran itself.',
    ],
    'existing': <String>[
      'List every step of the task you want to automate, in order.',
      'Note which steps need a person to decide and which are just copying.',
      'Check what the tools you already use can connect to.',
    ],
    'launch': <String>[
      'Run the automated task beside the manual one for a week.',
      'Decide who checks the results and what happens when a step fails.',
      'Write down how to switch back to the manual process if needed.',
    ],
  },
  'marketing': <String, List<String>>{
    'idea': <String>[
      'Write down who your best customer is and the problem they bring you.',
      'List the three questions customers ask before they say yes.',
      'Choose the one place your customers already look for help.',
    ],
    'existing': <String>[
      'List where your customers come from now and which of those you can measure.',
      'Note what happens after someone enquires and who replies.',
      'Decide which message you want to test first.',
    ],
    'launch': <String>[
      'Check that every enquiry gets a reply and that you can see where it came from.',
      'Read your advert, page and email aloud to check they say the same thing.',
      'Decide how you will follow up with people who asked but did not go ahead.',
    ],
  },
  'security-review': <String, List<String>>{
    'idea': <String>[
      'List the accounts, devices and systems your business cannot run without.',
      'Write down who can log in to each one and who should not.',
      'Note what would happen if your email or main system was offline for a day.',
    ],
    'existing': <String>[
      'List who has access to each system and remove anyone who no longer needs it.',
      'Note where passwords are shared or written down.',
      'Check that important records are backed up and that you have tried a restore.',
    ],
    'launch': <String>[
      'Agree who watches for unusual logins or errors and how they are told.',
      'Write a short plan for what to do if an account is taken over.',
      'Check that new staff get the right access and leavers lose it.',
    ],
  },
};

const Map<String, Map<String, List<String>>> _plansEs =
    <String, Map<String, List<String>>>{
  'website-development': <String, List<String>>{
    'idea': <String>[
      'Escriba una página sobre a quién ayuda, qué problema resuelve y qué quiere que haga quien la visita.',
      'Haga una lista de las páginas que necesita (inicio, servicios, contacto) y de las palabras que ya usa para cada servicio.',
      'Reúna su logotipo, sus fotos y sus datos de contacto en una sola carpeta.',
    ],
    'existing': <String>[
      'Anote las páginas que tiene ahora y marque cuáles le traen consultas.',
      'Anote lo que hoy no puede hacer quien visita el sitio, como pedir una hora o un presupuesto.',
      'Decida qué páginas actuales quiere dejar tal como están.',
    ],
    'launch': <String>[
      'Revise cada página en un teléfono y también en un computador.',
      'Lea en voz alta los datos de contacto y los nombres de los servicios para detectar errores.',
      'Escriba quién responde a las consultas nuevas y en cuánto tiempo.',
    ],
  },
  'website-redesign': <String, List<String>>{
    'idea': <String>[
      'Elija tres sitios que le gusten y anote en una línea qué hace bien cada uno.',
      'Escriba qué debería encontrar una persona en los primeros diez segundos.',
      'Anote qué hace bien su sitio actual y quiere conservar.',
    ],
    'existing': <String>[
      'Anote qué páginas reciben más visitas y cuáles nadie abre.',
      'Anote dónde abandona la gente, por ejemplo en un formulario largo o una página lenta.',
      'Decida qué contenido se puede reescribir y cuál se puede eliminar.',
    ],
    'launch': <String>[
      'Compare las páginas nuevas con las antiguas, una por una.',
      'Compruebe que los enlaces antiguos siguen llevando a algún lugar útil.',
      'Pida a tres clientes que encuentren sus datos de contacto sin ayuda.',
    ],
  },
  'mobile-apps': <String, List<String>>{
    'idea': <String>[
      'Describa en una frase la única tarea que la app debe hacer bien.',
      'Haga una lista de las pantallas que necesita un cliente para completar esa tarea.',
      'Anote sin qué debe funcionar la app, por ejemplo sin señal o sin cuenta.',
    ],
    'existing': <String>[
      'Escriba los pasos que siguen hoy sus clientes y dónde se quedan atascados.',
      'Anote qué debe funcionar sin conexión y qué puede esperar para sincronizarse.',
      'Decida con qué cuentas o sistemas actuales tiene que funcionar la app.',
    ],
    'launch': <String>[
      'Recorra la tarea principal en un teléfono pequeño y en uno grande.',
      'Compruebe qué pasa sin señal, con una conexión lenta y con la pantalla llena de datos.',
      'Planifique cómo avisará a sus clientes de la app y cómo la conseguirán.',
    ],
  },
  'custom-software': <String, List<String>>{
    'idea': <String>[
      'Describa el trabajo que más tiempo le quita cada semana y quién lo hace.',
      'Haga una lista de las planillas, cuadernos y mensajes que ese trabajo toca.',
      'Escriba cómo se ve un buen resultado al final de la semana.',
    ],
    'existing': <String>[
      'Dibuje los pasos del proceso actual, desde la primera consulta hasta la última factura.',
      'Anote dónde se escriben dos veces los mismos datos o se copian entre sistemas.',
      'Decida qué pasos deben quedar exactamente como están.',
    ],
    'launch': <String>[
      'Ejecute el proceso nuevo junto al antiguo durante un tiempo.',
      'Escriba una guía de una página para quienes lo usarán cada día.',
      'Decida quién resuelve los problemas y cómo se entera de ellos.',
    ],
  },
  'game-development': <String, List<String>>{
    'idea': <String>[
      'Describa el juego en tres líneas: quién juega, qué hace y por qué es divertido.',
      'Dibuje el primer nivel en papel, incluido el primer minuto de juego.',
      'Haga una lista del arte, el sonido y los controles que ya tiene.',
    ],
    'existing': <String>[
      'Juegue lo que tiene y anote el primer momento en que deja de ser divertido.',
      'Anote qué funciones están terminadas y cuáles siguen en construcción.',
      'Decida qué debe incluir la próxima versión jugable.',
    ],
    'launch': <String>[
      'Fije una fecha para mostrar el juego a un grupo pequeño de jugadores.',
      'Revise los controles, los textos y el sonido en los dispositivos que usan sus jugadores.',
      'Escriba cómo informarán los jugadores de un error y qué corregirá primero.',
    ],
  },
  'business-automation': <String, List<String>>{
    'idea': <String>[
      'Escriba las tres tareas que más repite en una semana.',
      'Anote dónde empieza cada tarea y dónde termina el resultado.',
      'Elija la tarea que más tiempo ahorraría si se hiciera sola.',
    ],
    'existing': <String>[
      'Anote en orden cada paso de la tarea que quiere automatizar.',
      'Anote qué pasos necesitan que una persona decida y cuáles son solo copiar.',
      'Compruebe a qué se pueden conectar las herramientas que ya usa.',
    ],
    'launch': <String>[
      'Ejecute la tarea automática junto a la manual durante una semana.',
      'Decida quién revisa los resultados y qué pasa cuando un paso falla.',
      'Escriba cómo volver al proceso manual si hace falta.',
    ],
  },
  'marketing': <String, List<String>>{
    'idea': <String>[
      'Escriba quién es su mejor cliente y qué problema le trae.',
      'Anote las tres preguntas que hacen sus clientes antes de decir que sí.',
      'Elija el único lugar donde sus clientes ya buscan ayuda.',
    ],
    'existing': <String>[
      'Anote de dónde llegan hoy sus clientes y cuáles de esas fuentes puede medir.',
      'Anote qué pasa después de una consulta y quién responde.',
      'Decida qué mensaje quiere probar primero.',
    ],
    'launch': <String>[
      'Compruebe que toda consulta recibe respuesta y que puede ver de dónde llegó.',
      'Lea en voz alta su aviso, su página y su correo para ver si dicen lo mismo.',
      'Decida cómo hará seguimiento con quienes preguntaron y no siguieron adelante.',
    ],
  },
  'security-review': <String, List<String>>{
    'idea': <String>[
      'Anote las cuentas, los dispositivos y los sistemas sin los que su negocio no puede funcionar.',
      'Escriba quién puede entrar en cada uno y quién no debería.',
      'Anote qué pasaría si su correo o su sistema principal no funcionaran durante un día.',
    ],
    'existing': <String>[
      'Anote quién tiene acceso a cada sistema y quite a quien ya no lo necesita.',
      'Anote dónde se comparten o se escriben las contraseñas.',
      'Compruebe que sus registros importantes tienen copia de seguridad y que ha probado restaurarlos.',
    ],
    'launch': <String>[
      'Acuerde quién vigila los accesos o errores fuera de lo normal y cómo se le avisa.',
      'Escriba un plan breve para saber qué hacer si alguien toma una cuenta.',
      'Compruebe que el personal nuevo recibe el acceso correcto y que quien se va lo pierde.',
    ],
  },
};

/// Three planning steps for [slug] at [stage], in English or Spanish.
///
/// [slug] must be one of [consultationServiceSlugs] and [stage] one of
/// [consultationStages]; anything else throws [ArgumentError] rather than
/// guessing. The returned list is unmodifiable and holds exactly three steps.
List<String> consultationSteps(String slug, String stage, bool spanish) {
  if (!consultationServiceSlugs.contains(slug)) {
    throw ArgumentError.value(slug, 'slug', 'Unknown service');
  }
  if (!consultationStages.contains(stage)) {
    throw ArgumentError.value(stage, 'stage', 'Unknown stage');
  }
  final Map<String, Map<String, List<String>>> plans = spanish ? _plansEs : _plansEn;
  final List<String> steps = plans[slug]![stage]!;
  return List<String>.unmodifiable(steps);
}
