import {
  ArrowRight,
  Calculator,
  DoorOpen,
  Droplets,
  Grid2x2,
  Layers,
  LayoutGrid,
  Paintbrush,
  Wind,
  Zap,
} from 'lucide-react';
import { type MouseEvent } from 'react';
import { CtaBanner } from '../components/CtaBanner';
import { PageHeader } from '../components/PageHeader';
import { RealProjectsSection } from '../components/RealProjectsSection';
import { SafeImage } from '../components/SafeImage';
import { INSTALLATION_CATEGORIES, MAIN_SERVICES, type ServiceOption } from '../config/site';

interface ServicesPageProps {
  onNavigate: (path: string) => void;
  onRequestSpecialty: (service: ServiceOption, presetDescription: string) => void;
}

function renderTradeIcon(iconKey: string) {
  const cls = 'h-5 w-5 text-[#14263D] transition-colors group-hover:text-[#C69A57]';
  switch (iconKey) {
    case 'zap':
      return <Zap className={cls} aria-hidden="true" />;
    case 'droplets':
      return <Droplets className={cls} aria-hidden="true" />;
    case 'paintbrush':
      return <Paintbrush className={cls} aria-hidden="true" />;
    case 'layers':
      return <Layers className={cls} aria-hidden="true" />;
    case 'door':
      return <DoorOpen className={cls} aria-hidden="true" />;
    case 'grid':
      return <Grid2x2 className={cls} aria-hidden="true" />;
    case 'brick':
      return <LayoutGrid className={cls} aria-hidden="true" />;
    case 'wind':
      return <Wind className={cls} aria-hidden="true" />;
    default:
      return <Zap className={cls} aria-hidden="true" />;
  }
}

export function ServicesPage({ onNavigate, onRequestSpecialty }: ServicesPageProps) {
  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Servicios' }]}
        eyebrow="Nuestros servicios"
        title="Soluciones para cada proyecto de reforma"
        subtitle="Desde pequeñas renovaciones hasta reformas integrales, selecciona el tipo de proyecto para ver todos los detalles y solicitar presupuesto."
        onNavigate={onNavigate}
      />

      <section className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-12">
            {MAIN_SERVICES.map((service, idx) => {
              const colSpan = idx === 0 || idx === 3 ? 'lg:col-span-7' : 'lg:col-span-5';
              return (
                <article
                  key={service.id}
                  className={`group flex flex-col border border-[#14263D]/10 bg-white transition-colors duration-200 hover:border-[#14263D]/25 ${colSpan}`}
                >
                  <a
                    href={service.slug}
                    onClick={(e) => handleLinkClick(e, service.slug)}
                    className="block overflow-hidden"
                  >
                    <SafeImage
                      src={service.image}
                      alt={service.imageAlt}
                      containerClassName="aspect-[16/10] w-full"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      showIllustrativeLabel
                    />
                  </a>
                  <div className="flex flex-1 flex-col p-6 sm:p-8">
                    <span className="tabular-nums text-xs font-semibold tracking-wide text-[#a67c3c]">
                      {service.index}.
                    </span>
                    <h2 className="mt-2 text-2xl font-bold text-[#14263D]">
                      <a
                        href={service.slug}
                        onClick={(e) => handleLinkClick(e, service.slug)}
                        className="transition-colors hover:text-[#005AA7]"
                      >
                        {service.title}
                      </a>
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-[#333333] sm:text-base">
                      {service.description}
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-[#5a6470]">
                      {service.detail}
                    </p>
                    <div className="mt-auto pt-6">
                      <a
                        href={service.slug}
                        onClick={(e) => handleLinkClick(e, service.slug)}
                        className="inline-flex cursor-pointer items-center gap-2 border-b border-[#14263D] pb-1 text-sm font-semibold text-[#14263D] transition-colors hover:border-[#C69A57] hover:text-[#005AA7]"
                      >
                        Ver página y pedir presupuesto
                        <ArrowRight
                          className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-16 border-t border-[#14263D]/10 pt-14">
            <div>
              <span className="tabular-nums text-xs font-semibold tracking-wide text-[#a67c3c]">
                05.
              </span>
              <h2 className="mt-1 text-2xl font-bold text-[#14263D] sm:text-3xl">
                Instalaciones y mejoras
              </h2>
              <p className="mt-2 max-w-xl text-sm text-[#5a6470] sm:text-base">
                Elige una especialidad para ir al formulario de contacto con el trabajo preseleccionado.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-px bg-[#14263D]/10 sm:grid-cols-2 lg:grid-cols-4">
              {INSTALLATION_CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onRequestSpecialty(
                      'Instalaciones',
                      `Estoy interesado/a en recibir presupuesto para: ${item.label}. `,
                    )
                  }
                  className="group flex min-h-[104px] cursor-pointer flex-col items-start justify-between bg-white p-6 text-left transition-colors duration-150 hover:bg-[#faf8f4] focus:z-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005AA7]"
                >
                  {renderTradeIcon(item.iconKey)}
                  <div className="mt-4 flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#14263D]">{item.label}</span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#5a6470] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#C69A57]"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-14 flex flex-col items-start justify-between gap-5 border border-[#14263D]/12 bg-white p-7 sm:flex-row sm:items-center sm:p-8">
            <div className="flex items-start gap-3.5">
              <Calculator className="mt-0.5 h-6 w-6 shrink-0 text-[#a67c3c]" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-bold text-[#14263D]">
                  ¿Quieres una estimación rápida antes de pedir presupuesto?
                </h2>
                <p className="mt-1 text-sm text-[#5a6470]">
                  Prueba nuestra calculadora orientativa según el tipo de reforma, metros y
                  acabados.
                </p>
              </div>
            </div>
            <a
              href="/calculadora"
              onClick={(e) => handleLinkClick(e, '/calculadora')}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#14263D] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              Abrir calculadora
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <RealProjectsSection />

      <CtaBanner onAction={() => onNavigate('/contacto')} />
    </>
  );
}
