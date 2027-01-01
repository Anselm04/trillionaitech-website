// Spanish (es) page content for the flagship website.
//
// Products, services, industries, design concepts and FAQs. Split from
// `es_strings.dart` so chrome and content can be reviewed separately.
//
// Product names are NOT translated. "AppForge", "TrillionAI Manager" and the
// rest are brand names, and the same rule applies to "TrillionOS-Security".
// Descriptions are translated; identifiers are not.

/// A product as it reads in Spanish.
class EsProductCopy {
  const EsProductCopy({
    required this.tagline,
    required this.summary,
    required this.capabilities,
    required this.useCase,
    required this.benefit,
  });

  final String tagline;
  final String summary;
  final List<String> capabilities;
  final String useCase;
  final String benefit;
}

/// Product copy keyed by catalogue slug.
const Map<String, EsProductCopy> esProducts = <String, EsProductCopy>{
  'appforge': EsProductCopy(
    tagline: 'De una idea aproximada a un plan que funciona',
    summary:
        'Planificar, construir y refinar sitios web, aplicaciones y software a medida a partir de un brief de negocio.',
    capabilities: <String>[
      'Sitios web y aplicaciones web',
      'Aplicaciones móviles para iOS y Android',
      'Software a medida y plataformas SaaS',
    ],
    useCase:
        'Un instalador escribe presupuestos de vallas por la noche y los copia en una hoja de cálculo para no perderlos. AppForge convierte ese hábito en una herramienta: presupuestos, estados y una lista de trabajos en el teléfono.',
    benefit:
        'Una sola versión de la verdad en lugar de tres bandejas de entrada y una hoja de cálculo.',
  ),
  'marketing': EsProductCopy(
    tagline: 'Llegue a más clientes y haga crecer su negocio',
    summary:
        'Organizar campañas, dar seguimiento a los clientes potenciales y automatizar el marketing sin perder el hilo de quién recibió qué.',
    capabilities: <String>[
      'Campañas y contenido',
      'Captación y seguimiento de clientes potenciales',
      'Automatización de marketing',
    ],
    useCase:
        'Un café recibe reservas por mensaje, correo y teléfono. Marketing reúne esos contactos en un solo lugar y muestra qué campaña trajo a cada persona.',
    benefit: 'Deja de adivinar qué funcionó y empiece a repetirlo.',
  ),
  'manager': EsProductCopy(
    tagline: 'Reúna todo su negocio en un solo lugar',
    summary:
        'Administración, relaciones con clientes, coordinación del equipo, planificación y flujos de trabajo operativos.',
    capabilities: <String>[
      'Clientes, trabajos y planificación',
      'Coordinación del equipo y flujos de trabajo',
      'Finanzas, compras, inventario y logística (previsto)',
    ],
    useCase:
        'Un taller de carpintería pregunta por teléfono dónde está cada pedido. Manager muestra cada trabajo en una columna — en cola, en curso, listo — y el equipo deja de caminar hasta la nave para comprobarlo.',
    benefit: 'Menos idas y venidas, más trabajo terminado.',
  ),
  'testlab': EsProductCopy(
    tagline: 'Construya con más confianza',
    summary:
        'Pruebas de software, aseguramiento de la calidad, comprobación de compatibilidad y verificación antes de publicar.',
    capabilities: <String>[
      'Pruebas funcionales y de regresión',
      'Compatibilidad entre dispositivos y navegadores',
      'Evidencia estructurada para la revisión',
    ],
    useCase:
        'Antes de lanzar una nueva versión de una aplicación de reservas, TestLab recorre el flujo de reserva en un teléfono, una tableta y un portátil, y guarda qué se comprobó y qué falló.',
    benefit: 'Encuentre los problemas antes que sus clientes.',
  ),
  'trillionengine': EsProductCopy(
    tagline: 'Cree mundos de juego extraordinarios',
    summary:
        'Herramientas para desarrollar juegos y experiencias interactivas, desde el prototipo hasta la compilación publicable.',
    capabilities: <String>[
      'Prototipado de jugabilidad',
      'Entornos y contenido interactivo',
      'Compilaciones para distintas plataformas (previsto)',
    ],
    useCase:
        'Un estudio independiente quiere probar una idea de juego en una semana. TrillionEngine ofrece un lugar para construir el bucle principal antes de comprometer meses de trabajo.',
    benefit: 'Pruebe la idea antes de invertir en ella.',
  ),
  'audit': EsProductCopy(
    tagline: 'Entienda, verifique y fortalezca sus operaciones',
    summary:
        'Evidencia de auditoría, trazabilidad y apoyo al cumplimiento, con un registro claro de quién hizo qué y cuándo.',
    capabilities: <String>[
      'Recopilación de evidencia',
      'Registros y rastreabilidad',
      'Apoyo al cumplimiento y al análisis de riesgos',
    ],
    useCase:
        'Un operador de atención médica necesita demostrar quién accedió a un registro y cuándo. Audit conserva esa secuencia de forma que pueda revisarse más adelante.',
    benefit: 'Respuestas listas cuando llega la pregunta.',
  ),
  'observability': EsProductCopy(
    tagline: 'Vea lo que importa en sus sistemas',
    summary:
        'Monitorización, telemetría, análisis de rendimiento e inteligencia operativa en un solo lugar.',
    capabilities: <String>[
      'Monitorización y alertas',
      'Telemetría y trazas',
      'Rendimiento e inteligencia operativa',
    ],
    useCase:
        'Un sitio de comercio electrónico se ralentiza los viernes por la noche. Observability muestra qué cambió y cuándo, en lugar de obligar a alguien a revisar registros a mano.',
    benefit: 'Descubra los problemas mientras ocurren, no después.',
  ),
  'education': EsProductCopy(
    tagline: 'Adquiera conocimiento. Libere su potencial',
    summary:
        'Aprendizaje práctico de software e IA para personas y equipos que quieren construir con confianza.',
    capabilities: <String>[
      'Cursos prácticos de software',
      'Fundamentos de IA y uso responsable',
      'Desarrollo profesional para equipos',
    ],
    useCase:
        'Un miembro del equipo administrativo quiere dejar de pedir ayuda para cada cambio pequeño en la hoja de cálculo. Education le enseña las partes que realmente necesita.',
    benefit: 'Las habilidades se quedan en su negocio.',
  ),
  'trillionos-security': EsProductCopy(
    tagline: 'Proteja lo que ha construido',
    summary:
        'Ciberseguridad y protección de infraestructura para aplicaciones, sistemas y los datos que contienen.',
    capabilities: <String>[
      'Revisión de seguridad de aplicaciones',
      'Endurecimiento de infraestructura',
      'Orientación sobre acceso y autenticación',
    ],
    useCase:
        'Una empresa pequeña descubre que las credenciales de su panel de administración se compartieron por correo. TrillionOS-Security ayuda a cerrar el acceso y a establecer una forma más segura de trabajar.',
    benefit: 'Menos sorpresas, y las que lleguen, gestionadas.',
  ),
};

