export const SITE_BASE_URL = 'https://www.reformatec.com';
export const DEFAULT_OG_IMAGE = `${SITE_BASE_URL}/assets/og-reformatec.jpg`;

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: string;
  ogType?: 'website' | 'article';
}

export const ROUTE_SEO_MAP: Record<string, RouteSeoMeta> = {
  '/': {
    title: 'Reformatec | Reformas en Madrid, Alicante, Valencia, Málaga y toda España',
    description:
      'En Reformatec te conectamos con empresas especializadas para reformas integrales, cocinas, baños y locales en Madrid, Alicante, Valencia, Málaga y toda España.',
    canonicalPath: '/',
  },
  '/servicios': {
    title: 'Servicios de reforma | Reformatec',
    description:
      'Reformas integrales, cocinas, baños, locales comerciales e instalaciones. Te conectamos con profesionales adecuados en tu zona.',
    canonicalPath: '/servicios',
  },
  '/como-funciona': {
    title: 'Cómo funciona Reformatec | Intermediación de reformas',
    description:
      'Descubre cómo te conectamos gratis y sin compromiso con empresas colaboradoras para valorar tu reforma paso a paso.',
    canonicalPath: '/como-funciona',
  },
  '/zonas': {
    title: 'Zonas donde trabajamos | Madrid, Alicante, Valencia, Málaga y España | Reformatec',
    description:
      'Actividad principal en Madrid, Alicante, Valencia y Málaga (Marbella y Mijas), atendiendo también proyectos de reforma en el resto de España.',
    canonicalPath: '/zonas',
  },
  '/calculadora': {
    title: 'Calculadora orientativa de reformas | Reformatec',
    description:
      'Calcula una horquilla orientativa de coste para tu reforma integral, cocina, baño o local según metros cuadrados, calidades e IVA.',
    canonicalPath: '/calculadora',
  },
  '/guias': {
    title: 'Guías prácticas de reforma | Reformatec',
    description:
      'Consejos claros sobre presupuestos, permisos municipales, plazos y preparación antes de iniciar una reforma en España.',
    canonicalPath: '/guias',
  },
  '/guias/como-comparar-presupuestos': {
    title: 'Cómo comparar presupuestos de reforma sin sorpresas | Reformatec',
    description:
      'Aprende a revisar partidas, calidades, plazos e IVA al comparar presupuestos de reforma para elegir con tranquilidad.',
    canonicalPath: '/guias/como-comparar-presupuestos',
    ogType: 'article',
  },
  '/guias/permisos-basicos-reforma': {
    title: 'Permisos básicos antes de iniciar una reforma en España | Reformatec',
    description:
      'Resumen claro sobre comunicación previa, licencia de obra, comunidad de vecinos y horarios antes de reformar tu vivienda o local.',
    canonicalPath: '/guias/permisos-basicos-reforma',
    ogType: 'article',
  },
  '/guias/preparar-cocina-o-bano': {
    title: 'Qué definir antes de pedir precio para una cocina o baño | Reformatec',
    description:
      'Checklist práctico de medidas, instalaciones y fotos para recibir una valoración más precisa al reformar tu cocina o baño.',
    canonicalPath: '/guias/preparar-cocina-o-bano',
    ogType: 'article',
  },
  '/guias/evitar-desviaciones-obra': {
    title: 'Cómo evitar desviaciones y extras en una obra | Reformatec',
    description:
      'Consejos prácticos para controlar mediciones, partidas y cambios durante la ejecución de una reforma.',
    canonicalPath: '/guias/evitar-desviaciones-obra',
    ogType: 'article',
  },
  '/guias/cuanto-cuesta-reforma-integral': {
    title: 'Cuánto cuesta una reforma integral en España | Reformatec',
    description:
      'Factores clave que determinan el precio por metro cuadrado de una reforma integral y cómo orientarte antes de pedir presupuesto.',
    canonicalPath: '/guias/cuanto-cuesta-reforma-integral',
    ogType: 'article',
  },
  '/guias/bano-sin-obras': {
    title: 'Renovar el baño sin obras grandes: opciones reales | Reformatec',
    description:
      'Alternativas prácticas para actualizar tu baño cuando buscas menos tiempo de ejecución e inversión.',
    canonicalPath: '/guias/bano-sin-obras',
    ogType: 'article',
  },
  '/guias/elegir-empresa-reformas': {
    title: 'Cómo elegir empresa de reformas con seguridad | Reformatec',
    description:
      'Qué comprobar antes de contratar a una empresa o autónomo de reformas: documentación, contrato, plazos y garantía.',
    canonicalPath: '/guias/elegir-empresa-reformas',
    ogType: 'article',
  },
  '/colaboradores': {
    title: 'Colabora con Reformatec | Empresas de reformas y gremios',
    description:
      '¿Tienes empresa de reformas o eres autónomo? Recibe oportunidades cualificadas en Madrid, Alicante, Valencia, Málaga y toda España sin cuotas fijas.',
    canonicalPath: '/colaboradores',
  },
  '/estado': {
    title: 'Consultar estado de solicitud | Reformatec',
    description:
      'Consulta en qué fase se encuentra tu solicitud de reforma introduciendo tu referencia RF-YYYY-NNNN.',
    canonicalPath: '/estado',
    robots: 'noindex, follow',
  },
  '/contacto': {
    title: 'Solicitar presupuesto de reforma | Reformatec',
    description:
      'Cuéntanos qué reforma necesitas en menos de 2 minutos. Servicio inicial gratuito y sin compromiso en toda España.',
    canonicalPath: '/contacto',
  },
  '/aviso-legal': {
    title: 'Aviso Legal | Reformatec',
    description:
      'Información legal y condiciones de uso de Reformatec, servicio de intermediación comercial para proyectos de reformas.',
    canonicalPath: '/aviso-legal',
  },
  '/privacidad': {
    title: 'Política de Privacidad | Reformatec',
    description:
      'Información sobre el tratamiento de datos personales, base jurídica, conservación y derechos RGPD en Reformatec.',
    canonicalPath: '/privacidad',
  },
  '/cookies': {
    title: 'Política de Cookies | Reformatec',
    description:
      'Información clara sobre el uso actual de cookies y almacenamiento técnico en Reformatec.',
    canonicalPath: '/cookies',
  },
  '/reformas-madrid': {
    title: 'Reformas en Madrid | Reformatec',
    description:
      'Te ayudamos a contactar con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Madrid capital y alrededores.',
    canonicalPath: '/reformas-madrid',
  },
  '/reformas-alcobendas': {
    title: 'Reformas en Alcobendas | Reformatec',
    description:
      'Facilitamos el contacto con empresas colaboradoras especializadas para viviendas, chalets y locales en Alcobendas.',
    canonicalPath: '/reformas-alcobendas',
  },
  '/reformas-colmenar-viejo': {
    title: 'Reformas en Colmenar Viejo | Reformatec',
    description:
      'Conectamos tu solicitud con empresas colaboradoras que trabajan en Colmenar Viejo y municipios cercanos.',
    canonicalPath: '/reformas-colmenar-viejo',
  },
  '/reformas-tres-cantos': {
    title: 'Reformas en Tres Cantos | Reformatec',
    description:
      'Encuentra empresas colaboradoras para modernizar pisos, cocinas, baños o espacios comerciales en Tres Cantos.',
    canonicalPath: '/reformas-tres-cantos',
  },
  '/reformas-san-sebastian-de-los-reyes': {
    title: 'Reformas en San Sebastián de los Reyes | Reformatec',
    description:
      'Te ayudamos a dar el primer paso para renovar tu piso, cocina, baño o local en San Sebastián de los Reyes.',
    canonicalPath: '/reformas-san-sebastian-de-los-reyes',
  },
  '/reformas-las-rozas': {
    title: 'Reformas en Las Rozas | Reformatec',
    description:
      'Te ayudamos a contactar con empresas colaboradoras para reformas integrales, chalets, cocinas y baños en Las Rozas de Madrid.',
    canonicalPath: '/reformas-las-rozas',
  },
  '/reformas-majadahonda': {
    title: 'Reformas en Majadahonda | Reformatec',
    description:
      'Encuentra empresas colaboradoras para renovar tu piso, cocina, baño o local comercial en Majadahonda.',
    canonicalPath: '/reformas-majadahonda',
  },
  '/reformas-pozuelo-de-alarcon': {
    title: 'Reformas en Pozuelo de Alarcón | Reformatec',
    description:
      'Simplificamos el contacto con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Pozuelo de Alarcón.',
    canonicalPath: '/reformas-pozuelo-de-alarcon',
  },
  '/reformas-alicante': {
    title: 'Reformas en Alicante | Reformatec',
    description:
      'Atendemos solicitudes de reformas integrales, cocinas, baños y locales comerciales en Alicante ciudad y provincia.',
    canonicalPath: '/reformas-alicante',
  },
  '/reformas-elche': {
    title: 'Reformas en Elche | Reformatec',
    description:
      'Facilitamos el contacto con empresas de reformas integrales, cocinas, baños y locales en Elche y alrededores.',
    canonicalPath: '/reformas-elche',
  },
  '/reformas-benidorm': {
    title: 'Reformas en Benidorm | Reformatec',
    description:
      'Conectamos tu solicitud con empresas colaboradoras que trabajan en Benidorm y la comarca de la Marina Baixa.',
    canonicalPath: '/reformas-benidorm',
  },
  '/reformas-valencia': {
    title: 'Reformas en Valencia | Reformatec',
    description:
      'Atendemos solicitudes de reformas integrales, cocinas, baños y locales en Valencia capital y provincia según disponibilidad.',
    canonicalPath: '/reformas-valencia',
  },
  '/reformas-malaga': {
    title: 'Reformas en Málaga | Reformatec',
    description:
      'Conectamos tu solicitud con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Málaga capital y provincia.',
    canonicalPath: '/reformas-malaga',
  },
  '/reformas-marbella': {
    title: 'Reformas en Marbella | Reformatec',
    description:
      'Te ayudamos a contactar con empresas colaboradoras especializadas en reformas integrales, villas, cocinas, baños y locales en Marbella.',
    canonicalPath: '/reformas-marbella',
  },
  '/reformas-mijas': {
    title: 'Reformas en Mijas | Reformatec',
    description:
      'Facilitamos el contacto con empresas colaboradoras para reformas integrales, cocinas, baños y locales en Mijas Pueblo, Las Lagunas y La Cala.',
    canonicalPath: '/reformas-mijas',
  },
  '/reformas-integrales': {
    title: 'Reformas integrales | Reformatec',
    description:
      'Te ayudamos a localizar empresas colaboradoras capaces de asumir la renovación completa de tu vivienda o local.',
    canonicalPath: '/reformas-integrales',
  },
  '/reformas-cocinas': {
    title: 'Reformas de cocinas | Reformatec',
    description:
      'Conectamos tu solicitud con colaboradores especializados en mobiliario, distribución, encimeras e instalaciones de cocina.',
    canonicalPath: '/reformas-cocinas',
  },
  '/reformas-banos': {
    title: 'Reformas de baños | Reformatec',
    description:
      'Encuentra profesionales para cambiar bañera por ducha, renovar fontanería, alicatados y sanitarios.',
    canonicalPath: '/reformas-banos',
  },
  '/reformas-locales-comerciales': {
    title: 'Reformas de locales comerciales | Reformatec',
    description:
      'Te ponemos en contacto con empresas colaboradoras para adaptar tu local, oficina o espacio comercial.',
    canonicalPath: '/reformas-locales-comerciales',
  },
};

