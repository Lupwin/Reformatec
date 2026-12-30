export const LOGO_URL = '/assets/reformatec-logo.webp';

// Optimized WebP site assets (served from /public/assets/images)
export const IMAGES = {
  hero: '/assets/images/hero.webp',
  integral: '/assets/images/integral.webp',
  kitchen: '/assets/images/kitchen.webp',
  bathroom: '/assets/images/bathroom.webp',
  commercial: '/assets/images/commercial.webp',
  ctaLiving: '/assets/images/cta-living.webp',
} as const;

export const WHATSAPP_DEFAULT_MESSAGE =
  'Hola, he visitado la web de Reformatec y me gustaría solicitar información para una reforma.';

const rawWhatsapp = String(import.meta.env.VITE_WHATSAPP_NUMBER || '34614445268').replace(
  /\D/g,
  '',
);
const rawEmail = String(import.meta.env.VITE_CONTACT_EMAIL || 'info@reformatec.com').trim();
const rawInstagram = String(import.meta.env.VITE_INSTAGRAM_HANDLE || 'reformatec.es')
  .trim()
  .replace(/^@/, '');

export const SITE_CONFIG = {
  brandName: 'Reformatec',
  commercialTitle: 'Reformatec | Soluciones para tu Reforma',
  whatsappNumber: rawWhatsapp.length >= 9 ? rawWhatsapp : '',
  whatsappDisplay: rawWhatsapp === '34614445268' ? '+34 614 445 268' : `+${rawWhatsapp}`,
  whatsappUrl:
    rawWhatsapp.length >= 9
      ? `https://wa.me/${rawWhatsapp}?text=${encodeURIComponent(WHATSAPP_DEFAULT_MESSAGE)}`
      : '',
  contactEmail: rawEmail,
  instagramHandle: rawInstagram,
  instagramUrl: rawInstagram ? `https://www.instagram.com/${rawInstagram}/` : '',
};

export const LEGAL_OWNER = {
  brandName: 'Reformatec',
  fullName: 'Lupwin Jose Rodriguez Alfonzo',
  nie: 'Z3443679D',
  city: 'Colmenar Viejo (Madrid), España',
  email: SITE_CONFIG.contactEmail,
} as const;

export const SERVICE_OPTIONS = [
  'Reforma integral',
  'Cocina',
  'Baño',
  'Local comercial',
  'Instalaciones',
  'Otros trabajos',
] as const;

export type ServiceOption = (typeof SERVICE_OPTIONS)[number];

export const TIMELINE_OPTIONS = [
  'Lo antes posible',
  'En 1-3 meses',
  'En 3-6 meses',
  'Solo estoy valorando opciones',
] as const;

export const BUDGET_OPTIONS = [
  'Menos de 5.000 €',
  'Entre 5.000 y 15.000 €',
  'Entre 15.000 y 30.000 €',
  'Más de 30.000 €',
  'Todavía no lo sé',
] as const;

export interface ServiceCardItem {
  id: string;
  slug: string;
  index: string;
  title: string;
  description: string;
  detail: string;
  image: string;
  imageAlt: string;
  formService: ServiceOption;
}

export const MAIN_SERVICES: ServiceCardItem[] = [
  {
    id: 'reformas-integrales',
    slug: '/reformas-integrales',
    index: '01',
    title: 'Reformas integrales',
    description: 'Renueva completamente tu vivienda con profesionales especializados en reformas integrales.',
    detail:
      'Te ayudamos a contactar con empresas capaces de abordar proyectos de renovación y transformación de espacios.',
    image: IMAGES.integral,
    imageAlt: 'Salón y comedor contemporáneo tras una reforma integral con luz natural y cerramiento de vidrio',
    formService: 'Reforma integral',
  },
  {
    id: 'reformas-cocinas',
    slug: '/reformas-cocinas',
    index: '02',
    title: 'Reformas de cocinas',
    description: 'Transforma tu cocina en un espacio moderno, práctico y adaptado a tus necesidades.',
    detail:
      'Encuentra profesionales especializados en redistribución, mobiliario, revestimientos e instalaciones.',
    image: IMAGES.kitchen,
    imageAlt: 'Cocina contemporánea con isla porcelánica, mobiliario minimalista y detalles en madera de roble',
    formService: 'Cocina',
  },
  {
    id: 'reformas-banos',
    slug: '/reformas-banos',
    index: '03',
    title: 'Reformas de baños',
    description: 'Moderniza tu baño y mejora su funcionalidad.',
    detail:
      'Te ayudamos a encontrar profesionales para renovar instalaciones, revestimientos, sanitarios y acabados.',
    image: IMAGES.bathroom,
    imageAlt: 'Baño moderno con revestimiento porcelánico arena, lavabo suspendido en nogal y ducha de cristal',
    formService: 'Baño',
  },
  {
    id: 'locales-comerciales',
    slug: '/reformas-locales-comerciales',
    index: '04',
    title: 'Reformas de locales comerciales',
    description: 'Adapta tu negocio a tus necesidades.',
    detail:
      'Facilitamos el contacto con profesionales especializados en reformas y acondicionamiento de espacios comerciales.',
    image: IMAGES.commercial,
    imageAlt: 'Local comercial contemporáneo reformado con microcemento, escaparate amplio y carpintería de roble',
    formService: 'Local comercial',
  },
];

