export interface GuideArticle {
  slug: string;
  category: string;
  readTime: string;
  title: string;
  metaDescription: string;
  excerpt: string;
  sections: {
    heading: string;
    paragraphs: string[];
    bullets?: string[];
  }[];
  ctaLabel: string;
  ctaPath: string;
}

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    slug: '/guias/como-comparar-presupuestos',
    category: 'Presupuestos',
    readTime: '3 min',
    title: 'Cómo comparar presupuestos de reforma sin sorpresas',
    metaDescription:
      'Aprende a revisar partidas, calidades, plazos e IVA al comparar presupuestos de reforma para elegir con tranquilidad.',
    excerpt:
      'No siempre gana la cifra más baja. Repasamos los puntos clave que conviene comprobar para comparar ofertas en igualdad de condiciones.',
    sections: [
      {
        heading: '1. Comprueba que las partidas estén desglosadas',
        paragraphs: [
          'Un presupuesto profesional debería separar claramente demoliciones, albañilería, instalaciones (electricidad y fontanería), revestimientos, carpintería y acabados.',
          'Cuando una oferta incluye un único importe global, es mucho más difícil saber qué entra realmente y qué podría facturarse aparte como extra.',
        ],
      },
      {
        heading: '2. Revisa materiales incluidos y calidades',
        paragraphs: [
          'Asegúrate de que el presupuesto indica qué materiales aporta la empresa y cuáles elige o compra el cliente (por ejemplo, sanitarios, griferías, azulejos, tarima o muebles de cocina).',
        ],
        bullets: [
          '¿Incluye retirada de escombros y gestión de residuos?',
          '¿Están contempladas las protecciones de zonas comunes y la limpieza final?',
          '¿Indica claramente si los precios son con o sin IVA?',
        ],
      },
      {
        heading: '3. Plazos, forma de pago y garantía',
        paragraphs: [
          'Conviene acordar una fecha estimada de inicio y duración, un calendario de pagos vinculado a hitos de avance (nunca el total por adelantado) y dejar todo reflejado por escrito en el contrato con la empresa que ejecuta la obra.',
        ],
      },
    ],
    ctaLabel: 'Calcular rango orientativo',
    ctaPath: '/calculadora',
  },
  {
    slug: '/guias/permisos-basicos-reforma',
    category: 'Trámites',
    readTime: '3 min',
    title: 'Permisos básicos antes de iniciar una reforma en España',
    metaDescription:
      'Resumen claro sobre comunicación previa, licencia de obra, comunidad de vecinos y horarios antes de reformar tu vivienda o local.',
    excerpt:
      'Antes de empezar a picar conviene confirmar qué trámite pide tu ayuntamiento y cómo coordinarlo con la comunidad.',
    sections: [
      {
        heading: '1. Obras sin modificación estructural',
        paragraphs: [
          'Cambiar suelos, pintar, renovar baño o cocina sin tirar tabiques de carga suele tramitarse mediante declaración responsable o comunicación previa en el ayuntamiento correspondiente.',
          'Cada municipio tiene sus propias tasas y plazos, por lo que es recomendable confirmarlo con la empresa colaboradora o la sede municipal antes de fijar fecha de inicio.',
        ],
      },
      {
        heading: '2. Reformas con redistribución o locales comerciales',
        paragraphs: [
          'Si se modifican elementos estructurales, fachada, instalaciones comunitarias o se adapta un local para nueva actividad, normalmente se requiere proyecto técnico y licencia urbanística.',
        ],
        bullets: [
          'Avisa por escrito al administrador o presidente de la comunidad antes de empezar.',
          'Respeta el horario permitido para ruidos y uso del ascensor.',
          'Si colocas contenedor en la calle, comprueba el permiso de ocupación de vía pública.',
        ],
      },
    ],
    ctaLabel: 'Consultar profesionales en tu zona',
    ctaPath: '/zonas',
  },
  {
    slug: '/guias/preparar-cocina-o-bano',
    category: 'Planificación',
    readTime: '3 min',
    title: 'Qué definir antes de pedir precio para una cocina o baño',
    metaDescription:
      'Checklist práctico de medidas, instalaciones y fotos para recibir una valoración más precisa al reformar tu cocina o baño.',
    excerpt:
      'Definir cuatro decisiones sencillas antes de la primera visita ahorra semanas y evita cambios caros durante la obra.',
    sections: [
      {
        heading: '1. Mantener o mover puntos de agua y luz',
        paragraphs: [
          'Respetar la posición actual del inodoro, fregadero o desagües reduce el coste y el tiempo de ejecución. Si planeas abrir la cocina al salón o cambiar la distribución, indícalo desde el primer mensaje.',
        ],
      },
      {
        heading: '2. Información útil para agilizar la primera valoración',
        paragraphs: [
          'Cuanto más claro sea tu planteamiento inicial, más fácil resultará localizar a la empresa adecuada y recibir una orientación realista.',
        ],
        bullets: [
          'Superficie aproximada en m² y altura de techo si es relevante.',
          '3 o 4 fotos actuales de la estancia (desde las esquinas).',
          'Si necesitas renovar fontanería y electricidad antiguas.',
          'Fecha aproximada en la que te gustaría empezar.',
        ],
      },
    ],
    ctaLabel: 'Enviar solicitud con fotos',
    ctaPath: '/contacto',
  },
  {
    slug: '/guias/evitar-desviaciones-obra',
    category: 'Consejos',
    readTime: '4 min',
    title: 'Claves para evitar imprevistos y retrasos durante la reforma',
    metaDescription:
      'Cómo planificar pedidos de materiales, margen de contingencia y seguimiento semanal para que tu reforma avance sin sobresaltos.',
    excerpt:
      'La mayoría de retrasos nacen de decisiones pendientes o materiales pedidos tarde. Así puedes anticiparte.',
    sections: [
      {
        heading: '1. Elige materiales clave antes de demoler',
        paragraphs: [
          'Asegurar el plazo de entrega de cerámica, ventanas, platos de ducha o mobiliario de cocina antes del inicio evita que la obra quede parada esperando un suministro.',
        ],
      },
      {
        heading: '2. Reserva un pequeño margen para imprevistos',
        paragraphs: [
          'En viviendas con cierta antigüedad pueden aparecer tuberías deterioradas o irregularidades ocultas al descubrir paredes y suelos. Prever un margen del 10 % ayuda a tomar decisiones con calma.',
        ],
      },
      {
        heading: '3. Documenta cualquier cambio por escrito',
        paragraphs: [
          'Si durante la reforma decides añadir un punto de luz o cambiar un acabado, pide confirmación previa de coste y plazo antes de ejecutarlo para evitar sorpresas en la liquidación final.',
        ],
      },
    ],
    ctaLabel: 'Empezar mi solicitud',
    ctaPath: '/contacto',
  },
  {
    slug: '/guias/cuanto-cuesta-reforma-integral',
    category: 'Precios',
    readTime: '4 min',
    title: 'Cuánto cuesta una reforma integral en Madrid o Alicante (orientación)',
    metaDescription:
      'Conoce los rangos orientativos por metro cuadrado para una reforma integral en Madrid o Alicante y qué factores influyen más en el presupuesto.',
    excerpt:
      'Repasamos qué partidas pesan más en una vivienda completa y cómo hacerte una idea realista antes de pedir ofertas.',
    sections: [
      {
        heading: '1. Rangos orientativos por metro cuadrado',
        paragraphs: [
          'En términos generales, una reforma integral funcional suele moverse en una horquilla aproximada de entre 450 y 600 €/m² antes de IVA, la gama media nacional entre 650 y 880 €/m² y la gama alta en torno a 950–1.350 €/m², con ajustes territoriales (por ejemplo, alrededor de un +9 % en Madrid y Barcelona) y suelos mínimos orientativos en viviendas pequeñas.',
          'Recuerda que para aplicar el IVA reducido del 10 % en reformas de vivienda habitual o en alquiler habitual (RDL 29/2026) es obligatorio realizar el pago por vía bancaria (transferencia, tarjeta o cheque nominativo); los pagos en efectivo tributan al 21 %.',
          'Estos valores son solo una referencia inicial: el presupuesto real depende siempre del estado previo del inmueble, la accesibilidad, el alcance de las instalaciones y la localidad.',
        ],
      },
      {
        heading: '2. Qué encarece o abarata una vivienda completa',
        paragraphs: [
          'No cuesta lo mismo renovar revestimientos que rehacer fontanería, cuadro eléctrico y distribución desde cero.',
        ],
        bullets: [
          'Sustituir ventanas por carpintería térmica y acústica nueva.',
          'Renovar por completo calefacción, aire acondicionado o instalar aerotermia.',
          'Mover baños o cocina respecto a las bajantes originales.',
          'La calidad de suelos, azulejos, muebles de cocina y sanitarios.',
        ],
      },
      {
        heading: '3. Pide una orientación ajustada a tus m²',
        paragraphs: [
          'Puedes probar nuestra calculadora gratuita para ver una estimación inicial y, cuando quieras dar el paso, enviarnos los metros y fotos aproximadas para que una empresa colaboradora valore el espacio real.',
        ],
      },
    ],
    ctaLabel: 'Abrir calculadora orientativa',
    ctaPath: '/calculadora',
  },
  {
    slug: '/guias/bano-sin-obras',
    category: 'Baños',
    readTime: '3 min',
    title: 'Cómo actualizar un baño con poca obra y buen resultado',
    metaDescription:
      'Ideas prácticas para modernizar un baño reduciendo escombros y plazos: pintar azulejos, renovar grifería, iluminación y mamparas.',
    excerpt:
      'Si las tuberías están en buen estado, renovar la imagen de un baño no siempre exige demolerlo entero.',
    sections: [
      {
        heading: '1. Cuándo merece la pena evitar la demolición completa',
        paragraphs: [
          'Si el baño tiene menos de 15–20 años, las bajantes no dan problemas y la distribución actual funciona bien, centrarse en acabados y equipamiento reduce mucho los plazos y las molestias.',
        ],
      },
      {
        heading: '2. Cambios con mayor impacto visual',
        paragraphs: [
          'Combinar dos o tres mejoras bien elegidas suele transformar el espacio por completo:',
        ],
        bullets: [
          'Cambiar mueble de lavabo, espejo con iluminación y grifería moderna.',
          'Sustituir la cortina o mampara antigua por vidrio transparente.',
          'Renovar juntas, accesorios y pintura resistente a la humedad en techos o zonas secas.',
          'Colocar revestimientos vinílicos o microcemento sobre azulejo existente cuando el soporte es apto.',
        ],
      },
      {
        heading: '3. Cuándo sí conviene una reforma completa',
        paragraphs: [
          'Si hay humedades, tuberías antiguas o necesitas cambiar bañera por ducha a ras de suelo modificando el desagüe, la solución más duradera es abordar una renovación integral del baño.',
        ],
      },
    ],
    ctaLabel: 'Ver reformas de baños',
    ctaPath: '/reformas-banos',
  },
  {
    slug: '/guias/elegir-empresa-reformas',
    category: 'Consejos',
    readTime: '3 min',
    title: 'Cómo elegir una empresa de reformas de confianza en 5 comprobaciones',
    metaDescription:
      'Cinco comprobaciones prácticas antes de firmar tu reforma: presupuesto detallado, seguro, plazos por escrito, hitos de pago y garantía.',
    excerpt:
      'Antes de firmar un contrato de obra conviene revisar cinco puntos sencillos que protegen tu inversión y evitan malentendidos.',
    sections: [
      {
        heading: '1. Comprobaciones básicas antes de empezar',
        paragraphs: [
          'Una empresa seria responde con claridad a las dudas iniciales y documenta las condiciones antes de fijar la fecha de entrada.',
        ],
        bullets: [
          'Presupuesto desglosado por partidas, indicando qué materiales incluye y si lleva IVA.',
          'Contrato escrito con fecha prevista de inicio, duración y forma de gestionar posibles extras.',
          'Pagos escalonados por avance real de obra (evita abonar el total por adelantado).',
          'Confirmación de seguro de responsabilidad civil en vigor y alta de actividad.',
          'Canales claros de comunicación durante la reforma y garantía por escrito de los trabajos.',
        ],
      },
      {
        heading: '2. El papel de Reformatec',
        paragraphs: [
          'Reformatec facilita el primer contacto con empresas colaboradoras acordes a tu proyecto y zona. La visita técnica, el presupuesto definitivo, el contrato y las garantías se acuerdan siempre directamente entre tú y la empresa que elijas contratar.',
        ],
      },
    ],
    ctaLabel: 'Solicitar contacto en mi zona',
    ctaPath: '/contacto',
  },
];

export const PRE_REFORM_CHECKLIST = [
  {
    title: 'Medidas aproximadas o plano sencillo',
    detail: 'No hace falta un plano técnico: con los m² aproximados de cada estancia es suficiente para la primera orientación.',
  },
  {
    title: 'Fotos actuales del espacio',
    detail: 'Con 2 o 3 fotos claras (puedes adjuntarlas en nuestro formulario) el profesional entiende mejor el punto de partida.',
  },
  {
    title: 'Alcance deseado',
    detail: 'Piensa si buscas una renovación estética, cambiar instalaciones o redistribuir tabiques.',
  },
  {
    title: 'Plazo y disponibilidad',
    detail: 'Indica cuándo te gustaría empezar y si necesitas mudarte o abrir el local en una fecha concreta.',
  },
  {
    title: 'Normas de comunidad o acceso',
    detail: 'Comprueba si hay horarios especiales de ruido, ascensor de obra o restricciones de aparcamiento para descarga.',
  },
  {
    title: 'Rango de inversión orientativo',
    detail: 'Tener una horquilla aproximada ayuda a proponer materiales y soluciones ajustadas a lo que buscas.',
  },
] as const;
