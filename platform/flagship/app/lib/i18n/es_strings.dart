// Spanish (es) interface strings for the flagship website.
//
// Split from `es_content.dart` the same way the English source splits chrome
// from page content: this file is navigation, buttons, form labels, status
// wording and accessibility labels; that one is products, services, industries,
// concepts and FAQs.
//
// Nothing here is produced by an external translation service at runtime.

/// Navigation labels.
const Map<String, String> esNavLabels = <String, String>{
  'ecosystem': 'Ecosistema',
  'products': 'Productos',
  'services': 'Servicios',
  'solutions': 'Soluciones',
  'industries': 'Sectores',
  'portfolio': 'Portafolio',
  'about': 'Nosotros',
  'faq': 'Preguntas',
  'contact': 'Contacto',
};

/// Page titles, keyed by route name.
const Map<String, String> esPageTitles = <String, String>{
  'home': 'TrillionAI Tech — Cualquier negocio. Toda ambición. Un ecosistema inteligente.',
  'ecosystem': 'Ecosistema',
  'products': 'Productos',
  'services': 'Servicios',
  'solutions': 'Soluciones',
  'industries': 'Sectores',
  'portfolio': 'Portafolio',
  'about': 'Nosotros',
  'faq': 'Preguntas frecuentes',
  'contact': 'Contacto',
  'privacy': 'Privacidad',
  'terms': 'Términos',
  'notFound': 'Página no encontrada',
};

/// One-line page introductions.
const Map<String, String> esPageIntros = <String, String>{
  'ecosystem':
      'Nueve productos, cada uno con un trabajo claro. Siete están en desarrollo y dos están planificados.',
  'products':
      'Lo que cada producto pretende hacer, con su estado real y una forma de registrar su interés.',
  'services':
      'Explore los servicios y los factores que influyen en el alcance de un proyecto.',
  'solutions':
      'Cómo encajan las piezas para un negocio concreto, desde la primera consulta hasta el seguimiento.',
  'industries':
      'Ejemplos de sectores a los que el ecosistema pretende servir. Son ejemplos, no límites.',
  'portfolio':
      'Conceptos de diseño originales, no trabajo de clientes. Muestran el estándar que aplicamos.',
  'about':
      'Un estudio pequeño en Palmerston North, Nueva Zelanda, construyendo software práctico.',
  'faq': 'Respuestas directas, incluidas las incómodas.',
  'contact': 'Prepare su proyecto y consulte cómo escribirnos directamente.',
  'privacy': 'Cómo se tratan las consultas de prueba y las preferencias del navegador.',
  'terms': 'Las condiciones en las que se ofrece este sitio.',
};

/// Section headings.
const Map<String, String> esHeadings = <String, String>{
  'ecosystem': 'Un ecosistema, nueve productos',
  'products': 'Qué está construyendo TrillionAI Tech',
  'services': 'Lo que puede encargar',
  'solutions': 'Cómo funciona, de principio a fin',
  'industries': 'Sectores que pretendemos servir',
  'portfolio': 'Conceptos de diseño',
  'about': 'Un estudio pequeño, software práctico',
  'faq': 'Preguntas frecuentes',
  'contact': 'Hablemos de su negocio',
  'notFound': 'Enlace no válido',
  'notFoundTitle': 'Página no encontrada',
  'lifecycle': 'Ciclo de vida del ecosistema',
  'availability': 'Disponibilidad',
  'capabilities': 'Funciones previstas',
  'useCase': 'Ejemplo de uso',
  'pricing': 'Cómo se calcula el precio',
  'includes': 'Qué incluye un proyecto típico',
  'moves': 'Qué cambia el coste',
  'register': 'Registrar interés',
  'relatedServices': 'Servicios relacionados',
};

/// Button and action labels.
const Map<String, String> esActions = <String, String>{
  'cancel': 'Cancelar',
  'recording': 'Registrando…',
  'record': 'Registrar consulta',
  'allProducts': 'Todos los productos',
  'allServices': 'Todos los servicios',
  'close': 'Cerrar',
  'readMore': 'Leer más',
  'viewProduct': 'Ver producto',
  'viewAll': 'Ver todo',
  'back': 'Volver',
  'backToProducts': 'Todos los productos',
  'registerInterest': 'Registrar interés',
  'discussIdea': 'Hablemos de mi idea',
  'sendEnquiry': 'Enviar consulta',
  'sending': 'Enviando…',
  'retry': 'Intentar de nuevo',
  'reset': 'Restablecer',
  'emailUs': 'Escríbanos directamente',
  'buildMine': 'Construir algo como esto',
};

/// Availability and status wording. These must match the catalogue exactly:
/// seven in development, two planned.
const Map<String, String> esStatus = <String, String>{
  'inDevelopment': 'En desarrollo',
  'planned': 'Planificado',
  'inDevelopmentNote':
      'En desarrollo. Aún no está disponible para su uso, y no se ha fijado una fecha de lanzamiento.',
  'plannedNote':
      'Planificado. El trabajo aún no ha comenzado, y no se ha fijado una fecha de lanzamiento.',
  'notForSale': 'Nada de esto está a la venta.',
  'interestRecorded': 'Registro de prueba. No se ha enviado ningún correo.',
  'previewOnly': 'Vista previa: las consultas no se envían desde esta compilación.',
  'enquiriesClosed': 'Las consultas no están disponibles en esta vista previa.',
};