export const INSTALLATION_CATEGORIES = [
  { id: 'electricas', label: 'Instalaciones eléctricas', iconKey: 'zap' },
  { id: 'fontaneria', label: 'Fontanería', iconKey: 'droplets' },
  { id: 'pintura', label: 'Pintura', iconKey: 'paintbrush' },
  { id: 'tarimas', label: 'Tarimas', iconKey: 'layers' },
  { id: 'puertas-ventanas', label: 'Puertas y ventanas', iconKey: 'door' },
  { id: 'pladur-techos', label: 'Pladur y falsos techos', iconKey: 'grid' },
  { id: 'revestimientos', label: 'Revestimientos', iconKey: 'brick' },
  { id: 'aerotermia', label: 'Aerotermia', iconKey: 'wind' },
] as const;

export const PROCESS_STEPS = [
  {
    step: '01',
    title: 'Cuéntanos tu proyecto',
    description: 'Completa nuestro formulario y dinos qué necesitas reformar.',
  },
  {
    step: '02',
    title: 'Analizamos tu solicitud',
    description:
      'Revisamos las características de tu proyecto para identificar profesionales adecuados.',
  },
  {
    step: '03',
    title: 'Te conectamos con profesionales',
    description:
      'Facilitamos el contacto con una empresa colaboradora que pueda valorar tu reforma y preparar un presupuesto.',
  },
  {
    step: '04',
    title: 'Decide con tranquilidad',
    description:
      'Recibe la propuesta y decide si deseas contratar directamente con la empresa que realizará los trabajos.',
  },
] as const;

export const WHY_CHOOSE_ITEMS = [
  {
    title: 'Atención personalizada',
    description: 'Escuchamos tus necesidades para comprender las características de tu proyecto.',
  },
  {
    title: 'Ahorra tiempo',
    description: 'Simplificamos la búsqueda inicial de profesionales especializados.',
  },
  {
    title: 'Empresas colaboradoras',
    description: 'Buscamos profesionales que se adapten al tipo de reforma que necesitas.',
  },
  {
    title: 'Sin compromiso',
    description: 'Solicita información y valora las propuestas antes de decidir.',
  },
] as const;

export interface ServiceZoneItem {
  id: string;
  name: string;
  note: string;
  region: 'madrid' | 'levante' | 'malaga' | 'otros';
  slug?: string;
}

