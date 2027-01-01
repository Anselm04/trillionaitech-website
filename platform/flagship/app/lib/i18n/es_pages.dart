import '../content.dart' show LifecycleStage, Section, publicEmail;

/// Spanish draft of the same preview notice as privacySections.
const esPrivacySections = <Section>[
  Section(
    'Consultas en esta vista previa',
    'Use solo datos ficticios. El formulario de prueba suele estar cerrado. '
        'Cuando se habilita para pruebas locales, registra en una base de datos '
        'local su dirección de correo, el asunto elegido, el mensaje y sus '
        'opciones de consentimiento. Para una consulta real, escriba '
        'directamente a $publicEmail. El enlace de correo solo facilita la '
        'dirección del destinatario a su aplicación de correo. Usted decide '
        'qué incluir y si desea enviar el mensaje.',
  ),
  Section(
    'Respuestas y novedades',
    'Para enviar la consulta debe autorizar una respuesta sobre ese asunto. '
        'La casilla de novedades es independiente, opcional y está desmarcada '
        'por defecto. Puede enviar la consulta sin marcarla. El formulario de '
        'prueba no envía correos ni añade a nadie a una lista de distribución.',
  ),
  Section(
    'Chat con IA y reservas de prueba',
    'El chat envía cada mensaje, idioma y tema al servidor de este sitio. Un modelo '
        'local elige la respuesta. El servidor no guarda la conversación ni la '
        'comparte con un proveedor externo de IA. Use solo datos ficticios. '
        'Al confirmar, el calendario de prueba guarda la hora elegida, el nombre, '
        'el correo, la hora del consentimiento y los identificadores de reserva '
        'hasta que el responsable elimine los registros. Un buzón aislado puede guardar '
        'una confirmación y un aviso interno. No se envían correos reales ni publicidad.',
  ),
  Section(
    'Su plan de proyecto',
    'El borrador permanece en esta página. Si lo copia, el texto pasa al '
        'portapapeles de su dispositivo. Al revisarlo se abre el formulario si '
        'las pruebas están habilitadas. El borrador solo llega al servidor de '
        'prueba cuando envía ese formulario.',
  ),
  Section(
    'Preferencias del navegador',
    'El sitio puede guardar su idioma y su preferencia de apariencia clara u '
        'oscura en el almacenamiento local del navegador. Puede eliminarlas '
        'borrando los datos del sitio en su navegador.',
  ),
  Section(
    'Registros de prueba',
    'Usamos los registros para comprobar los envíos y reintentos. El servidor '
        'guarda un identificador de solicitud, una referencia y la fecha y hora '
        'del envío. Tras un corte de conexión, al reintentar sin cambios en el mismo formulario se '
        'reutiliza el identificador. Los registros se conservan hasta que el '
        'responsable de la prueba los elimine o borre la base de datos.',
  ),
  Section(
    'Sus opciones',
    'No vendemos sus datos. Para saber qué información tenemos sobre usted '
        'o solicitar su corrección o eliminación, escriba a $publicEmail.',
  ),
];

/// Spanish draft of the same preview terms as termsSections.
const esTermsSections = <Section>[
  Section(
    'Finalidad del sitio',
    'Este sitio describe los servicios que puede contratar y los productos '
        'en desarrollo o previstos. No constituye una oferta de venta de productos.',
  ),
  Section(
    'Disponibilidad de los productos',
    'De los nueve productos presentados, siete están en desarrollo y dos están '
        'previstos. Ninguno está a la venta ni tiene una fecha de lanzamiento '
        'garantizada. Registrar su interés no crea un contrato ni una reserva.',
  ),
  Section(
    'Consultas y presupuestos',
    'Una consulta inicia una conversación y no implica un acuerdo. Antes de '
        'empezar un trabajo, acordamos por separado y por escrito su alcance '
        'y su coste. En esta vista previa el formulario funciona en un entorno '
        'de prueba aislado y las consultas no llegan al equipo.',
  ),
  Section(
    'Resultados sin garantía',
    'No garantizamos ingresos, posicionamiento, rendimiento ni resultados '
        'comerciales. Las cifras que se mencionen son estimaciones.',
  ),
  Section(
    'Propuestas de diseño',
    'El portafolio muestra propuestas originales de diseño, identificadas '
        'como tales. No son proyectos entregados a clientes.',
  ),
  Section(
    'Estado del borrador',
    'Estos términos son un borrador basado en el funcionamiento actual del '
        'sitio. El titular de la empresa debe revisarlos antes de publicarlos.',
  ),
];

const esStages = [
  LifecycleStage('01', 'Crear', 'Defina qué necesita hacer su empresa.'),
  LifecycleStage('02', 'Construir', 'Desarrolle una solución que cubra esa necesidad.'),
  LifecycleStage('03', 'Probar', 'Compruebe que funciona antes de depender de ella.'),
  LifecycleStage('04', 'Lanzar', 'Presente la solución a sus clientes.'),
  LifecycleStage('05', 'Promocionar', 'Ayude a quienes la necesitan a encontrarla.'),
  LifecycleStage('06', 'Gestionar', 'Organice las tareas del día a día.'),
  LifecycleStage('07', 'Automatizar', 'Evite repetir la misma tarea.'),
  LifecycleStage('08', 'Proteger', 'Mantenga seguros sus datos y sistemas.'),
  LifecycleStage('09', 'Supervisar', 'Detecte los problemas antes que sus clientes.'),
  LifecycleStage('10', 'Crecer', 'Añada lo que necesite para la siguiente etapa.'),
];

const esWorkflow = [
  'Consulta del cliente', 'Preparación del presupuesto', 'Aceptación del presupuesto',
  'Programación del trabajo', 'Aviso al equipo', 'Finalización del trabajo',
  'Preparación de la factura', 'Seguimiento del cliente',
];

const esAbout = [
  'TrillionAI Tech es un estudio de software de Palmerston North, Nueva Zelanda. '
      'Creamos sitios web, aplicaciones y herramientas que facilitan el trabajo diario de las pequeñas empresas.',
  'Un cliente podría enviarle una foto y pedir una reparación a través de su web. '
      'Usted revisa el trabajo y fija el precio. Cuando confirma la cita, su web envía un recordatorio al cliente.',
  'Ya puede pedirnos un sitio web, una aplicación o un programa a medida. '
      'Estamos desarrollando siete productos y tenemos dos más en fase de planificación. Ya puede comparar precios, pero las suscripciones aún no están abiertas.',
  'Cuéntenos a qué se dedica y qué tarea le lleva demasiado tiempo. '
      'Le proponemos una solución y le damos un presupuesto por escrito antes de empezar.',
];

const esOversight = [
  'Las máquinas se ocupan de las tareas repetitivas. Las personas toman las decisiones.',
  'Las decisiones financieras, jurídicas, sanitarias y de seguridad requieren revisión humana.',
  'Cada persona recibe permisos específicos según su función.',
  'Las personas deben poder revisar cada paso automatizado.',
];
