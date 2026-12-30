import {
  ArrowRight,
  BookOpen,
  Building2,
  Calculator,
  Clock,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { type MouseEvent } from 'react';
import { CtaBanner } from '../components/CtaBanner';
import { RealProjectsSection } from '../components/RealProjectsSection';
import { SafeImage } from '../components/SafeImage';
import { GUIDE_ARTICLES } from '../config/guides';
import { COLLAB_TRUST_CRITERIA, IMAGES, MAIN_SERVICES } from '../config/site';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { isCatchAllZone, resolveZonePageSlug } from '../services/siteConfigStore';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const { config: siteConfig } = useSiteConfig();
  const heroBullets = siteConfig.heroBullets
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const areaLabel = siteConfig.serviceArea.trim() || 'Madrid, Alicante, Málaga y otras provincias';
  const madridZones = siteConfig.serviceZones.filter((z) => z.region === 'madrid');
  const levanteZones = siteConfig.serviceZones.filter((z) => z.region === 'levante');
  const malagaZones = siteConfig.serviceZones.filter((z) => z.region === 'malaga');
  const otherCustomZones = siteConfig.serviceZones.filter(
    (z) => z.region === 'otros' && !isCatchAllZone(z),
  );
  const featuredGuides = GUIDE_ARTICLES.slice(0, 3);

  return (
    <>
      {/* 1. HERO PRINCIPAL */}
      <section className="relative flex min-h-[580px] w-full items-end overflow-hidden bg-[#14263D] lg:min-h-[650px]">
        <img
          src={IMAGES.hero}
          alt="Salón contemporáneo reformado con vigas de madera, iluminación cálida y terraza al atardecer"
          loading="eager"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0e1b2c]/92 via-[#14263D]/72 to-[#14263D]/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0e1b2c]/80 via-transparent to-[#0e1b2c]/25"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1280px] px-5 pb-14 pt-28 sm:px-8 sm:pb-16 lg:px-10 lg:pb-20">
          <div className="max-w-2xl">
            <div className="mb-5 h-[2px] w-12 bg-[#C69A57]" aria-hidden="true" />
            <h1 className="text-[clamp(2.25rem,4.4vw,3.75rem)] font-bold leading-[1.08] tracking-[-0.02em] text-white">
              {siteConfig.heroTitle}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-white/90 sm:text-lg">
              {siteConfig.heroSubtitle}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <button
                type="button"
                onClick={() => onNavigate('/contacto')}
                className="inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap bg-[#C69A57] px-7 py-3.5 text-sm font-semibold text-[#0e1b2c] transition-colors duration-150 hover:bg-[#d4ab6b]"
              >
                {siteConfig.heroPrimaryCta}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {siteConfig.showCalculator && (
                <button
                  type="button"
                  onClick={() => onNavigate('/calculadora')}
                  className="inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap border border-white/45 bg-[#14263D]/35 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition-colors duration-150 hover:border-white hover:bg-white/15"
                >
                  <Calculator className="h-4 w-4 text-[#C69A57]" aria-hidden="true" />
                  {siteConfig.heroSecondaryCta}
                </button>
              )}
            </div>

            {heroBullets.length > 0 && (
              <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/20 pt-5 text-sm font-medium text-white/90">
                {heroBullets.map((item, idx) => (
                  <span key={`${item}-${idx}`} className="inline-flex items-center gap-4">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[#C69A57]">
                        ·
                      </span>
                    )}
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <span className="pointer-events-none absolute bottom-3 right-4 z-10 bg-[#0e1b2c]/70 px-2.5 py-1 text-[11px] font-medium text-white/85 backdrop-blur-xs">
          Imagen ilustrativa
        </span>
      </section>

      {/* 2. PRESENTACIÓN BREVE */}
      <section className="bg-white py-20 lg:py-24">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-16 lg:px-10">
          <div className="lg:col-span-5">
            {siteConfig.homeIntroEyebrow && (
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                {siteConfig.homeIntroEyebrow}
              </p>
            )}
            <h2 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D] sm:text-[2.25rem]">
              {siteConfig.homeIntroTitle}
            </h2>
            <div className="mt-7">
              <a
                href="/como-funciona"
                onClick={(e) => handleLinkClick(e, '/como-funciona')}
                className="inline-flex min-h-[46px] items-center gap-2 border border-[#14263D] px-6 py-2.5 text-sm font-semibold text-[#14263D] transition-colors duration-150 hover:bg-[#14263D] hover:text-white"
              >
                Ver cómo funciona
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="space-y-4 text-base leading-[1.7] text-[#333333] lg:col-span-7 lg:border-l lg:border-[#14263D]/10 lg:pl-12">
            <p>{siteConfig.homeIntroBody}</p>
            {siteConfig.homeIntroNote && (
              <p className="text-sm text-[#5a6470]">{siteConfig.homeIntroNote}</p>
            )}
          </div>
        </div>
      </section>

      {/* 3. ACCESO A SERVICIOS (ENLACES A CADA PÁGINA) */}
      <section className="border-t border-[#14263D]/8 bg-[#F5F6F7] py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Nuestros servicios
              </p>
              <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D] sm:text-[2.25rem]">
                Elige el tipo de reforma que necesitas
              </h2>
            </div>
            <a
              href="/servicios"
              onClick={(e) => handleLinkClick(e, '/servicios')}
              className="inline-flex shrink-0 items-center gap-1.5 border-b border-[#14263D] pb-1 text-sm font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:text-[#005AA7]"
            >
              Ver todos los servicios
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {MAIN_SERVICES.map((service) => (
              <a
                key={service.id}
                href={service.slug}
                onClick={(e) => handleLinkClick(e, service.slug)}
                className="group flex flex-col border border-[#14263D]/10 bg-white transition-colors duration-200 hover:border-[#C69A57]"
              >
                <div className="overflow-hidden">
                  <SafeImage
                    src={service.image}
                    alt={service.imageAlt}
                    containerClassName="aspect-[16/11] w-full"
                    className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    showIllustrativeLabel
                  />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <span className="tabular-nums text-xs font-semibold text-[#a67c3c]">
                    {service.index}.
                  </span>
                  <h3 className="mt-1.5 text-lg font-bold text-[#14263D] group-hover:text-[#005AA7]">
                    {service.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">
                    {service.description}
                  </p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-xs font-semibold text-[#14263D] group-hover:text-[#005AA7]">
                    Ver detalles
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* 4. ACCESO A ZONAS (ENLACES A CADA PÁGINA DE ZONA) */}
      <section className="bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Zonas de servicio
              </p>
              <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D] sm:text-[2.25rem]">
                Selecciona tu zona
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5a6470] sm:text-base">
                Zonas de actuación: {areaLabel}.
              </p>
            </div>
            <a
              href="/zonas"
              onClick={(e) => handleLinkClick(e, '/zonas')}
              className="inline-flex shrink-0 items-center gap-1.5 border-b border-[#14263D] pb-1 text-sm font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:text-[#005AA7]"
            >
              Ver todas las zonas
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-10 space-y-10">
            {madridZones.length > 0 && (
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-[#a67c3c]">
                  Comunidad de Madrid
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {madridZones.map((zone) => {
                    const target = resolveZonePageSlug(zone) || '/contacto';
                    return (
                      <a
                        key={zone.id}
                        href={target}
                        onClick={(e) => handleLinkClick(e, target)}
                        className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-5 py-4 transition-colors hover:border-[#C69A57] hover:bg-white"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#14263D] group-hover:text-[#005AA7]">
                            {zone.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5a6470]">
                            {zone.note || 'Consultar disponibilidad'}
                          </p>
                        </div>
                        <MapPin className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {levanteZones.length > 0 && (
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-[#a67c3c]">
                  Comunidad Valenciana
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {levanteZones.map((zone) => {
                    const target = resolveZonePageSlug(zone) || '/contacto';
                    return (
                      <a
                        key={zone.id}
                        href={target}
                        onClick={(e) => handleLinkClick(e, target)}
                        className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-5 py-4 transition-colors hover:border-[#C69A57] hover:bg-white"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#14263D] group-hover:text-[#005AA7]">
                            {zone.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5a6470]">
                            {zone.note || 'Consultar disponibilidad'}
                          </p>
                        </div>
                        <MapPin className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {malagaZones.length > 0 && (
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-[#a67c3c]">
                  Provincia de Málaga
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {malagaZones.map((zone) => {
                    const target = resolveZonePageSlug(zone) || '/contacto';
                    return (
                      <a
                        key={zone.id}
                        href={target}
                        onClick={(e) => handleLinkClick(e, target)}
                        className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-5 py-4 transition-colors hover:border-[#C69A57] hover:bg-white"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#14263D] group-hover:text-[#005AA7]">
                            {zone.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5a6470]">
                            {zone.note || 'Consultar disponibilidad'}
                          </p>
                        </div>
                        <MapPin className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}

            {otherCustomZones.length > 0 && (
              <div>
                <h3 className="text-sm font-bold uppercase tracking-wide text-[#a67c3c]">
                  Otras zonas destacadas
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {otherCustomZones.map((zone) => {
                    const target = resolveZonePageSlug(zone) || '/contacto';
                    return (
                      <a
                        key={zone.id}
                        href={target}
                        onClick={(e) => handleLinkClick(e, target)}
                        className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-5 py-4 transition-colors hover:border-[#C69A57] hover:bg-white"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#14263D] group-hover:text-[#005AA7]">
                            {zone.name}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5a6470]">
                            {zone.note || 'Consultar disponibilidad'}
                          </p>
                        </div>
                        <MapPin className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 4b. CRITERIOS DE SELECCIÓN HONESTOS */}
      <section className="border-t border-[#14263D]/8 bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
              {siteConfig.businessMode === 'ejecucion_directa'
                ? 'Nuestra forma de trabajar'
                : 'Criterios de intermediación'}
            </p>
            <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D]">
              {siteConfig.businessMode === 'ejecucion_directa'
                ? 'Qué cuidamos en cada proyecto de reforma'
                : 'Qué cuidamos al conectarte con un colaborador'}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5a6470] sm:text-base">
              {siteConfig.businessMode === 'ejecucion_directa'
                ? 'Trabajamos con presupuestos claros por escrito, materiales acordados y comunicación directa durante toda la obra.'
                : 'Preferimos trabajar con pocos profesionales adecuados antes que compartir tu teléfono de forma masiva.'}
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {COLLAB_TRUST_CRITERIA.map((item) => (
              <div
                key={item.title}
                className="border border-[#14263D]/10 border-t-2 border-t-[#C69A57] bg-white p-6"
              >
                <ShieldCheck className="h-5 w-5 text-[#a67c3c]" aria-hidden="true" />
                <h3 className="mt-3.5 text-base font-bold text-[#14263D]">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#5a6470] sm:text-sm">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <RealProjectsSection />

      {/* 5. GUÍAS PRÁCTICAS + CONSULTA DE ESTADO */}
      <section className="border-t border-[#14263D]/8 bg-[#F5F6F7] py-20 lg:py-24">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Guías prácticas
              </p>
              <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D] sm:text-[2.25rem]">
                Consejos claros antes de reformar
              </h2>
            </div>
            <a
              href="/guias"
              onClick={(e) => handleLinkClick(e, '/guias')}
              className="inline-flex shrink-0 items-center gap-1.5 border-b border-[#14263D] pb-1 text-sm font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:text-[#005AA7]"
            >
              Ver todas las guías ({GUIDE_ARTICLES.length})
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {featuredGuides.map((guide) => (
              <a
                key={guide.slug}
                href={guide.slug}
                onClick={(e) => handleLinkClick(e, guide.slug)}
                className="group flex flex-col justify-between border border-[#14263D]/12 border-t-2 border-t-[#C69A57] bg-white p-6 transition-colors hover:border-[#C69A57]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5a6470]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#a67c3c]">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {guide.category}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {guide.readTime}
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold leading-snug text-[#14263D] transition-colors group-hover:text-[#005AA7]">
                    {guide.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#5a6470]">{guide.excerpt}</p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#14263D] group-hover:text-[#005AA7]">
                  Leer guía
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#a67c3c] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </a>
            ))}
          </div>

          {siteConfig.showStatusLookup && (
            <div className="mt-10 flex flex-col items-start justify-between gap-4 border border-[#14263D]/12 bg-white px-6 py-5 sm:flex-row sm:items-center sm:px-7">
              <div className="flex items-start gap-3">
                <Search className="mt-0.5 h-5 w-5 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-[#14263D]">
                    ¿Ya enviaste tu solicitud de presupuesto?
                  </p>
                  <p className="mt-0.5 text-xs text-[#5a6470]">
                    Consulta el estado actual de tu proyecto introduciendo tu referencia (ej.
                    RF-2026-0001).
                  </p>
                </div>
              </div>
              <a
                href="/estado"
                onClick={(e) => handleLinkClick(e, '/estado')}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-2 border border-[#14263D] bg-white px-5 py-2 text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#14263D] hover:text-white"
              >
                Consultar estado
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </section>

      {/* 6. CAPTACIÓN DE COLABORADORES */}
      {siteConfig.showCollaborators && (
        <section className="border-t border-[#14263D]/10 bg-white py-14 lg:py-16">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <div className="flex flex-col items-start justify-between gap-6 border border-[#14263D]/12 border-l-4 border-l-[#C69A57] bg-[#F5F6F7]/70 p-7 sm:p-9 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4">
                <div className="hidden shrink-0 bg-[#14263D] p-3 text-[#C69A57] sm:block">
                  <Building2 className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                    Para empresas y autónomos de reformas
                  </p>
                  <h2 className="mt-1.5 text-2xl font-bold leading-tight text-[#14263D]">
                    ¿Tienes una empresa de reformas? Colabora con nosotros
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">
                    Recibe solicitudes filtradas por zona, metros y presupuesto. Sin cuotas fijas ni
                    pago por clic: decides tú qué proyectos encajan con tu equipo. Además, si quieres
                    dar visibilidad a tus trabajos reales, puedes enviarnos fotos de antes y después.
                  </p>
                </div>
              </div>
              <a
                href="/colaboradores"
                onClick={(e) => handleLinkClick(e, '/colaboradores')}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
              >
                Quiero recibir proyectos
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      )}

      <CtaBanner onAction={() => onNavigate('/contacto')} />
    </>
  );
}