export const SERVICE_ZONES: ServiceZoneItem[] = [
  {
    id: 'madrid',
    name: 'Madrid',
    note: 'Capital y distritos',
    region: 'madrid',
    slug: '/reformas-madrid',
  },
  {
    id: 'colmenar-viejo',
    name: 'Colmenar Viejo',
    note: 'Zona norte de Madrid',
    region: 'madrid',
    slug: '/reformas-colmenar-viejo',
  },
  {
    id: 'tres-cantos',
    name: 'Tres Cantos',
    note: 'Zona norte de Madrid',
    region: 'madrid',
    slug: '/reformas-tres-cantos',
  },
  {
    id: 'alcobendas',
    name: 'Alcobendas',
    note: 'Zona norte de Madrid',
    region: 'madrid',
    slug: '/reformas-alcobendas',
  },
  {
    id: 'sanse',
    name: 'San Sebastián de los Reyes',
    note: 'Zona norte de Madrid',
    region: 'madrid',
    slug: '/reformas-san-sebastian-de-los-reyes',
  },
  {
    id: 'las-rozas',
    name: 'Las Rozas',
    note: 'Zona noroeste de Madrid',
    region: 'madrid',
    slug: '/reformas-las-rozas',
  },
  {
    id: 'majadahonda',
    name: 'Majadahonda',
    note: 'Zona noroeste de Madrid',
    region: 'madrid',
    slug: '/reformas-majadahonda',
  },
  {
    id: 'pozuelo',
    name: 'Pozuelo de Alarcón',
    note: 'Zona noroeste de Madrid',
    region: 'madrid',
    slug: '/reformas-pozuelo-de-alarcon',
  },
  {
    id: 'alicante',
    name: 'Alicante',
    note: 'Provincia y alrededores',
    region: 'levante',
    slug: '/reformas-alicante',
  },
  {
    id: 'elche',
    name: 'Elche',
    note: 'Provincia de Alicante',
    region: 'levante',
    slug: '/reformas-elche',
  },
  {
    id: 'benidorm',
    name: 'Benidorm',
    note: 'Marina Baixa · Alicante',
    region: 'levante',
    slug: '/reformas-benidorm',
  },
  {
    id: 'valencia',
    name: 'Valencia',
    note: 'Capital y provincia',
    region: 'levante',
    slug: '/reformas-valencia',
  },
  {
    id: 'malaga',
    name: 'Málaga',
    note: 'Capital y provincia',
    region: 'malaga',
    slug: '/reformas-malaga',
  },
  {
    id: 'marbella',
    name: 'Marbella',
    note: 'Costa del Sol · Málaga',
    region: 'malaga',
    slug: '/reformas-marbella',
  },
  {
    id: 'mijas',
    name: 'Mijas',
    note: 'Costa del Sol · Málaga',
    region: 'malaga',
    slug: '/reformas-mijas',
  },
  {
    id: 'otros-madrid',
    name: 'Otros municipios de Madrid',
    note: 'Consultar disponibilidad',
    region: 'otros',
  },
  {
    id: 'toda-espana',
    name: 'Otras provincias de España',
    note: 'Buscamos colaboradores según tu proyecto',
    region: 'otros',
  },
];

export const FAQ_ITEMS = [
  {
    question: '¿Solicitar información tiene algún coste?',
    answer: 'No. Puedes enviarnos tu solicitud inicial de forma gratuita y sin compromiso.',
  },
  {
    question: '¿Reformatec realiza directamente las reformas?',
    answer:
      'Reformatec facilita la búsqueda y el contacto con empresas colaboradoras especializadas. Los trabajos son realizados por la empresa que contrata el cliente.',
  },
  {
    question: '¿Quién prepara el presupuesto?',
    answer: 'La empresa colaboradora encargada de valorar el proyecto.',
  },
  {
    question: '¿Estoy obligado a contratar?',
    answer: 'No. Puedes valorar el presupuesto antes de decidir.',
  },
  {
    question: '¿En qué zonas trabajáis?',
    answer:
      'Nuestra actividad principal se centra en la Comunidad de Madrid, Alicante, Valencia y Málaga (incluyendo Marbella y Mijas), y atendemos solicitudes de toda España. Cuando recibimos un proyecto en otra provincia, buscamos empresas colaboradoras que puedan valorarlo según la disponibilidad local.',
  },
  {
    question: '¿Con quién firmo el contrato de reforma?',
    answer: 'Con la empresa que realizará los trabajos.',
  },
] as const;

export type LegalDocKey = 'aviso-legal' | 'privacidad' | 'cookies';

export const MUNICIPALITY_SUGGESTIONS = [
  'Madrid (28001)',
  'Colmenar Viejo (28770)',
  'Tres Cantos (28760)',
  'Alcobendas (28100)',
  'San Sebastián de los Reyes (28700)',
  'Las Rozas de Madrid (28230)',
  'Majadahonda (28220)',
  'Pozuelo de Alarcón (28223)',
  'Boadilla del Monte (28660)',
  'Alcalá de Henares (28801)',
  'Getafe (28901)',
  'Leganés (28911)',
  'Móstoles (28931)',
  'Alcorcón (28921)',
  'Torrelodones (28250)',
  'Soto del Real (28791)',
  'Alicante (03001)',
  'Elche (03201)',
  'Benidorm (03501)',
  'San Vicente del Raspeig (03690)',
  'Torrevieja (03181)',
  'Valencia (46001)',
  'Barcelona (08001)',
  'Málaga (29001)',
  'Marbella (29601)',
  'Mijas (29650)',
  'Sevilla (41001)',
  'Bilbao (48001)',
  'Zaragoza (50001)',
] as const;

export const COLLAB_TRUST_CRITERIA = [
  {
    title: 'Encaje de zona y especialidad',
    description:
      'Solo derivamos proyectos a profesionales o empresas que trabajan habitualmente en ese municipio y tipo de obra.',
  },
  {
    title: 'Presupuesto claro por escrito',
    description:
      'Fomentamos propuestas desglosadas por partidas, materiales, plazos e IVA antes de iniciar cualquier trabajo.',
  },
  {
    title: 'Documentación y seguro RC',
    description:
      'Pedimos confirmar alta profesional y seguro de responsabilidad civil en vigor antes de colaborar de forma habitual.',
  },
  {
    title: 'Contrato directo y transparencia',
    description:
      'La relación contractual y la garantía se firman siempre directamente con la empresa ejecutora que tú eliges.',
  },
] as const;

