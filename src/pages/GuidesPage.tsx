import { ArrowLeft, ArrowRight, BookOpen, Calculator, Clock } from 'lucide-react';
import { type MouseEvent } from 'react';
import { CtaBanner } from '../components/CtaBanner';
import { PageHeader } from '../components/PageHeader';
import { GUIDE_ARTICLES, type GuideArticle } from '../config/guides';
import { useSiteConfig } from '../components/SiteConfigProvider';

interface GuidesPageProps {
  article?: GuideArticle;
  onNavigate: (path: string) => void;
}

export function GuidesPage({ article, onNavigate }: GuidesPageProps) {
  const { config } = useSiteConfig();
  const withBrand = (text: string) =>
    config.brandName === 'Reformatec' ? text : text.replace(/Reformatec/g, config.brandName);
  const isDirect = config.businessMode === 'ejecucion_directa';
  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  if (article) {
    const relatedGuides = GUIDE_ARTICLES.filter((item) => item.slug !== article.slug);

    return (
      <>
        <PageHeader
          breadcrumbs={[
            { label: 'Inicio', href: '/' },
            { label: 'Guías prácticas', href: '/guias' },
            { label: article.category },
          ]}
          eyebrow={`${article.category} · Lectura de ${article.readTime}`}
          title={article.title}
          subtitle={article.excerpt}
          onNavigate={onNavigate}
        />

        <article className="bg-white py-14 lg:py-20">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <div className="mx-auto max-w-[780px]">
              <a
                href="/guias"
                onClick={(e) => handleLinkClick(e, '/guias')}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#5a6470] transition-colors hover:text-[#005AA7]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Volver a todas las guías
              </a>

              <div className="mt-10 space-y-10">
                {article.sections.map((section) => (
                  <section
                    key={section.heading}
                    className="border-b border-[#14263D]/10 pb-8 last:border-b-0 last:pb-0"
                  >
                    <h2 className="text-xl font-bold leading-snug text-[#14263D] sm:text-2xl">
                      {withBrand(section.heading)}
                    </h2>
                    <div className="mt-4 space-y-4 text-base leading-relaxed text-[#333333]">
                      {section.paragraphs.map((text) => (
                        <p key={text}>{withBrand(text)}</p>
                      ))}
                    </div>
                    {section.bullets && section.bullets.length > 0 && (
                      <ul className="mt-5 space-y-2.5 border-l-2 border-[#C69A57] bg-[#F5F6F7] px-5 py-4 text-sm leading-relaxed text-[#14263D]">
                        {section.bullets.map((bullet) => (
                          <li key={bullet} className="flex items-start gap-2.5">
                            <span
                              className="mt-2 h-1.5 w-1.5 shrink-0 bg-[#a67c3c]"
                              aria-hidden="true"
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>

              <div className="mt-12 border border-[#14263D]/12 border-t-2 border-t-[#C69A57] bg-[#F5F6F7] p-7 sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#a67c3c]">
                  Siguiente paso
                </p>
                <h3 className="mt-2 text-xl font-bold text-[#14263D]">
                  ¿Necesitas orientación para tu reforma?
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">
                  {isDirect
                    ? `Cuéntanos los detalles básicos de tu espacio y en ${config.brandName} prepararemos una orientación sin coste inicial ni compromiso.`
                    : 'Cuéntanos los detalles básicos de tu espacio y te ayudamos a conectar con empresas colaboradoras adecuadas en tu zona, sin coste inicial ni compromiso.'}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => onNavigate(article.ctaPath)}
                    className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
                  >
                    {article.ctaLabel}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/como-funciona')}
                    className="inline-flex min-h-[48px] cursor-pointer items-center justify-center border border-[#14263D]/25 bg-white px-6 py-3 text-sm font-semibold text-[#14263D] transition-colors hover:bg-white hover:border-[#14263D]"
                  >
                    Ver cómo funciona
                  </button>
                </div>
              </div>
            </div>
          </div>
        </article>

        <section className="border-t border-[#14263D]/10 bg-[#F5F6F7] py-16">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
            <h2 className="text-2xl font-bold text-[#14263D]">Otras guías prácticas</h2>
            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedGuides.map((item) => (
                <a
                  key={item.slug}
                  href={item.slug}
                  onClick={(e) => handleLinkClick(e, item.slug)}
                  className="group flex flex-col justify-between border border-[#14263D]/12 bg-white p-6 transition-colors hover:border-[#C69A57]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5a6470]">
                      <span className="font-semibold text-[#a67c3c]">{item.category}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.readTime}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-bold leading-snug text-[#14263D] transition-colors group-hover:text-[#005AA7]">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#5a6470]">{item.excerpt}</p>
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
          </div>
        </section>

        <CtaBanner onAction={() => onNavigate('/contacto')} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Guías prácticas' }]}
        eyebrow="Consejos útiles"
        title="Guías prácticas para planificar tu reforma"
        subtitle="Información clara y directa para comparar presupuestos, preparar tu cocina o baño, revisar trámites básicos y evitar imprevistos."
        onNavigate={onNavigate}
      />

      <section className="bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2">
            {GUIDE_ARTICLES.map((item) => (
              <a
                key={item.slug}
                href={item.slug}
                onClick={(e) => handleLinkClick(e, item.slug)}
                className="group flex flex-col justify-between border border-[#14263D]/12 border-t-2 border-t-[#C69A57] bg-white p-7 transition-colors hover:border-[#C69A57] hover:bg-[#faf9f6] sm:p-8"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 text-xs text-[#5a6470]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#a67c3c]">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.category}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {item.readTime}
                    </span>
                  </div>
                  <h2 className="mt-4 text-xl font-bold leading-snug text-[#14263D] transition-colors group-hover:text-[#005AA7] sm:text-2xl">
                    {item.title}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#333333] sm:text-base">
                    {item.excerpt}
                  </p>
                </div>

                <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#14263D] group-hover:text-[#005AA7]">
                  Leer guía completa
                  <ArrowRight
                    className="h-4 w-4 text-[#a67c3c] transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-[#14263D]/10 bg-[#F5F6F7] py-14 lg:py-16">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col items-start justify-between gap-6 border border-[#14263D]/12 bg-white p-7 sm:p-9 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#a67c3c]">
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                Herramienta gratuita
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#14263D]">
                ¿Quieres orientarte sobre el coste antes de empezar?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5a6470] sm:text-base">
                Usa nuestra calculadora orientativa según tipo de reforma, metros cuadrados y
                nivel de acabados para hacerte una idea inicial antes de solicitar presupuesto.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/calculadora')}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              Ir a la calculadora
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <CtaBanner onAction={() => onNavigate('/contacto')} />
    </>
  );
}
