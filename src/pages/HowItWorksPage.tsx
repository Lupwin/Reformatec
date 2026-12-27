import { ArrowRight, CheckSquare, ChevronDown } from 'lucide-react';
import { type MouseEvent, useState } from 'react';
import { CtaBanner } from '../components/CtaBanner';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { PRE_REFORM_CHECKLIST } from '../config/guides';
import { FAQ_ITEMS, PROCESS_STEPS, WHY_CHOOSE_ITEMS } from '../config/site';

interface HowItWorksPageProps {
  onNavigate: (path: string) => void;
}

export function HowItWorksPage({ onNavigate }: HowItWorksPageProps) {
  const { config } = useSiteConfig();
  const isDirect = config.businessMode === 'ejecucion_directa';
  const withBrand = (text: string) =>
    config.brandName === 'Reformatec' ? text : text.replace(/Reformatec/g, config.brandName);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Cómo funciona' }]}
        eyebrow="Proceso transparente"
        title="Tu reforma en 4 sencillos pasos"
        subtitle={
          isDirect
            ? `Te acompañamos desde el primer contacto hasta la entrega final. Así trabajamos en ${config.brandName}.`
            : 'Te ayudamos a dar el primer paso sin perder tiempo llamando a varias empresas. Así funciona nuestro servicio de intermediación comercial.'
        }
        onNavigate={onNavigate}
      />

      {/* 4 steps */}
      <section className="bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {PROCESS_STEPS.map((item) => (
              <div key={item.step} className="flex flex-col border-t-2 border-[#C69A57] pt-6">
                <span className="tabular-nums font-display text-3xl font-bold text-[#C69A57]">
                  {item.step}.
                </span>
                <h2 className="mt-4 text-lg font-bold text-[#14263D]">{item.title}</h2>
                <p className="mt-2.5 text-sm leading-relaxed text-[#333333]">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-6 border-t border-[#14263D]/10 pt-8 md:flex-row md:items-center">
            <p className="max-w-2xl text-xs leading-relaxed text-[#5a6470]">
              {isDirect
                ? `En ${config.brandName} elaboramos tu presupuesto detallado por escrito y coordinamos cada fase de tu reforma.`
                : `${config.brandName} facilita el contacto con empresas colaboradoras. Los presupuestos, contratos y trabajos son responsabilidad de la empresa contratada por el cliente.`}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/contacto')}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap bg-[#14263D] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              Empezar mi proyecto
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Why choose */}
      <section className="border-t border-[#14263D]/8 bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
              Por qué elegir {config.brandName}
            </p>
            <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D]">
              Encontrar profesionales para tu reforma, más fácil
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col border border-[#14263D]/10 bg-white p-7"
              >
                <div className="mb-5 h-[2px] w-8 bg-[#C69A57]" aria-hidden="true" />
                <h3 className="text-lg font-bold text-[#14263D]">{item.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-[#333333]">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pre-reform checklist */}
      <section className="border-t border-[#14263D]/8 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Prepara tu solicitud
              </p>
              <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D]">
                Checklist antes de pedir presupuesto
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#5a6470] sm:text-base">
                No es obligatorio tenerlo todo listo, pero repasar estos seis puntos ayuda a recibir
                una orientación más rápida y precisa.
              </p>
            </div>
            <a
              href="/guias"
              onClick={(e) => handleLinkClick(e, '/guias')}
              className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-[#005AA7] transition-colors hover:text-[#14263D]"
            >
              Ver guías prácticas
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PRE_REFORM_CHECKLIST.map((item) => (
              <div
                key={item.title}
                className="flex items-start gap-3.5 border border-[#14263D]/10 bg-[#F5F6F7] p-6"
              >
                <CheckSquare
                  className="mt-0.5 h-5 w-5 shrink-0 text-[#a67c3c]"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-base font-bold text-[#14263D]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#333333]">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-[#14263D]/8 bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:gap-16 lg:px-10">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
              Preguntas frecuentes
            </p>
            <h2 className="mt-2.5 text-3xl font-bold leading-tight tracking-[-0.015em] text-[#14263D]">
              Resolvemos tus dudas antes de empezar
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#5a6470]">
              Transparencia desde el primer contacto sobre cómo funciona {config.brandName}.
            </p>
          </div>

          <div className="divide-y divide-[#14263D]/12 border-y border-[#14263D]/12 lg:col-span-8">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              const question = withBrand(item.question);
              const answer = withBrand(item.answer);
              return (
                <div key={question}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-4 py-5 text-left transition-colors hover:text-[#005AA7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7]"
                  >
                    <span className="text-base font-semibold text-[#14263D]">{question}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#a67c3c] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-8 text-sm leading-relaxed text-[#333333] sm:text-base">
                      {answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Link to collaborators page */}
      {config.showCollaborators && (
      <section className="border-t border-[#14263D]/10 bg-[#F5F6F7] py-14">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col items-start justify-between gap-6 border border-[#14263D]/12 bg-white p-7 sm:p-9 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Red de profesionales
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#14263D]">
                ¿Tienes una empresa de reformas?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5a6470] sm:text-base">
                Si quieres recibir oportunidades de reforma en tu zona y especialidad, visita nuestra
                página de colaboradores.
              </p>
            </div>
            <a
              href="/colaboradores"
              onClick={(e) => handleLinkClick(e, '/colaboradores')}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-[#14263D] bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              Quiero colaborar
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