/// A service as it reads in Spanish.
class EsServiceCopy {
  const EsServiceCopy({
    required this.title,
    required this.summary,
    required this.includes,
    required this.moves,
  });

  final String title;
  final String summary;
  final List<String> includes;
  final List<String> moves;
}

/// Service copy keyed by service slug.
const Map<String, EsServiceCopy> esServices = <String, EsServiceCopy>{
  'website-development': EsServiceCopy(
    title: 'Desarrollo de sitios web',
    summary:
        'Un sitio web rápido y accesible que dice lo que hace su negocio y facilita la consulta.',
    includes: <String>[
      'Estructura de contenido y redacción',
      'Diseño y desarrollo responsivos',
      'Metadatos de búsqueda y datos estructurados',
    ],
    moves: <String>[
      'Número de plantillas de página distintas',
      'Si necesita comercio electrónico o reservas',
      'Contenido listo frente a contenido que debemos redactar',
    ],
  ),
  'website-redesign': EsServiceCopy(
    title: 'Rediseño de sitios web',
    summary:
        'Mantener lo que funciona y sustituir lo que no, sin perder el historial de búsqueda.',
    includes: <String>[
      'Revisión de lo que ya tiene',
      'Redirecciones y conservación de URL',
      'Diseño y desarrollo de reemplazo',
    ],
    moves: <String>[
      'Cuántas páginas deben conservar su dirección',
      'Si el contenido se migra o se reescribe',
      'Sistemas que deben seguir conectados',
    ],
  ),
  'mobile-apps': EsServiceCopy(
    title: 'Aplicaciones móviles',
    summary:
        'Una aplicación iOS y Android para el trabajo que su equipo hace fuera de la oficina.',
    includes: <String>[
      'Diseño de flujos y pantallas',
      'Desarrollo para iOS y Android',
      'Preparación para las tiendas de aplicaciones',
    ],
    moves: <String>[
      'Si necesita funcionar sin conexión',
      'Cuentas, roles y permisos',
      'Integraciones con lo que ya usa',
    ],
  ),
  'custom-software': EsServiceCopy(
    title: 'Software a medida',
    summary:
        'Herramientas construidas alrededor de cómo trabaja realmente su negocio, no al revés.',
    includes: <String>[
      'Mapeo del flujo de trabajo actual',
      'Construcción de las partes que faltan',
      'Formación y documentación',
    ],
    moves: <String>[
      'Cuántos roles distintos lo usan',
      'Datos que deben importarse del pasado',
      'Cuánta automatización desea',
    ],
  ),
  'game-development': EsServiceCopy(
    title: 'Desarrollo de juegos',
    summary:
        'Juegos y experiencias interactivas, desde un prototipo jugable hasta una compilación publicable.',
    includes: <String>[
      'Prototipo de jugabilidad',
      'Arte, sonido y contenido',
      'Compilación y preparación para publicar',
    ],
    moves: <String>[
      'Alcance del arte y el audio originales',
      'Plataformas objetivo',
      'Si necesita un modo multijugador',
    ],
  ),
  'business-automation': EsServiceCopy(
    title: 'Automatización del negocio',
    summary:
        'Conectar las herramientas que ya usa para que la información deje de copiarse a mano.',
    includes: <String>[
      'Auditoría de tareas repetitivas',
      'Integración entre sistemas',
      'Reglas y alertas',
    ],
    moves: <String>[
      'Número de sistemas que deben hablar entre sí',
      'Calidad de los datos existentes',
      'Cuánta supervisión humana se necesita',
    ],
  ),
  'marketing': EsServiceCopy(
    title: 'Marketing',
    summary:
        'Campañas, contenido y seguimiento que pueden medirse, sin ruido.',
    includes: <String>[
      'Posicionamiento y mensajes',
      'Campañas y contenido',
      'Seguimiento de clientes potenciales',
    ],
    moves: <String>[
      'Número de canales',
      'Si el contenido se produce con usted o por nosotros',
      'Duración de la campaña',
    ],
  ),
  'security-review': EsServiceCopy(
    title: 'Revisión de seguridad',
    summary:
        'Una revisión honesta de dónde es vulnerable su sistema y qué hacer al respecto.',
    includes: <String>[
      'Revisión de aplicaciones e infraestructura',
      'Hallazgos priorizados',
      'Orientación sobre remediación',
    ],
    moves: <String>[
      'Tamaño del sistema revisado',
      'Si se incluye prueba de penetración',
      'Profundidad del informe necesario',
    ],
  ),
};

