import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Instagram,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import {
  type SeoLandingPage,
  type ServiceOption,
  SITE_CONFIG,
} from '../config/site';
import { buildAllSeoLandingPages } from '../services/siteConfigStore';
import { LeadForm } from './LeadForm';
import { SafeImage } from './SafeImage';
import { useSiteConfig } from './SiteConfigProvider';

import { type BusinessMode } from '../services/siteConfigStore';

export function buildSeoLandingFaqs(
  page: SeoLandingPage,
  brandName: string = SITE_CONFIG.brandName,
  businessMode: BusinessMode = 'intermediacion',
) {
  const isDirect = businessMode === 'ejecucion_directa';
  if (page.kind === 'zona') {
    return [
      {
        question: `¿${brandName} realiza directamente reformas en ${page.shortLabel}?`,
        answer: isDirect
          ? `Sí. En ${brandName} preparamos presupuestos detallados y ejecutamos proyectos de reforma en ${page.shortLabel} y alrededores con nuestro equipo y profesionales coordinados.`
          : `No. En ${brandName} facilitamos el contacto con empresas colaboradoras que trabajan en ${page.shortLabel} y alrededores. Los presupuestos, contratos y la ejecución corresponden siempre a la empresa contratada.`,
      },
      {
        question: `¿Tiene algún coste pedir presupuesto para una reforma en ${page.shortLabel}?`,
        answer:
          'No. Enviar tu solicitud inicial (con fotos o plano opcional) es gratuito y no te obliga a contratar.',
      },
      {
        question: `¿Qué tipos de proyectos atendéis en ${page.shortLabel}?`,
        answer: isDirect
          ? `Atendemos reformas integrales, cocinas, baños, locales comerciales e instalaciones (electricidad, fontanería, pintura, tarimas, ventanas o climatización) en ${page.shortLabel}.`
          : `Gestionamos solicitudes de reformas integrales, cocinas, baños, locales comerciales e instalaciones (electricidad, fontanería, pintura, tarimas, ventanas o climatización) según disponibilidad de colaboradores en ${page.shortLabel}.`,
      },
    ];
  }
  return [
    {
      question: `¿Cuánto puede costar un proyecto de ${page.shortLabel.toLowerCase()}?`,
      answer:
        'Depende de los metros cuadrados, el estado actual y las calidades elegidas. Puedes usar nuestra calculadora orientativa gratuita antes de solicitar una valoración real de una empresa colaboradora.',
    },
    {
      question: `¿Puedo adjuntar fotos o planos para valorar ${page.shortLabel.toLowerCase()}?`,
      answer:
        'Sí. El formulario te permite adjuntar hasta 3 imágenes o planos en PDF para agilizar la primera revisión del proyecto.',
    },
    {
      question: '¿Estoy obligado a aceptar el presupuesto?',
      answer:
        'No. Recibes la propuesta directamente de la empresa colaboradora y decides libremente si deseas seguir adelante.',
    },
  ];
}

interface SeoLandingViewProps {
  page: SeoLandingPage;
  onNavigate: (path: string) => void;
  onOpenPrivacy: () => void;
}