export const PUBLIC_PRERENDER_ROUTES = Object.keys(ROUTE_SEO_MAP).filter((p) => p !== '/');

export function getIndexableSitemapRoutes(): string[] {
  return Object.entries(ROUTE_SEO_MAP)
    .filter(([, meta]) => !(meta.robots || '').toLowerCase().includes('noindex'))
    .map(([routePath]) => routePath);
}

function getRouteSitemapMeta(routePath: string): { changefreq: string; priority: string } {
  if (routePath === '/') return { changefreq: 'weekly', priority: '1.0' };
  if (
    routePath === '/servicios' ||
    routePath === '/zonas' ||
    routePath === '/contacto' ||
    routePath === '/reformas-madrid' ||
    routePath === '/reformas-alicante' ||
    routePath === '/reformas-malaga' ||
    routePath === '/reformas-integrales'
  ) {
    return { changefreq: 'monthly', priority: '0.9' };
  }
  if (routePath === '/aviso-legal' || routePath === '/privacidad' || routePath === '/cookies') {
    return { changefreq: 'yearly', priority: '0.3' };
  }
  if (routePath.startsWith('/guias/') || routePath === '/colaboradores') {
    return { changefreq: 'monthly', priority: '0.7' };
  }
  return { changefreq: 'monthly', priority: '0.8' };
}

