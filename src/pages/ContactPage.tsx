import { ArrowRight, Instagram, Mail, MessageCircle, Search } from 'lucide-react';
import { LeadForm } from '../components/LeadForm';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { type ServiceOption } from '../config/site';

interface ContactPageProps {
  selectedService: ServiceOption;
  onServiceChange: (service: ServiceOption) => void;
  locationPrefill: string;
  descriptionPrefill: string;
  budgetPrefill?: string;
  surfaceM2Prefill?: string;
  onNavigate: (path: string) => void;
  onOpenPrivacy: () => void;
}

export function ContactPage({
  selectedService,
  onServiceChange,
  locationPrefill,
  descriptionPrefill,
  budgetPrefill,
  surfaceM2Prefill,
  onNavigate,
  onOpenPrivacy,
}: ContactPageProps) {
  const { config, whatsappUrl, instagramUrl } = useSiteConfig();
  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Contacto' }]}
        eyebrow="Solicitud gratuita"
        title="Cuéntanos tu proyecto de reforma"
        subtitle="Completa el formulario (puedes adjuntar fotos o planos) o escríbenos directamente por WhatsApp o correo electrónico."
        onNavigate={onNavigate}
      />

      <section className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-14 lg:px-10">
          <div className="lg:col-span-4">
            <div className="space-y-5 text-sm text-[#333333]">
              <div>
                <p className="font-semibold text-[#14263D]">Sin coste inicial</p>
                <p className="mt-1 text-[#5a6470]">
                  Enviar tu solicitud es gratuito y no implica compromiso de contratación.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#14263D]">Contacto directo</p>
                <p className="mt-1 text-[#5a6470]">
                  Si encaja con un colaborador en tu zona, recibirás su propuesta directamente.
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#14263D]">Ámbito de actividad</p>
                <p className="mt-1 text-[#5a6470]">
                  {config.serviceArea || 'Madrid, Alicante, Málaga y otras provincias.'}
                </p>
              </div>
            </div>

            <div className="mt-8 border-t border-[#14263D]/12 pt-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6470]">
                Canales directos
              </p>
              <div className="mt-3.5 flex flex-col items-start gap-3 text-sm">
                {whatsappUrl && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-semibold text-[#15803d] transition-colors hover:underline"
                  >
                    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Escribir por WhatsApp
                  </a>
                )}
                {config.contactEmail && (
                  <a
                    href={`mailto:${config.contactEmail}`}
                    className="inline-flex items-center gap-2 font-semibold text-[#005AA7] transition-colors hover:underline"
                  >
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {config.contactEmail}
                  </a>
                )}
                {instagramUrl && (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 font-semibold text-[#14263D] transition-colors hover:text-[#005AA7]"
                  >
                    <Instagram className="h-4 w-4 shrink-0" aria-hidden="true" />
                    @{config.instagramHandle}
                  </a>
                )}
              </div>
            </div>

            {config.showStatusLookup && (
              <div className="mt-8 border border-[#14263D]/12 bg-white p-5">
                <p className="flex items-center gap-2 text-xs font-bold text-[#14263D]">
                  <Search className="h-3.5 w-3.5 text-[#a67c3c]" aria-hidden="true" />
                  ¿Ya enviaste una solicitud?
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5a6470]">
                  Comprueba en qué fase se encuentra tu proyecto usando tu número de referencia.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('/estado')}
                  className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#005AA7] transition-colors hover:text-[#14263D]"
                >
                  Consultar estado
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            <LeadForm
              selectedService={selectedService}
              onServiceChange={onServiceChange}
              locationPrefill={locationPrefill}
              descriptionPrefill={descriptionPrefill}
              budgetPrefill={budgetPrefill}
              surfaceM2Prefill={surfaceM2Prefill}
              onOpenPrivacy={onOpenPrivacy}
              onNavigate={onNavigate}
            />
          </div>
        </div>
      </section>
    </>
  );
}