export function SeoLandingView({ page, onNavigate, onOpenPrivacy }: SeoLandingViewProps) {
  const { config: siteConfig } = useSiteConfig();
  const [selectedService, setSelectedService] = useState<ServiceOption>(page.defaultService);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const allSeoPages = useMemo(
    () => buildAllSeoLandingPages(siteConfig.serviceZones, siteConfig.brandName),
    [siteConfig.serviceZones, siteConfig.brandName],
  );
  const localFaqs = buildSeoLandingFaqs(page, siteConfig.brandName, siteConfig.businessMode);

  useEffect(() => {
    setSelectedService(page.defaultService);
    setOpenFaq(0);
  }, [page]);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const parentLabel = page.kind === 'zona' ? 'Zonas' : 'Servicios';
  const parentPath = page.kind === 'zona' ? '/zonas' : '/servicios';
  const relatedSameKind = allSeoPages.filter(
    (item) => item.kind === page.kind && item.slug !== page.slug,
  );
  const relatedOtherKind = allSeoPages.filter((item) => item.kind !== page.kind);

  return (
    <>
      <section className="relative overflow-hidden bg-[#14263D] text-white">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 items-stretch lg:grid-cols-12">
          <div className="px-5 py-12 sm:px-8 sm:py-16 lg:col-span-7 lg:py-20 lg:pr-12">
            <nav aria-label="Ruta de navegación" className="mb-6">
              <ol className="flex flex-wrap items-center gap-1.5 text-xs text-white/75">
                <li>
                  <a
                    href="/"
                    onClick={(e) => handleLinkClick(e, '/')}
                    className="transition-colors hover:text-white"
                  >
                    Inicio
                  </a>
                </li>
                <li className="flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 text-[#C69A57]" aria-hidden="true" />
                  <a
                    href={parentPath}
                    onClick={(e) => handleLinkClick(e, parentPath)}
                    className="transition-colors hover:text-white"
                  >
                    {parentLabel}
                  </a>
                </li>
                <li className="flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 text-[#C69A57]" aria-hidden="true" />
                  <span className="font-medium text-white" aria-current="page">
                    {page.shortLabel}
                  </span>
                </li>
              </ol>
            </nav>

            <div className="mb-4 h-[2px] w-10 bg-[#C69A57]" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C69A57]">
              {page.eyebrow}
            </p>
            <h1 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.02em] sm:text-4xl lg:text-[2.6rem]">
              {page.title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/90 sm:text-lg">
              {page.subtitle}
            </p>
            <ul className="mt-7 grid grid-cols-1 gap-2.5 text-sm text-white/90 sm:grid-cols-2">
              {page.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#C69A57]" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative min-h-[260px] lg:col-span-5">
            <SafeImage
              src={page.image}
              alt={page.imageAlt}
              containerClassName="h-full w-full"
              className="h-full w-full object-cover"
              showIllustrativeLabel
            />
          </div>
        </div>
      </section>

      <section id="formulario-proyecto" className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-10">
          <div className="lg:col-span-4">
            <h2 className="text-2xl font-bold text-[#14263D]">Cuéntanos tu proyecto</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#333333] sm:text-base">
              {page.description}
            </p>
            {page.localInfo && (
              <div className="mt-5 space-y-2.5 border border-[#14263D]/12 border-l-2 border-l-[#C69A57] bg-white p-4 text-xs leading-relaxed text-[#333333]">
                <div>
                  <span className="font-bold text-[#14263D]">Zonas habituales: </span>
                  {page.localInfo.areas}
                </div>
                <div>
                  <span className="font-bold text-[#14263D]">Proyectos frecuentes: </span>
                  {page.localInfo.typicalScope}
                </div>
                <div>
                  <span className="font-bold text-[#14263D]">Permisos orientativos: </span>
                  {page.localInfo.permitNote}
                </div>
              </div>
            )}
            {page.kind === 'zona' && page.defaultLocation && siteConfig.showCalculator && (
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    `/calculadora?zona=${encodeURIComponent(page.defaultLocation)}`,
                  )
                }
                className="mt-4 inline-flex w-full cursor-pointer items-center justify-center border border-[#14263D]/20 bg-white px-4 py-2.5 text-xs font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:bg-[#faf7f1]"
              >
                Calcular precio orientativo en {page.shortLabel}
              </button>
            )}
            <div className="mt-6 flex flex-col items-start gap-2.5 border-t border-[#14263D]/12 pt-5 text-sm">
              <a
                href={SITE_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 font-semibold text-[#15803d] hover:underline"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Escribir por WhatsApp
              </a>
              <a
                href={`mailto:${SITE_CONFIG.contactEmail}`}
                className="inline-flex items-center gap-2 font-semibold text-[#005AA7] hover:underline"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                {SITE_CONFIG.contactEmail}
              </a>
              {SITE_CONFIG.instagramUrl && (
                <a
                  href={SITE_CONFIG.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 font-semibold text-[#14263D] hover:text-[#005AA7]"
                >
                  <Instagram className="h-4 w-4" aria-hidden="true" />
                  @{SITE_CONFIG.instagramHandle}
                </a>
              )}
            </div>
            <p className="mt-6 text-xs leading-relaxed text-[#5a6470]">
              {siteConfig.businessMode === 'ejecucion_directa'
                ? `${siteConfig.brandName} gestiona y presupuesta directamente tu proyecto de reforma con atención personalizada.`
                : `${siteConfig.brandName} es un servicio de intermediación comercial que facilita el contacto con empresas colaboradoras; no ejecuta obras directamente.`}
            </p>
          </div>

          <div className="lg:col-span-8">
            <LeadForm
              selectedService={selectedService}
              onServiceChange={setSelectedService}
              locationPrefill={page.defaultLocation}
              descriptionPrefill=""
              onOpenPrivacy={onOpenPrivacy}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      </section>

      {/* Contextual FAQ for local / service page */}
      <section className="border-t border-[#14263D]/10 bg-white py-14 lg:py-16">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:px-10">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">Dudas frecuentes</p>
            <h2 className="mt-2 text-2xl font-bold text-[#14263D]">
              {page.kind === 'zona'
                ? `Preguntas sobre reformas en ${page.shortLabel}`
                : `Preguntas sobre ${page.shortLabel.toLowerCase()}`}
            </h2>
          </div>
          <div className="divide-y divide-[#14263D]/12 border-y border-[#14263D]/12 lg:col-span-8">
            {localFaqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-4 py-4 text-left hover:text-[#005AA7]"
                  >
                    <span className="text-sm font-semibold text-[#14263D] sm:text-base">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#a67c3c] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="pb-4 pr-6 text-sm leading-relaxed text-[#333333]">{faq.answer}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Related pages cross-navigation */}
      <section className="border-t border-[#14263D]/10 bg-[#F5F6F7] py-14 lg:py-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            <div>
              <h2 className="text-lg font-bold text-[#14263D]">
                {page.kind === 'zona' ? 'Otras zonas de servicio' : 'Otros tipos de reforma'}
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {relatedSameKind.map((item) => (
                  <a
                    key={item.slug}
                    href={item.slug}
                    onClick={(e) => handleLinkClick(e, item.slug)}
                    className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-4 py-3 text-sm font-medium text-[#14263D] transition-colors hover:border-[#C69A57] hover:bg-white"
                  >
                    <span>
                      {page.kind === 'zona' ? `Reformas en ${item.shortLabel}` : item.shortLabel}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#a67c3c] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-lg font-bold text-[#14263D]">
                {page.kind === 'zona' ? 'Tipos de reforma' : 'Principales zonas'}
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {relatedOtherKind.slice(0, 6).map((item) => (
                  <a
                    key={item.slug}
                    href={item.slug}
                    onClick={(e) => handleLinkClick(e, item.slug)}
                    className="group flex items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-4 py-3 text-sm font-medium text-[#14263D] transition-colors hover:border-[#C69A57] hover:bg-white"
                  >
                    <span>
                      {item.kind === 'zona' ? `Reformas en ${item.shortLabel}` : item.shortLabel}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#a67c3c] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