/// Enquiry form strings: labels, validation, status and consent.
const Map<String, String> esEnquiry = <String, String>{
  'title': 'Enviar una consulta',
  'name': 'Su nombre',
  'business': 'Nombre del negocio',
  'email': 'Correo electrónico',
  'phone': 'Teléfono (opcional)',
  'industry': 'Sector',
  'product': 'Producto de interés',
  'service': 'Servicio',
  'message': '¿Qué le gustaría construir?',
  'messageHint': 'Una o dos frases bastan.',
  'consent': 'Autorizo una respuesta únicamente sobre esta consulta.',
  'marketing': 'Envíenme novedades de TrillionAI Tech (opcional).',
  'privacy': 'Consulte el borrador de privacidad de esta vista previa.',
  'required': 'Obligatorio',
  'optional': 'Opcional',
  'err409': 'Esta referencia pertenece a otra consulta. Revise los datos y vuelva a enviarlos para obtener una referencia nueva.',
  'err422': 'Revise el correo y escriba al menos 10 caracteres.',
  'err429': 'Límite de solicitudes alcanzado. Espere antes de volver a intentarlo.',
  'errUnconfirmed': 'Registro sin confirmar. Vuelva a intentarlo sin cambiar los datos.',
  'errNetwork': 'Conexión interrumpida. Vuelva a intentarlo sin cambiar los datos.',
  'localOnly': 'Solo para pruebas locales. Use datos ficticios. No se envían correos.',
  'errName': 'Introduzca su nombre.',
  'errEmail': 'Introduzca una dirección de correo válida.',
  'errMessage': 'Cuéntenos brevemente qué necesita.',
  'errConsent': 'Necesitamos su permiso para responder.',
  'errProduct': 'Elija un producto o «Aún no lo sé».',
  'notSure': 'Aún no lo sé',
  'success': 'Consulta registrada. Referencia {receipt}',
  'failed': 'No se pudo enviar su consulta. Inténtelo de nuevo o escríbanos por correo.',
  'duplicate': 'Esta consulta ya se envió.',
  'charactersRemaining': 'caracteres restantes',
};

/// Accessibility labels. Screen-reader text is content too, so it is translated.
const Map<String, String> esA11y = <String, String>{
  'skipToContent': 'Ir al contenido',
  'mainNavigation': 'Navegación principal',
  'openMenu': 'Abrir menú',
  'closeMenu': 'Cerrar menú',
  'switchToLight': 'Cambiar a apariencia clara',
  'switchToDark': 'Cambiar a apariencia oscura',
  'changeLanguage': 'Cambiar idioma',
  'currentLanguage': 'Idioma actual',
  'breadcrumb': 'Ruta de navegación',
  'productList': 'Lista de productos',
  'statusBadge': 'Estado del producto',
  'opensInNewTab': 'se abre en una pestaña nueva',
  'requiredField': 'campo obligatorio',
  'languageNotSaved': 'Idioma cambiado solo para esta visita.',
};

/// Count wording for the enquiry form.
///
/// Spanish changes the noun as well as the verb, so the one/other choice lives
/// here rather than inside a widget: "queda 1 carácter" but "quedan 250
/// caracteres". Keeping it in one function means the two forms cannot drift
/// apart across the form and its tests.
String esCharactersRemaining(int remaining) {
  if (remaining == 1) return 'queda 1 carácter';
  if (remaining <= 0) return 'quedan 0 caracteres';
  return 'quedan $remaining caracteres';
}

/// Home page hero copy.
///
/// The brand identifier and the product names are not here: they are
/// identifiers, and translating them would make the page disagree with the
/// catalogue and with every other surface that names a product.
const Map<String, String> esHero = <String, String>{
  'vision': 'Nuestra visión de futuro',
  'attention1': 'Usted describe el negocio de sus sueños.',
  'attention2': 'Nuestra IA lo construye, lo gestiona y lo hace crecer.',
  'headline1': 'Cualquier negocio.',
  'headline2': 'Toda ambición.',
  'headlineItalic': 'Un ecosistema inteligente.',
  'supporting':
      'Estamos desarrollando herramientas para ayudarle a convertir su idea de negocio en un sitio web, llegar a sus clientes y gestionar las tareas del día a día.',
  'closing': 'Desde su primera idea hasta una empresa global.',
  'preview':
      'En esta vista previa puede planificar su proyecto en su dispositivo y explorar los productos. No hay chat con IA ni se genera software automáticamente.',
  'primaryCta': 'Construir mi negocio',
  'secondaryCta': 'Explorar el ecosistema',
  'appforgeTagline': 'Sitios web, aplicaciones y software a medida',
  'enquiriesClosed':
      'Las consultas no están disponibles en esta vista previa. No se recogerá ninguna información.',
};