export function buildSitemapXml(lastmod = '2026-12-30'): string {
  const routes = getIndexableSitemapRoutes();
  const lines = routes.map((routePath) => {
    const { changefreq, priority } = getRouteSitemapMeta(routePath);
    const loc = `${SITE_BASE_URL}${routePath}`;
    return [
      '  <url>',
      `    <loc>${loc}</loc>`,
      `    <lastmod>${lastmod}</lastmod>`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      '  </url>',
    ].join('\n');
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join('\n')}\n</urlset>\n`;
}

function normalizeRoutePath(rawPath: string): string {
  const clean = rawPath.split('?')[0].split('#')[0] || '/';
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function resolveRouteSeo(rawPath: string): RouteSeoMeta | null {
  const path = normalizeRoutePath(rawPath);
  if (path === '/admin') {
    return {
      title: 'Panel de gestión | Reformatec',
      description: 'Acceso privado de administración.',
      canonicalPath: '/admin',
      robots: 'noindex, nofollow',
    };
  }
  if (path === '/aprobar') {
    return {
      title: 'Revisión y firma de documento | Reformatec',
      description: 'Enlace privado de revisión y firma.',
      canonicalPath: '/aprobar',
      robots: 'noindex, nofollow',
    };
  }
  if (path === '/portal') {
    return {
      title: 'Portal de colaboradores | Reformatec',
      description: 'Acceso privado para empresas colaboradoras.',
      canonicalPath: '/portal',
      robots: 'noindex, nofollow',
    };
  }
  return ROUTE_SEO_MAP[path] || null;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function injectSeoMeta(html: string, rawPath: string): string {
  const meta = resolveRouteSeo(rawPath);
  if (!meta) return html;

  const url = `${SITE_BASE_URL}${meta.canonicalPath}`;
  const title = escapeHtmlAttr(meta.title);
  const desc = escapeHtmlAttr(meta.description);
  const robots = escapeHtmlAttr(meta.robots || 'index, follow');
  const ogType = escapeHtmlAttr(meta.ogType || 'website');

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${desc}" />`,
    )
    .replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="robots" content="${robots}" />`,
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(url)}" />`,
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${ogType}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${desc}" />`,
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${escapeHtmlAttr(url)}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${desc}" />`,
    );
}
