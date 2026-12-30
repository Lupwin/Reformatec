import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { CookieBanner } from './components/CookieBanner';
import { Header } from './components/Header';
import { LegalModal } from './components/LegalModal';
import { buildSeoLandingFaqs, SeoLandingView } from './components/SeoLandingView';
import { SiteFooter } from './components/SiteFooter';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useSiteConfig } from './components/SiteConfigProvider';
import { WhatsAppWidget } from './components/WhatsAppWidget';
import { GUIDE_ARTICLES } from './config/guides';
import { type LegalDocKey, type ServiceOption } from './config/site';
import { buildAllSeoLandingPages } from './services/siteConfigStore';
import { ContactPage } from './pages/ContactPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { captureLeadAttribution } from './utils/attribution';
import { applyPageSeo } from './utils/seo';

const LazyAdminPanel = lazy(() =>
  import('./components/AdminPanel').then((mod) => ({ default: mod.AdminPanel })),
);
const CalculatorPage = lazy(() =>
  import('./pages/CalculatorPage').then((mod) => ({ default: mod.CalculatorPage })),
);
const CollaboratorsPage = lazy(() =>
  import('./pages/CollaboratorsPage').then((mod) => ({ default: mod.CollaboratorsPage })),
);
const GuidesPage = lazy(() =>
  import('./pages/GuidesPage').then((mod) => ({ default: mod.GuidesPage })),
);
const HowItWorksPage = lazy(() =>
  import('./pages/HowItWorksPage').then((mod) => ({ default: mod.HowItWorksPage })),
);
const LegalPage = lazy(() =>
  import('./pages/LegalPage').then((mod) => ({ default: mod.LegalPage })),
);
const ServicesPage = lazy(() =>
  import('./pages/ServicesPage').then((mod) => ({ default: mod.ServicesPage })),
);
const ApprovalPage = lazy(() =>
  import('./pages/ApprovalPage').then((mod) => ({ default: mod.ApprovalPage })),
);
const PortalPage = lazy(() =>
  import('./pages/PortalPage').then((mod) => ({ default: mod.PortalPage })),
);
const StatusPage = lazy(() =>
  import('./pages/StatusPage').then((mod) => ({ default: mod.StatusPage })),
);
const ZonesPage = lazy(() =>
  import('./pages/ZonesPage').then((mod) => ({ default: mod.ZonesPage })),
);

const PAGE_SEO: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Reformatec | Reformas en Madrid, Alicante, Valencia, Málaga y toda España',
    description:
      'En Reformatec te conectamos con empresas especializadas para reformas integrales, cocinas, baños y locales en Madrid, Alicante, Valencia, Málaga y toda España.',
  },
  '/servicios': {
    title: 'Servicios de reforma | Reformatec',
    description:
      'Reformas integrales, cocinas, baños, locales comerciales e instalaciones. Encuentra empresas colaboradoras especializadas para tu proyecto.',
  },
  '/como-funciona': {
    title: 'Cómo funciona | Reformatec',
    description:
      'Descubre cómo Reformatec simplifica la búsqueda de empresas de reformas en 4 sencillos pasos, sin coste inicial ni compromiso.',
  },
  '/zonas': {
    title: 'Zonas de servicio | Reformatec',
    description:
      'Reformas en Madrid, Alcobendas, Colmenar Viejo, Tres Cantos, San Sebastián de los Reyes, Alicante y otras provincias de España.',
  },
  '/calculadora': {
    title: 'Calculadora orientativa de reforma | Reformatec',
    description:
      'Obtén un rango orientativo para tu reforma integral, cocina, baño o local comercial según superficie y nivel de acabados.',
  },
  '/contacto': {
    title: 'Solicitar presupuesto y contacto | Reformatec',
    description:
      'Envía los detalles de tu reforma con fotos o planos opcionales, o contacta directamente por WhatsApp o correo con Reformatec.',
  },
  '/colaboradores': {
    title: 'Empresas colaboradoras | Reformatec',
    description:
      '¿Tienes una empresa o eres profesional de reformas? Colabora con Reformatec para recibir proyectos en tu zona y especialidad.',
  },
  '/guias': {
    title: 'Guías prácticas de reforma | Reformatec',
    description:
      'Consejos claros para comparar presupuestos, revisar permisos básicos, planificar cocinas o baños y evitar imprevistos en tu reforma.',
  },
  '/estado': {
    title: 'Consultar estado de solicitud | Reformatec',
    description:
      'Consulta en qué fase se encuentra tu solicitud de reforma en Reformatec introduciendo tu número de referencia.',
  },
  '/aviso-legal': {
    title: 'Aviso Legal | Reformatec',
    description:
      'Información legal y condiciones de uso de Reformatec, servicio de intermediación comercial para proyectos de reformas.',
  },
  '/privacidad': {
    title: 'Política de Privacidad | Reformatec',
    description:
      'Información sobre el tratamiento de datos personales, encargados, conservación y derechos RGPD en Reformatec.',
  },
  '/cookies': {
    title: 'Política de Cookies | Reformatec',
    description:
      'Información clara sobre el uso actual de cookies y almacenamiento técnico local en Reformatec.',
  },
  '/aprobar': {
    title: 'Aprobación online | Reformatec',
    description: 'Revisión y firma online de documentos y encuestas de satisfacción.',
  },
  '/portal': {
    title: 'Portal de colaboradores | Reformatec',
    description: 'Acceso privado para empresas colaboradoras de Reformatec.',
  },
};

