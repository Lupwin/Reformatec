import { type MouseEvent } from 'react';
import { LEGAL_DOC_TITLES, LegalDocumentContent } from '../components/LegalModal';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { type LegalDocKey, SITE_CONFIG } from '../config/site';

interface LegalPageProps {
  doc: LegalDocKey;
  onNavigate: (path: string) => void;
}

const LEGAL_NAV: { doc: LegalDocKey; path: string }[] = [
  { doc: 'aviso-legal', path: '/aviso-legal' },
  { doc: 'privacidad', path: '/privacidad' },
  { doc: 'cookies', path: '/cookies' },
];

export function LegalPage({ doc, onNavigate }: LegalPageProps) {
  const { config } = useSiteConfig();
  const brand = config.brandName;
  const city = config.legalOwnerCity.trim();
  const email = config.contactEmail.trim() || SITE_CONFIG.contactEmail;

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: LEGAL_DOC_TITLES[doc] }]}
        eyebrow={`Documentación legal · ${brand}`}
        title={LEGAL_DOC_TITLES[doc]}
        subtitle={`Información legal y transparencia sobre el uso de ${brand}${city ? ` (${city})` : ''}.`}
        onNavigate={onNavigate}
      />

      <section className="bg-white py-14 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl">
            <nav
              aria-label="Documentos legales"
              className="mb-8 flex flex-wrap gap-2 border-b border-[#14263D]/12 pb-4"
            >
              {LEGAL_NAV.map((item) => {
                const active = item.doc === doc;
                return (
                  <a
                    key={item.doc}
                    href={item.path}
                    onClick={(e) => handleLinkClick(e, item.path)}
                    aria-current={active ? 'page' : undefined}
                    className={`border px-4 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#14263D] bg-[#14263D] text-white'
                        : 'border-[#14263D]/15 bg-[#F5F6F7] text-[#14263D] hover:border-[#C69A57] hover:bg-white'
                    }`}
                  >
                    {LEGAL_DOC_TITLES[item.doc]}
                  </a>
                );
              })}
            </nav>

            <div className="text-sm leading-relaxed text-[#333333] sm:text-base">
              <LegalDocumentContent doc={doc} />
            </div>

            <div className="mt-10 border border-[#14263D]/12 bg-[#F5F6F7] p-5 text-xs leading-relaxed text-[#5a6470]">
              ¿Tienes alguna consulta sobre privacidad o condiciones de uso? Escríbenos a{' '}
              <a
                href={`mailto:${email}`}
                className="font-semibold text-[#005AA7] underline underline-offset-2"
              >
                {email}
              </a>
              .
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
