import { ArrowRight, MapPin } from 'lucide-react';
import { type MouseEvent } from 'react';
import { CtaBanner } from '../components/CtaBanner';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { type ServiceZoneItem } from '../config/site';
import { isCatchAllZone, resolveZonePageSlug } from '../services/siteConfigStore';

interface ZonesPageProps {
  onNavigate: (path: string) => void;
  onSelectUnlistedZone: (zoneName?: string) => void;
}

const REGION_GROUPS: { key: ServiceZoneItem['region']; title: string; subtitle: string }[] = [
  {
    key: 'madrid',
    title: 'Comunidad de Madrid',
    subtitle: 'Madrid capital, zona norte y zona noroeste.',
  },
  {
    key: 'levante',
    title: 'Comunidad Valenciana',
    subtitle: 'Provincia de Alicante y Valencia.',
  },
  {
    key: 'malaga',
    title: 'Provincia de Málaga',
    subtitle: 'Málaga, Marbella y Mijas.',
  },
  {
    key: 'otros',
    title: 'Otras ubicaciones',
    subtitle: 'Valoramos proyectos en el resto de municipios y provincias de España.',
  },
];

export function ZonesPage({ onNavigate, onSelectUnlistedZone }: ZonesPageProps) {
  const { config } = useSiteConfig();
  const areaLabel = config.serviceArea.trim() || 'Madrid, Alicante, Málaga y otras provincias';
  const headerTitle = /^reformas\s+en\s+/i.test(areaLabel)
    ? areaLabel
    : `Reformas en ${areaLabel}`;

  const zones = config.serviceZones;
  const visibleGroups = REGION_GROUPS.map((group) => ({
    ...group,
    items: zones.filter((z) => z.region === group.key),
  })).filter((group) => group.items.length > 0);

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Zonas' }]}
        eyebrow="Zonas de servicio"
        title={headerTitle}
        subtitle="Elige tu municipio o provincia para acceder a su página específica y contarnos los detalles de tu proyecto."
        onNavigate={onNavigate}
      />

      <section className="bg-white py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-16 lg:px-10">
          <div className="lg:sticky lg:top-[96px] lg:col-span-4">
            <h2 className="text-2xl font-bold text-[#14263D]">¿Cómo cubrimos cada zona?</h2>
            <p className="mt-4 text-sm leading-relaxed text-[#333333] sm:text-base">
              Trabajamos principalmente en <strong>{areaLabel}</strong>. Selecciona tu zona para
              ver detalles o envíanos tu solicitud directamente.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#5a6470]">
              Cuando llega un proyecto en una nueva zona, buscamos empresas colaboradoras que puedan
              valorarlo. La disponibilidad depende del municipio y del tipo de reforma.
            </p>
            <div className="mt-7">
              <button
                type="button"
                onClick={() => onNavigate('/contacto')}
                className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
              >
                Consultar disponibilidad
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-10 lg:col-span-8">
            {visibleGroups.length === 0 ? (
              <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-8 text-sm text-[#5a6470]">
                Actualmente no hay zonas destacadas listadas. Pulsa en{' '}
                <button
                  type="button"
                  onClick={() => onSelectUnlistedZone()}
                  className="cursor-pointer font-semibold text-[#005AA7] underline underline-offset-2"
                >
                  Consultar disponibilidad
                </button>{' '}
                para contarnos en qué localidad está tu reforma.
              </div>
            ) : (
              visibleGroups.map((group) => (
                <div key={group.key}>
                  <div className="border-b border-[#14263D]/12 pb-3">
                    <h2 className="text-xl font-bold text-[#14263D]">{group.title}</h2>
                    <p className="mt-1 text-xs text-[#5a6470]">{group.subtitle}</p>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {group.items.map((zone) => {
                      const targetSlug = resolveZonePageSlug(zone);
                      if (targetSlug) {
                        return (
                          <a
                            key={zone.id}
                            href={targetSlug}
                            onClick={(e) => handleLinkClick(e, targetSlug)}
                            className="group flex min-h-[112px] flex-col justify-between border border-[#14263D]/12 bg-[#F5F6F7] p-5 transition-colors hover:border-[#C69A57] hover:bg-white"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <span className="text-base font-bold text-[#14263D] group-hover:text-[#005AA7]">
                                {zone.name}
                              </span>
                              <MapPin
                                className="mt-0.5 h-4 w-4 shrink-0 text-[#a67c3c]"
                                aria-hidden="true"
                              />
                            </div>
                            <div className="mt-4 flex items-center justify-between gap-2 text-xs text-[#5a6470]">
                              <span>{zone.note || 'Consultar disponibilidad'}</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-[#14263D] group-hover:text-[#005AA7]">
                                Ver página
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </span>
                            </div>
                          </a>
                        );
                      }

                      const prefill = isCatchAllZone(zone) ? undefined : zone.name;

                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => onSelectUnlistedZone(prefill)}
                          className="group flex min-h-[112px] cursor-pointer flex-col justify-between border border-[#14263D]/12 bg-[#F5F6F7] p-5 text-left transition-colors hover:border-[#C69A57] hover:bg-white"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-base font-bold text-[#14263D] group-hover:text-[#005AA7]">
                              {zone.name}
                            </span>
                            <MapPin
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#a67c3c]"
                              aria-hidden="true"
                            />
                          </div>
                          <div className="mt-4 flex w-full items-center justify-between gap-2 text-xs text-[#5a6470]">
                            <span>{zone.note || 'Consultar disponibilidad'}</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[#14263D] group-hover:text-[#005AA7]">
                              Ir a contacto
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      <CtaBanner onAction={() => onNavigate('/contacto')} />
    </>
  );
}