const LEGAL_ROUTE_MAP: Record<string, LegalDocKey> = {
  '/aviso-legal': 'aviso-legal',
  '/privacidad': 'privacidad',
  '/cookies': 'cookies',
};

function normalizePath(rawPath: string): string {
  const cleaned = rawPath.replace(/\/+$/, '');
  return cleaned || '/';
}

export default function App() {
  const { config: siteConfig } = useSiteConfig();
  const [selectedService, setSelectedService] = useState<ServiceOption>('Reforma integral');
  const [locationPrefill, setLocationPrefill] = useState('');
  const [descriptionPrefill, setDescriptionPrefill] = useState('');
  const [budgetPrefill, setBudgetPrefill] = useState<string | undefined>(undefined);
  const [surfaceM2Prefill, setSurfaceM2Prefill] = useState<string | undefined>(undefined);
  const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKey | null>(null);
  const [showAdmin, setShowAdmin] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.location.hash === '#admin' || normalizePath(window.location.pathname) === '/admin';
  });
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizePath(window.location.pathname) : '/',
  );

  useEffect(() => {
    captureLeadAttribution();
    const syncState = () => {
      const nextPath = normalizePath(window.location.pathname);
      setPathname(nextPath);
      setShowAdmin(window.location.hash === '#admin' || nextPath === '/admin');
    };
    window.addEventListener('hashchange', syncState);
    window.addEventListener('popstate', syncState);
    return () => {
      window.removeEventListener('hashchange', syncState);
      window.removeEventListener('popstate', syncState);
    };
  }, []);

  const allSeoPages = useMemo(
    () => buildAllSeoLandingPages(siteConfig.serviceZones, siteConfig.brandName),
    [siteConfig.serviceZones, siteConfig.brandName],
  );
  const activeSeoPage = allSeoPages.find((item) => item.slug === pathname);
  const activeGuideArticle = GUIDE_ARTICLES.find((item) => item.slug === pathname);
  const activeLegalRoute = LEGAL_ROUTE_MAP[pathname];
  const isKnownRoute = Boolean(activeSeoPage || activeGuideArticle || PAGE_SEO[pathname]);

  useEffect(() => {
    const brand = siteConfig.brandName;
    const withBrand = (text: string) =>
      brand === 'Reformatec' ? text : text.replace(/Reformatec/g, brand);
    if (showAdmin) {
      applyPageSeo({
        title: `Panel de gestión | ${brand}`,
        description: `Acceso privado de administración de ${brand}.`,
        path: '/',
        noindex: true,
      });
      return;
    }
    if (activeSeoPage) {
      const parentName = activeSeoPage.kind === 'zona' ? 'Zonas' : 'Servicios';
      const parentPath = activeSeoPage.kind === 'zona' ? '/zonas' : '/servicios';
      applyPageSeo({
        title: withBrand(activeSeoPage.metaTitle),
        description: withBrand(activeSeoPage.subtitle),
        path: activeSeoPage.slug,
        breadcrumbs: [
          { name: 'Inicio', path: '/' },
          { name: parentName, path: parentPath },
          { name: activeSeoPage.shortLabel, path: activeSeoPage.slug },
        ],
        faqs: buildSeoLandingFaqs(activeSeoPage, brand, siteConfig.businessMode),
      });
      return;
    }
    if (activeGuideArticle) {
      applyPageSeo({
        title: `${activeGuideArticle.title} | ${brand}`,
        description: withBrand(activeGuideArticle.metaDescription),
        path: activeGuideArticle.slug,
        breadcrumbs: [
          { name: 'Inicio', path: '/' },
          { name: 'Guías prácticas', path: '/guias' },
          { name: activeGuideArticle.title, path: activeGuideArticle.slug },
        ],
        article: {
          headline: activeGuideArticle.title,
          description: withBrand(activeGuideArticle.metaDescription),
          section: activeGuideArticle.category,
        },
      });
      return;
    }
    const meta = PAGE_SEO[pathname];
    if (meta) {
      applyPageSeo({
        title: withBrand(meta.title),
        description: withBrand(meta.description),
        path: pathname,
        noindex: pathname === '/aprobar' || pathname === '/portal',
        breadcrumbs:
          pathname === '/'
            ? undefined
            : [
                { name: 'Inicio', path: '/' },
                { name: meta.title.split(' | ')[0], path: pathname },
              ],
      });
      return;
    }
    applyPageSeo({
      title: `Página no encontrada | ${brand}`,
      description: `La página solicitada no existe en ${brand}.`,
      path: pathname,
      noindex: true,
    });
  }, [
    pathname,
    activeSeoPage,
    activeGuideArticle,
    showAdmin,
    siteConfig.brandName,
    siteConfig.businessMode,
  ]);

  const navigate = (targetPath: string) => {
    const qIdx = targetPath.indexOf('?');
    const rawPathname = qIdx >= 0 ? targetPath.slice(0, qIdx) : targetPath;
    const rawSearch = qIdx >= 0 ? targetPath.slice(qIdx) : '';
    const clean = normalizePath(rawPathname);
    const fullUrl = `${clean}${rawSearch}`;
    if (
      window.location.pathname !== clean ||
      window.location.search !== rawSearch ||
      window.location.hash
    ) {
      window.history.pushState(null, '', fullUrl);
    }
    setShowAdmin(false);
    setPathname(clean);
    window.scrollTo({ top: 0 });
  };

  const closeAdmin = () => {
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (normalizePath(window.location.pathname) === '/admin') {
      window.history.replaceState(null, '', '/');
      setPathname('/');
    }
    setShowAdmin(false);
  };

  const handleRequestSpecialty = (service: ServiceOption, presetDescription: string) => {
    setSelectedService(service);
    setDescriptionPrefill(presetDescription);
    setBudgetPrefill(undefined);
    setSurfaceM2Prefill(undefined);
    navigate('/contacto');
  };

  const handleUseEstimate = (prefill: {
    service: ServiceOption;
    budget: string;
    surfaceM2: string;
    location?: string;
    description: string;
  }) => {
    setSelectedService(prefill.service);
    setBudgetPrefill(prefill.budget);
    setSurfaceM2Prefill(prefill.surfaceM2);
    if (prefill.location) {
      setLocationPrefill(prefill.location);
    }
    setDescriptionPrefill(prefill.description);
    navigate('/contacto?origen=calculadora');
  };

  const handleUnlistedZone = (zoneName?: string) => {
    setLocationPrefill(typeof zoneName === 'string' ? zoneName : '');
    navigate('/contacto');
  };

  if (showAdmin) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F5F6F7] text-sm font-medium text-[#14263D]">
            Cargando panel de gestión…
          </div>
        }
      >
        <LazyAdminPanel onClose={closeAdmin} />
      </Suspense>
    );
  }

  let pageContent;
  if (activeSeoPage) {
    pageContent = (
      <SeoLandingView
        page={activeSeoPage}
        onNavigate={navigate}
        onOpenPrivacy={() => setActiveLegalDoc('privacidad')}
      />
    );
  } else if (pathname === '/') {
    pageContent = <HomePage onNavigate={navigate} />;
  } else if (pathname === '/servicios') {
    pageContent = (
      <ServicesPage onNavigate={navigate} onRequestSpecialty={handleRequestSpecialty} />
    );
  } else if (pathname === '/como-funciona') {
    pageContent = <HowItWorksPage onNavigate={navigate} />;
  } else if (pathname === '/zonas') {
    pageContent = <ZonesPage onNavigate={navigate} onSelectUnlistedZone={handleUnlistedZone} />;
  } else if (pathname === '/calculadora') {
    pageContent = <CalculatorPage onNavigate={navigate} onUseEstimate={handleUseEstimate} />;
  } else if (pathname === '/contacto') {
    pageContent = (
      <ContactPage
        selectedService={selectedService}
        onServiceChange={setSelectedService}
        locationPrefill={locationPrefill}
        descriptionPrefill={descriptionPrefill}
        budgetPrefill={budgetPrefill}
        surfaceM2Prefill={surfaceM2Prefill}
        onNavigate={navigate}
        onOpenPrivacy={() => setActiveLegalDoc('privacidad')}
      />
    );
  } else if (activeGuideArticle) {
    pageContent = <GuidesPage article={activeGuideArticle} onNavigate={navigate} />;
  } else if (pathname === '/guias') {
    pageContent = <GuidesPage onNavigate={navigate} />;
  } else if (pathname === '/estado') {
    pageContent = <StatusPage onNavigate={navigate} />;
  } else if (pathname === '/aprobar') {
    pageContent = <ApprovalPage onNavigate={navigate} />;
  } else if (pathname === '/portal') {
    pageContent = <PortalPage onNavigate={navigate} />;
  } else if (pathname === '/colaboradores') {
    pageContent = (
      <CollaboratorsPage
        onNavigate={navigate}
        onOpenPrivacy={() => setActiveLegalDoc('privacidad')}
      />
    );
  } else if (activeLegalRoute) {
    pageContent = <LegalPage doc={activeLegalRoute} onNavigate={navigate} />;
  } else {
    pageContent = <NotFoundPage onNavigate={navigate} />;
  }

  const handleWhatsAppFormAction = () => {
    if (activeSeoPage) {
      document.getElementById('formulario-proyecto')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    navigate('/contacto');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#333333]">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#14263D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Saltar al contenido principal
      </a>

      <Header
        currentPath={isKnownRoute ? pathname : ''}
        onNavigate={navigate}
        onRequestQuote={() => navigate('/contacto')}
      />

      <main id="contenido-principal" className="flex flex-1 flex-col">
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center py-20 text-sm font-medium text-[#5a6470]">
              Cargando…
            </div>
          }
        >
          {pageContent}
        </Suspense>
      </main>

      <SiteFooter onNavigate={navigate} onOpenLegal={setActiveLegalDoc} />

      <WhatsAppWidget currentPath={pathname} onGoToForm={handleWhatsAppFormAction} />

      <LegalModal
        activeDoc={activeLegalDoc}
        onClose={() => setActiveLegalDoc(null)}
        onSelectDoc={setActiveLegalDoc}
      />

      <CookieBanner onOpenCookiesPolicy={() => setActiveLegalDoc('cookies')} />
      <OfflineIndicator />
    </div>
  );
}