export interface SeoLandingLocalInfo {
  areas: string;
  permitNote: string;
  typicalScope: string;
}

export interface SeoLandingPage {
  slug: string;
  kind: 'zona' | 'servicio';
  shortLabel: string;
  metaTitle: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  localInfo?: SeoLandingLocalInfo;
  image: string;
  imageAlt: string;
  defaultService: ServiceOption;
  defaultLocation: string;
}

export const SEO_LANDING_PAGES: SeoLandingPage[] = [
  {
    slug: '/reformas-madrid',
    kind: 'zona',
    shortLabel: 'Madrid',
    metaTitle: 'Reformas en Madrid | Reformatec',
    eyebrow: 'Zona principal · Comunidad de Madrid',
    title: 'Reformas en Madrid con profesionales adecuados a tu proyecto',
    subtitle:
      'Te ayudamos a contactar con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Madrid capital y alrededores.',
    description:
      'Cuéntanos qué espacio quieres transformar, en qué distrito o municipio se encuentra y el plazo aproximado. Analizamos tu solicitud y buscamos profesionales especializados disponibles en tu zona.',
    highlights: [
      'Reformas integrales de viviendas y pisos',
      'Renovación de cocinas, baños e instalaciones',
      'Acondicionamiento de locales y oficinas',
      'Solicitud inicial gratuita y sin compromiso',
    ],
    image: IMAGES.integral,
    imageAlt: 'Salón contemporáneo reformado en Madrid con luz natural',
    defaultService: 'Reforma integral',
    defaultLocation: 'Madrid',
  },
  {
    slug: '/reformas-alcobendas',
    kind: 'zona',
    shortLabel: 'Alcobendas',
    metaTitle: 'Reformas en Alcobendas | Reformatec',
    eyebrow: 'Zona norte de Madrid',
    title: 'Reformas en Alcobendas sin perder tiempo comparando llamadas',
    subtitle:
      'Facilitamos el contacto con empresas colaboradoras especializadas para viviendas, chalets y locales en Alcobendas.',
    description:
      'Tanto si buscas renovar una cocina o baño como abordar una reforma integral, revisamos los datos de tu proyecto para localizar un colaborador que pueda valorarlo.',
    highlights: [
      'Atención personalizada en Alcobendas y entorno',
      'Profesionales por tipo de reforma o gremio',
      'Resumen claro del proyecto desde el primer paso',
      'Contrato y presupuesto directo con la empresa elegida',
    ],
    image: IMAGES.kitchen,
    imageAlt: 'Cocina contemporánea reformada con isla porcelánica',
    defaultService: 'Cocina',
    defaultLocation: 'Alcobendas',
  },
  {
    slug: '/reformas-colmenar-viejo',
    kind: 'zona',
    shortLabel: 'Colmenar Viejo',
    metaTitle: 'Reformas en Colmenar Viejo | Reformatec',
    eyebrow: 'Zona norte de Madrid',
    title: 'Reformas en Colmenar Viejo con atención cercana y clara',
    subtitle:
      'Conectamos tu solicitud con empresas colaboradoras que trabajan en Colmenar Viejo y municipios cercanos.',
    description:
      'Describe tu vivienda o local, la superficie aproximada y cuándo deseas empezar. Nos encargamos de buscar una solución adaptada sin compromiso.',
    highlights: [
      'Reformas integrales, cocinas y baños',
      'Electricidad, fontanería, pintura y aerotermia',
      'Seguimiento comercial de cada solicitud con referencia propia',
      'Sin coste inicial ni obligación de contratación',
    ],
    localInfo: {
      areas: 'Casco urbano, El Mirador, Santa Teresa, Adelfillas, Fuente Santa y urbanizaciones.',
      permitNote:
        'Para obras menores sin afectación estructural suele bastar comunicación previa o declaración responsable en el Ayuntamiento de Colmenar Viejo.',
      typicalScope: 'Pisos familiares, chalets pareados/adosados, cocinas, baños y mejora energética.',
    },
    image: IMAGES.hero,
    imageAlt: 'Vivienda reformada luminosa con vigas de madera',
    defaultService: 'Reforma integral',
    defaultLocation: 'Colmenar Viejo',
  },
  {
    slug: '/reformas-tres-cantos',
    kind: 'zona',
    shortLabel: 'Tres Cantos',
    metaTitle: 'Reformas en Tres Cantos | Reformatec',
    eyebrow: 'Zona norte de Madrid',
    title: 'Reformas en Tres Cantos adaptadas a tu vivienda o negocio',
    subtitle:
      'Encuentra empresas colaboradoras para modernizar pisos, cocinas, baños o espacios comerciales en Tres Cantos.',
    description:
      'Simplificamos el primer paso de tu reforma: rellenas el formulario en unos minutos y revisamos tu proyecto para ponerte en contacto con profesionales adecuados.',
    highlights: [
      'Viviendas completas, estancias concretas e instalaciones',
      'Posibilidad de adjuntar fotos o planos en tu solicitud',
      'Valoración y presupuesto directo por parte del colaborador',
      'Transparencia desde el primer contacto',
    ],
    image: IMAGES.bathroom,
    imageAlt: 'Baño moderno con acabados porcelánicos y ducha de cristal',
    defaultService: 'Baño',
    defaultLocation: 'Tres Cantos',
  },
  {
    slug: '/reformas-san-sebastian-de-los-reyes',
    kind: 'zona',
    shortLabel: 'San Sebastián de los Reyes',
    metaTitle: 'Reformas en San Sebastián de los Reyes | Reformatec',
    eyebrow: 'Zona norte de Madrid',
    title: 'Reformas en San Sebastián de los Reyes con colaboradores especializados',
    subtitle:
      'Te ayudamos a dar el primer paso para renovar tu piso, cocina, baño o local en San Sebastián de los Reyes.',
    description:
      'Indícanos tu proyecto y te acompañamos en la búsqueda de una empresa colaboradora disponible en la zona norte de Madrid.',
    highlights: [
      'Reformas integrales y parciales',
      'Instalaciones eléctricas, fontanería, pladur y carpintería',
      'Atención ágil por correo o WhatsApp',
      'Sin compromiso de contratación',
    ],
    image: IMAGES.commercial,
    imageAlt: 'Espacio comercial reformado con acabados en madera y microcemento',
    defaultService: 'Reforma integral',
    defaultLocation: 'San Sebastián de los Reyes',
  },
  {
    slug: '/reformas-alicante',
    kind: 'zona',
    shortLabel: 'Alicante',
    metaTitle: 'Reformas en Alicante | Reformatec',
    eyebrow: 'Provincia y alrededores · Alicante',
    title: 'Reformas en Alicante con empresas colaboradoras de la zona',
    subtitle:
      'Atendemos solicitudes de reformas integrales, cocinas, baños y locales comerciales en Alicante ciudad y provincia.',
    description:
      'Contamos con colaboradores en la zona de Alicante. Cuéntanos tu proyecto, incluso adjuntando fotos o planos, y revisaremos la mejor opción para valorarlo.',
    highlights: [
      'Cobertura en Alicante ciudad y provincia',
      'Proyectos de vivienda habitual, segunda residencia o negocio',
      'Contacto directo con profesionales para recibir presupuesto',
      'Solicitud inicial gratuita y sin compromiso',
    ],
    localInfo: {
      areas: 'Centro, Ensanche, Playa de San Juan, Carolinas, Benalúa y municipios próximos.',
      permitNote:
        'Conviene confirmar con el Ayuntamiento de Alicante si aplica declaración responsable o licencia de obra según redistribución o fachada.',
      typicalScope: 'Viviendas habituales, apartamentos de playa, climatización y renovación de baños.',
    },
    image: IMAGES.hero,
    imageAlt: 'Salón moderno reformado ideal para vivienda luminosa en Alicante',
    defaultService: 'Reforma integral',
    defaultLocation: 'Alicante',
  },
  {
    slug: '/reformas-elche',
    kind: 'zona',
    shortLabel: 'Elche',
    metaTitle: 'Reformas en Elche | Reformatec',
    eyebrow: 'Provincia de Alicante',
    title: 'Reformas en Elche con profesionales colaboradores',
    subtitle:
      'Facilitamos el contacto con empresas de reformas integrales, cocinas, baños y locales en Elche y alrededores.',
    description:
      'Cuéntanos tu proyecto, la zona de Elche y los metros aproximados para buscar una empresa colaboradora que pueda prepararte una valoración.',
    highlights: [
      'Reformas de viviendas habituales y pisos',
      'Renovación de cocinas, baños e instalaciones',
      'Posibilidad de adjuntar fotos o plano inicial',
      'Solicitud gratuita y sin compromiso',
    ],
    image: IMAGES.integral,
    imageAlt: 'Salón luminoso reformado en vivienda de Elche',
    defaultService: 'Reforma integral',
    defaultLocation: 'Elche',
  },
  {
    slug: '/reformas-benidorm',
    kind: 'zona',
    shortLabel: 'Benidorm',
    metaTitle: 'Reformas en Benidorm | Reformatec',
    eyebrow: 'Marina Baixa · Alicante',
    title: 'Reformas en Benidorm para viviendas, apartamentos y locales',
    subtitle:
      'Conectamos tu solicitud con empresas colaboradoras que trabajan en Benidorm y la comarca de la Marina Baixa.',
    description:
      'Tanto si necesitas actualizar una segunda residencia como reformar un local o vivienda completa, revisamos tu caso para localizar un colaborador disponible.',
    highlights: [
      'Apartamentos turísticos, segunda residencia y viviendas',
      'Baños, cocinas, climatización e instalaciones',
      'Coordinación inicial clara desde el primer mensaje',
      'Presupuesto directo con la empresa ejecutora',
    ],
    image: IMAGES.bathroom,
    imageAlt: 'Baño contemporáneo reformado ideal para vivienda en Benidorm',
    defaultService: 'Reforma integral',
    defaultLocation: 'Benidorm',
  },
  {
    slug: '/reformas-las-rozas',
    kind: 'zona',
    shortLabel: 'Las Rozas',
    metaTitle: 'Reformas en Las Rozas | Reformatec',
    eyebrow: 'Zona noroeste de Madrid',
    title: 'Reformas en Las Rozas con atención cercana y organizada',
    subtitle:
      'Te ayudamos a contactar con empresas colaboradoras para reformas integrales, chalets, cocinas y baños en Las Rozas de Madrid.',
    description:
      'Indícanos el tipo de inmueble, superficie y fecha aproximada. Revisamos tu solicitud para presentarte opciones de profesionales acordes a tu zona.',
    highlights: [
      'Pisos, chalets y adosados en Las Rozas',
      'Cocinas, baños, pintura e instalaciones completas',
      'Seguimiento con referencia propia en nuestra web',
      'Sin coste inicial ni compromiso de contratación',
    ],
    image: IMAGES.hero,
    imageAlt: 'Salón contemporáneo de vivienda unifamiliar reformada en Las Rozas',
    defaultService: 'Reforma integral',
    defaultLocation: 'Las Rozas',
  },
  {
    slug: '/reformas-majadahonda',
    kind: 'zona',
    shortLabel: 'Majadahonda',
    metaTitle: 'Reformas en Majadahonda | Reformatec',
    eyebrow: 'Zona noroeste de Madrid',
    title: 'Reformas en Majadahonda adaptadas a tu vivienda o negocio',
    subtitle:
      'Encuentra empresas colaboradoras para renovar tu piso, cocina, baño o local comercial en Majadahonda.',
    description:
      'Envíanos los datos básicos de tu proyecto —y fotos si lo deseas— para que busquemos una empresa colaboradora adecuada en la zona noroeste de Madrid.',
    highlights: [
      'Reformas integrales y renovaciones parciales',
      'Especialistas por gremio e instalaciones',
      'Ahorro de tiempo en la búsqueda inicial',
      'Contrato y presupuesto directo con el colaborador',
    ],
    image: IMAGES.kitchen,
    imageAlt: 'Cocina moderna con isla reformada en vivienda de Majadahonda',
    defaultService: 'Cocina',
    defaultLocation: 'Majadahonda',
  },
  {
    slug: '/reformas-pozuelo-de-alarcon',
    kind: 'zona',
    shortLabel: 'Pozuelo de Alarcón',
    metaTitle: 'Reformas en Pozuelo de Alarcón | Reformatec',
    eyebrow: 'Zona noroeste de Madrid',
    title: 'Reformas en Pozuelo de Alarcón con profesionales especializados',
    subtitle:
      'Simplificamos el contacto con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Pozuelo de Alarcón.',
    description:
      'Describe qué quieres mejorar y revisaremos tu solicitud para localizar empresas colaboradoras capaces de valorar el proyecto con rigor.',
    highlights: [
      'Viviendas completas, chalets y estancias concretas',
      'Instalaciones eléctricas, fontanería, aerotermia y más',
      'Posibilidad de adjuntar planos o fotografías',
      'Presupuesto sin compromiso',
    ],
    image: IMAGES.commercial,
    imageAlt: 'Espacio interior contemporáneo reformado en Pozuelo de Alarcón',
    defaultService: 'Reforma integral',
    defaultLocation: 'Pozuelo de Alarcón',
  },
  {
    slug: '/reformas-valencia',
    kind: 'zona',
    shortLabel: 'Valencia',
    metaTitle: 'Reformas en Valencia | Reformatec',
    eyebrow: 'Comunidad Valenciana',
    title: 'Reformas en Valencia buscando el colaborador adecuado',
    subtitle:
      'Atendemos solicitudes de reformas integrales, cocinas, baños y locales en Valencia capital y provincia según disponibilidad de colaboradores.',
    description:
      'Indícanos tu ubicación exacta en Valencia, los metros aproximados y el tipo de trabajo para gestionar tu solicitud.',
    highlights: [
      'Valoración de proyectos en Valencia y área metropolitana',
      'Viviendas, cocinas, baños y locales comerciales',
      'Atención ágil por correo o WhatsApp',
      'Solicitud gratuita y sin compromiso',
    ],
    image: IMAGES.integral,
    imageAlt: 'Vivienda reformada luminosa ideal para Valencia',
    defaultService: 'Reforma integral',
    defaultLocation: 'Valencia',
  },
  {
    slug: '/reformas-malaga',
    kind: 'zona',
    shortLabel: 'Málaga',
    metaTitle: 'Reformas en Málaga | Reformatec',
    eyebrow: 'Provincia de Málaga',
    title: 'Reformas en Málaga con empresas colaboradoras especializadas',
    subtitle:
      'Conectamos tu solicitud con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Málaga capital y provincia.',
    description:
      'Cuéntanos el tipo de reforma, los metros aproximados y la zona de Málaga donde se encuentra tu vivienda o negocio. Revisamos tu caso para localizar profesionales adecuados.',
    highlights: [
      'Pisos, viviendas unifamiliares y locales en Málaga capital',
      'Reformas integrales, cocinas, baños e instalaciones',
      'Seguimiento claro con número de referencia propio',
      'Solicitud gratuita y presupuesto directo con la empresa ejecutora',
    ],
    image: IMAGES.integral,
    imageAlt: 'Vivienda luminosa reformada en Málaga',
    defaultService: 'Reforma integral',
    defaultLocation: 'Málaga',
  },
  {
    slug: '/reformas-marbella',
    kind: 'zona',
    shortLabel: 'Marbella',
    metaTitle: 'Reformas en Marbella | Reformatec',
    eyebrow: 'Costa del Sol · Málaga',
    title: 'Reformas en Marbella para viviendas, villas y locales comerciales',
    subtitle:
      'Te ayudamos a contactar con empresas colaboradoras especializadas en reformas integrales, cocinas, baños y exteriores en Marbella y alrededores.',
    description:
      'Ya sea una residencia habitual, una vivienda vacacional o un espacio comercial en Marbella, San Pedro Alcántara o Puerto Banús, organizamos el primer contacto sin llamadas masivas.',
    highlights: [
      'Apartamentos, villas y segundas residencias en Marbella',
      'Cocinas, baños, climatización e instalaciones completas',
      'Posibilidad de adjuntar planos o fotografías en la solicitud',
      'Contrato y garantía directos con la empresa colaboradora',
    ],
    image: IMAGES.hero,
    imageAlt: 'Salón contemporáneo reformado ideal para vivienda en Marbella',
    defaultService: 'Reforma integral',
    defaultLocation: 'Marbella',
  },
  {
    slug: '/reformas-mijas',
    kind: 'zona',
    shortLabel: 'Mijas',
    metaTitle: 'Reformas en Mijas | Reformatec',
    eyebrow: 'Costa del Sol · Málaga',
    title: 'Reformas en Mijas con atención cercana y presupuesto claro',
    subtitle:
      'Facilitamos el contacto con empresas colaboradoras para renovar tu vivienda, cocina, baño o local en Mijas Pueblo, Las Lagunas y La Cala de Mijas.',
    description:
      'Indícanos en qué núcleo de Mijas está el inmueble, la superficie aproximada y cuándo quieres empezar para buscar un colaborador disponible acorde a tu proyecto.',
    highlights: [
      'Cobertura en Mijas Pueblo, Las Lagunas y La Cala de Mijas',
      'Reformas integrales, renovaciones parciales e instalaciones',
      'Ahorro de tiempo en la búsqueda de profesionales disponibles',
      'Presupuesto sin compromiso con la empresa ejecutora',
    ],
    image: IMAGES.kitchen,
    imageAlt: 'Cocina luminosa reformada ideal para vivienda en Mijas',
    defaultService: 'Reforma integral',
    defaultLocation: 'Mijas',
  },
  {
    slug: '/reformas-integrales',
    kind: 'servicio',
    shortLabel: 'Reformas integrales',
    metaTitle: 'Reformas integrales | Reformatec',
    eyebrow: 'Servicio · Toda España',
    title: 'Reformas integrales planificadas con los profesionales adecuados',
    subtitle:
      'Te ayudamos a localizar empresas colaboradoras capaces de asumir la renovación completa de tu vivienda o local.',
    description:
      'Redistribución de espacios, instalaciones, revestimientos y acabados. Cuéntanos los metros aproximados, la ubicación y el estilo que buscas para orientarte desde el principio.',
    highlights: [
      'Disponible en Madrid, Alicante, Málaga y otras provincias según colaborador',
      'Acompañamiento inicial en la búsqueda de empresa',
      'Posibilidad de adjuntar plano o fotos en la solicitud',
      'Propuesta y contrato directo con la empresa ejecutora',
    ],
    image: IMAGES.integral,
    imageAlt: 'Ejemplo ilustrativo de reforma integral de vivienda',
    defaultService: 'Reforma integral',
    defaultLocation: '',
  },
  {
    slug: '/reformas-cocinas',
    kind: 'servicio',
    shortLabel: 'Cocinas',
    metaTitle: 'Reformas de cocinas | Reformatec',
    eyebrow: 'Servicio · Toda España',
    title: 'Reformas de cocinas modernas, funcionales y a tu medida',
    subtitle:
      'Conectamos tu solicitud con colaboradores especializados en mobiliario, distribución, encimeras e instalaciones de cocina.',
    description:
      'Indica si quieres renovar al completo la cocina, abrirla al salón o actualizar instalaciones y acabados. Buscamos profesionales que puedan prepararte una propuesta sin compromiso.',
    highlights: [
      'Renovación parcial o completa de cocina',
      'Redistribución e integración de instalaciones',
      'Enfoque práctico y sin compromiso inicial',
      'Atención en Madrid, Alicante, Málaga y otras provincias',
    ],
    image: IMAGES.kitchen,
    imageAlt: 'Ejemplo ilustrativo de reforma de cocina moderna',
    defaultService: 'Cocina',
    defaultLocation: '',
  },
  {
    slug: '/reformas-banos',
    kind: 'servicio',
    shortLabel: 'Baños',
    metaTitle: 'Reformas de baños | Reformatec',
    eyebrow: 'Servicio · Toda España',
    title: 'Reformas de baños cómodos, actuales y bien aprovechados',
    subtitle:
      'Encuentra profesionales para cambiar bañera por ducha, renovar fontanería, alicatados y sanitarios.',
    description:
      'Envíanos los metros aproximados de tu baño y qué te gustaría mejorar. Puedes añadir fotos para facilitar la primera valoración de la empresa colaboradora.',
    highlights: [
      'Cambio de bañera por plato de ducha y mampara',
      'Renovación de revestimientos, muebles y fontanería',
      'Búsqueda rápida de colaborador en tu zona',
      'Solicitud inicial gratuita',
    ],
    image: IMAGES.bathroom,
    imageAlt: 'Ejemplo ilustrativo de reforma de baño contemporáneo',
    defaultService: 'Baño',
    defaultLocation: '',
  },
  {
    slug: '/reformas-locales-comerciales',
    kind: 'servicio',
    shortLabel: 'Locales comerciales',
    metaTitle: 'Reformas de locales comerciales | Reformatec',
    eyebrow: 'Servicio · Toda España',
    title: 'Reformas y adecuación de locales comerciales y negocios',
    subtitle:
      'Te ponemos en contacto con empresas colaboradoras para adaptar tu local, oficina o espacio comercial.',
    description:
      'Indícanos la actividad prevista, ubicación, superficie aproximada y plazo objetivo para que podamos buscar profesionales ajustados al tipo de proyecto.',
    highlights: [
      'Adecuación de locales, tiendas y oficinas',
      'Albañilería, instalaciones, iluminación y acabados',
      'Cobertura principal en Madrid, Alicante y Málaga; valoramos toda España',
      'Presupuesto directo sin compromiso',
    ],
    image: IMAGES.commercial,
    imageAlt: 'Ejemplo ilustrativo de local comercial reformado',
    defaultService: 'Local comercial',
    defaultLocation: '',
  },
];

export interface RealProjectItem {
  id: string;
  title: string;
  location: string;
  category: string;
  summary: string;
  afterImage: string;
  afterAlt: string;
  beforeImage?: string;
  beforeAlt?: string;
}

// Añade aquí únicamente proyectos reales ejecutados por empresas colaboradoras.
// Mientras este array esté vacío, la galería pública no muestra obras ficticias.
export const REAL_PROJECTS: RealProjectItem[] = [];