/// Industry name and one-line description.
class EsIndustryCopy {
  const EsIndustryCopy(this.name, this.line);

  final String name;
  final String line;
}

/// Industries, in the order the site lists them.
const List<EsIndustryCopy> esIndustries = <EsIndustryCopy>[
  EsIndustryCopy('Construcción y oficios',
      'Presupuestos, planificación y listas de trabajos que el equipo puede leer en el teléfono.'),
  EsIndustryCopy('Fabricación',
      'Pedidos, materiales y etapas de producción en un solo lugar.'),
  EsIndustryCopy('Distribución',
      'Seguimiento de envíos y niveles de existencias sin hojas de cálculo paralelas.'),
  EsIndustryCopy('Comercio minorista',
      'Existencias, ventas y clientes habituales conectados.'),
  EsIndustryCopy('Comercio electrónico',
      'Un escaparate, un proceso de pago y un registro de pedidos que coinciden.'),
  EsIndustryCopy('Restaurantes y cafés',
      'Reservas, pedidos y comunicación con los clientes en un solo flujo.'),
  EsIndustryCopy('Hostelería',
      'Reservas, disponibilidad y consultas de huéspedes gestionadas juntas.'),
  EsIndustryCopy('Turismo',
      'Reservas, itinerarios y seguimiento después de la visita.'),
  EsIndustryCopy('Agricultura y horticultura',
      'Registros de campo, programación y trazabilidad desde la cosecha hasta la venta.'),
  EsIndustryCopy('Salud y bienestar',
      'Citas, registros y permisos de acceso tratados con cuidado.'),
  EsIndustryCopy('Educación',
      'Inscripciones, materiales del curso y seguimiento del progreso.'),
  EsIndustryCopy('Automoción',
      'Trabajos del taller, piezas y actualizaciones para el cliente.'),
  EsIndustryCopy('Transporte y logística',
      'Rutas, entregas y pruebas de entrega en un solo registro.'),
  EsIndustryCopy('Inmobiliaria',
      'Consultas, visitas y documentos mantenidos juntos.'),
  EsIndustryCopy('Servicios profesionales',
      'Encargos, tiempo y facturación sin reconstruir la semana los viernes.'),
  EsIndustryCopy('Industrias creativas',
      'Proyectos, revisiones y derechos claros desde el principio.'),
  EsIndustryCopy('Juegos y entretenimiento',
      'Prototipos, compilaciones y comentarios de los jugadores en un solo hilo.'),
  EsIndustryCopy('Tecnología',
      'Lanzamientos, incidencias y monitorización conectados.'),
  EsIndustryCopy('Operaciones empresariales',
      'Permisos, auditoría y generación de informes a escala.'),
];

