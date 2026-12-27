import { Instagram, Mail, MessageCircle } from 'lucide-react';
import { type MouseEvent, useMemo } from 'react';
import { type LegalDocKey } from '../config/site';
import { buildAllSeoLandingPages } from '../services/siteConfigStore';
import { hasActiveTracking, requestOpenCookieBanner } from '../utils/analytics';
import { useSiteConfig } from './SiteConfigProvider';

interface SiteFooterProps {
  onNavigate: (path: string) => void;
  onOpenLegal?: (doc: LegalDocKey) => void;
}

const FOOTER_PRIMARY_ZONE_SLUGS = [
  '/reformas-madrid',
  '/reformas-alcobendas',
  '/reformas-colmenar-viejo',
  '/reformas-alicante',
  '/reformas-elche',
  '/reformas-valencia',
  '/reformas-malaga',
  '/reformas-marbella',
];

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const { config, whatsappUrl, instagramUrl } = useSiteConfig();
  const allSeoPages = useMemo(
    () => buildAllSeoLandingPages(config.serviceZones, config.brandName),
    [config.serviceZones, config.brandName],
  );
  const primaryZonaPages = useMemo(() => {
    const allZonaPages = allSeoPages.filter((p) => p.kind === 'zona');
    const featured = FOOTER_PRIMARY_ZONE_SLUGS.map((slug) =>
      allZonaPages.find((p) => p.slug === slug),
    ).filter((p): p is (typeof allZonaPages)[number] => Boolean(p));
    const featuredSet = new Set(featured.map((p) => p.slug));
    const fallback = allZonaPages.filter((p) => !featuredSet.has(p.slug));
    return [...featured, ...fallback].slice(0, 8);
  }, [allSeoPages]);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="border-t border-[#14263D]/10 bg-[#F5F6F7] text-[#333333]">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              aria-label={`${config.brandName} — Volver al inicio`}
              className="inline-block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7]"
            >
              <img
                src={config.logoUrl}
                alt={config.brandName}
                className="h-16 w-auto object-contain object-left sm:h-[72px]"
              />
            </a>
            <p className="mt-3 text-sm leading-relaxed text-[#5a6470]">
              {config.tagline || 'Tu conexión con profesionales de reformas.'}
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[#14263D]">Navegación</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href="/"
                  onClick={(e) => handleLinkClick(e, '/')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Inicio
                </a>
              </li>
              <li>
                <a
                  href="/servicios"
                  onClick={(e) => handleLinkClick(e, '/servicios')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Servicios
                </a>
              </li>
              <li>
                <a
                  href="/como-funciona"
                  onClick={(e) => handleLinkClick(e, '/como-funciona')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Cómo funciona
                </a>
              </li>
              <li>
                <a
                  href="/zonas"
                  onClick={(e) => handleLinkClick(e, '/zonas')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Zonas de servicio
                </a>
              </li>
              {config.showCalculator && (
                <li>
                  <a
                    href="/calculadora"
                    onClick={(e) => handleLinkClick(e, '/calculadora')}
                    className="transition-colors hover:text-[#005AA7]"
                  >
                    Calculadora orientativa
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/guias"
                  onClick={(e) => handleLinkClick(e, '/guias')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Guías prácticas
                </a>
              </li>
              {config.showStatusLookup && (
                <li>
                  <a
                    href="/estado"
                    onClick={(e) => handleLinkClick(e, '/estado')}
                    className="transition-colors hover:text-[#005AA7]"
                  >
                    Consultar estado
                  </a>
                </li>
              )}
              {config.showCollaborators && (
                <li>
                  <a
                    href="/colaboradores"
                    onClick={(e) => handleLinkClick(e, '/colaboradores')}
                    className="transition-colors hover:text-[#005AA7]"
                  >
                    Colabora con nosotros
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/contacto"
                  onClick={(e) => handleLinkClick(e, '/contacto')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Contacto
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[#14263D]">Información</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href="/aviso-legal"
                  onClick={(e) => handleLinkClick(e, '/aviso-legal')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Aviso legal
                </a>
              </li>
              <li>
                <a
                  href="/privacidad"
                  onClick={(e) => handleLinkClick(e, '/privacidad')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Política de privacidad
                </a>
              </li>
              <li>
                <a
                  href="/cookies"
                  onClick={(e) => handleLinkClick(e, '/cookies')}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  Política de cookies
                </a>
              </li>
              {hasActiveTracking(config.tracking) && (
                <li>
                  <button
                    type="button"
                    onClick={requestOpenCookieBanner}
                    className="cursor-pointer transition-colors hover:text-[#005AA7]"
                  >
                    Configurar cookies
                  </button>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-[#14263D]">Contacto</h3>
            <ul className="mt-4 space-y-3 text-sm">
              {config.contactEmail && (
                <li>
                  <a
                    href={`mailto:${config.contactEmail}`}
                    className="inline-flex items-center gap-2 transition-colors hover:text-[#005AA7]"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                    <span>{config.contactEmail}</span>
                  </a>
                </li>
              )}
              {whatsappUrl && (
                <li>
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 transition-colors hover:text-[#005AA7]"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                    <span className="tabular-nums">{config.whatsappDisplay}</span>
                  </a>
                </li>
              )}
              {instagramUrl && (
                <li>
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 transition-colors hover:text-[#005AA7]"
                  >
                    <Instagram className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
                    <span>@{config.instagramHandle}</span>
                  </a>
                </li>
              )}
              {config.serviceArea && <li className="pt-1 text-[#5a6470]">{config.serviceArea}</li>}
            </ul>
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 border-t border-[#14263D]/10 pt-8 text-xs sm:grid-cols-2">
          <div>
            <p className="font-bold text-[#14263D]">Reformas por zona</p>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[#5a6470]">
              {primaryZonaPages.map((page) => (
                <a
                  key={page.slug}
                  href={page.slug}
                  onClick={(e) => handleLinkClick(e, page.slug)}
                  className="transition-colors hover:text-[#005AA7]"
                >
                  {page.shortLabel}
                </a>
              ))}
              <a
                href="/zonas"
                onClick={(e) => handleLinkClick(e, '/zonas')}
                className="font-semibold text-[#14263D] transition-colors hover:text-[#005AA7]"
              >
                Ver todas las zonas →
              </a>
            </div>
          </div>
          <div>
            <p className="font-bold text-[#14263D]">Tipos de reforma</p>
            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[#5a6470]">
              {allSeoPages
                .filter((p) => p.kind === 'servicio')
                .map((page) => (
                  <a
                    key={page.slug}
                    href={page.slug}
                    onClick={(e) => handleLinkClick(e, page.slug)}
                    className="transition-colors hover:text-[#005AA7]"
                  >
                    {page.shortLabel}
                  </a>
                ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#14263D] text-white/80">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2.5 px-5 py-5 text-xs leading-relaxed sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <p className="max-w-2xl">
            {config.footerDescription ||
              `${config.brandName} es un servicio de reformas y atención al cliente.`}
          </p>
          <p className="shrink-0 tabular-nums text-white/75">
            © {new Date().getFullYear()} {config.brandName}
          </p>
        </div>
      </div>
    </footer>
  );
}