/// A design concept shown in the portfolio.
class EsConceptCopy {
  const EsConceptCopy(this.title, this.caption);

  final String title;
  final String caption;
}

/// The six portfolio concepts, in display order.
const List<EsConceptCopy> esConcepts = <EsConceptCopy>[
  EsConceptCopy('Sitio corporativo de lujo',
      'Diseño editorial, movimiento contenido y un camino claro hacia la consulta.'),
  EsConceptCopy('Sitio para oficios',
      'Presupuestos, trabajos y reseñas en una sola página que carga rápido en el teléfono.'),
  EsConceptCopy('Sitio de restaurante',
      'Menú, reservas y horarios de apertura que siempre están al día.'),
  EsConceptCopy('Escaparate de comercio electrónico',
      'Productos, existencias y pago configurados para comprar en dos toques.'),
  EsConceptCopy('Aplicación móvil',
      'Una aplicación para el trabajo que su equipo hace fuera de la oficina.'),
  EsConceptCopy('Mundo de juego',
      'Un entorno interactivo construido para explorar, no solo para mirar.'),
];

/// A frequently asked question.
class EsFaqCopy {
  const EsFaqCopy(this.question, this.answer);

  final String question;
  final String answer;
}

/// The five homepage FAQs.
const List<EsFaqCopy> esFaqs = <EsFaqCopy>[
  EsFaqCopy(
    '¿Puedo usar los productos ahora?',
    'Todavía no. Siete productos están en desarrollo y dos están planificados. Nada está a la venta y no se ha fijado ninguna fecha de lanzamiento. Puede registrar su interés y le escribiremos cuando haya algo que probar.',
  ),
  EsFaqCopy(
    '¿Cómo empiezo una conversación?',
    'Use el formulario de consulta o escriba a hello@trillionaitech.com. Respondemos por correo, normalmente en dos días hábiles. No hay cita que reservar ni llamada que concertar.',
  ),
  EsFaqCopy(
    'Ya tengo software. ¿Pueden trabajar con él?',
    'A menudo sí. Revisamos lo que tiene, qué funciona y qué le frena, y le decimos con franqueza si conviene mejorarlo o reemplazarlo. No sustituimos sistemas que ya le sirven bien.',
  ),
  EsFaqCopy(
    '¿Cuánto cuesta?',
    'No publicamos precios porque el trabajo varía demasiado. Cada página de servicio explica qué cambia el coste, y le damos una estimación por escrito antes de que se comprometa a nada.',
  ),
  EsFaqCopy(
    '¿Cómo registro mi interés en un producto?',
    'Abra la página del producto y elija «Registrar interés». Nos dice qué producto le interesa y qué quiere hacer con él. No es una reserva ni un pedido, y no le inscribe en ningún boletín.',
  ),
];
