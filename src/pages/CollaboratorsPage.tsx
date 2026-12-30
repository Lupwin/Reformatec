import {
  ArrowDown,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Filter,
  Handshake,
  ShieldCheck,
} from 'lucide-react';
import { CollaboratorSection } from '../components/CollaboratorSection';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';

interface CollaboratorsPageProps {
  onNavigate: (path: string) => void;
  onOpenPrivacy: () => void;
}

const PARTNER_BENEFITS = [
  {
    icon: Filter,
    title: 'Oportunidades filtradas',
    description:
      'Recibes el tipo de reforma, zona, metros aproximados, plazo y presupuesto antes de decidir si te encaja.',
  },
  {
    icon: ShieldCheck,
    title: 'Sin cuotas ni pago por clic',
    description:
      'Darte de alta en la red es gratuito. No pagas mensualidades fijas ni compras listados de contactos fríos.',
  },
  {
    icon: Briefcase,
    title: 'Tú eliges qué obras aceptar',
    description:
      'Si estás completo de agenda o el proyecto no encaja con tus gremios, puedes pasar sin compromiso.',
  },
  {
    icon: Handshake,
    title: 'Trato directo con el cliente',
    description:
      'Una vez confirmas disponibilidad, visitas el inmueble, presupuestas y firmas directamente con el cliente.',
  },
] as const;

const PARTNER_STEPS = [
  {
    step: '01',
    title: 'Registra tu empresa o perfil',
    description:
      'Cuéntanos en qué provincias o municipios trabajas y qué tipo de reformas o gremios realizas.',
  },
  {
    step: '02',
    title: 'Te enviamos oportunidades reales',
    description:
      'Cuando entra un proyecto que encaja contigo, te pasamos un resumen claro (sin compromisos) para que confirmes interés.',
  },
  {
    step: '03',
    title: 'Presupuesta y cierra obra',
    description:
      'Acordamos un porcentaje transparente sobre obra cerrada y tú gestionas directamente el contrato y la ejecución.',
  },
] as const;

const PARTNER_FAQS = [
  {
    question: '¿Tiene coste registrarse como empresa colaboradora?',
    answer:
      'No. El alta en nuestra base de colaboradores es gratuita y no implica ninguna cuota fija mensual.',
  },
  {
    question: '¿Qué zonas estáis priorizando ahora mismo?',
    answer:
      'Principalmente Comunidad de Madrid (capital, zona norte y noroeste) y provincia de Alicante, además de Valencia y otras provincias según demanda.',
  },
  {
    question: '¿Enviáis cada solicitud a 10 empresas a la vez?',
    answer:
      'No. Buscamos colaborar con perfiles concretos que encajen por zona y especialidad para que competir por un proyecto tenga sentido real.',
  },
  {
    question: '¿Aceptáis autónomos y gremios concretos además de integrales?',
    answer:
      'Sí. Además de empresas de reformas integrales, colaboramos con especialistas en cocinas, baños, electricidad, fontanería, pintura, tarimas, pladur y aerotermia.',
  },
] as const;

export function CollaboratorsPage({ onNavigate, onOpenPrivacy }: CollaboratorsPageProps) {
  const { config } = useSiteConfig();
  const scrollToForm = () => {
    document.getElementById('colaboradores')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Colaboradores' }]}
        eyebrow="Red de profesionales · Sin cuotas fijas"
        title="¿Tienes una empresa de reformas? Colabora con nosotros"
        subtitle="Conectamos empresas y autónomos de reformas e instalaciones con clientes reales en Madrid, Alicante, Málaga y otras provincias. Sin pagar por clic ni suscripciones mensuales."
        onNavigate={onNavigate}
      />

      {/* Benefits */}
      <section className="bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Por qué colaborar con {config.brandName}
              </p>
              <h2 className="mt-2.5 text-3xl font-bold leading-tight text-[#14263D]">
                Más proyectos cualificados, menos tiempo comercial
              </h2>
            </div>
            <button
              type="button"
              onClick={scrollToForm}
              className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 bg-[#C69A57] px-6 py-2.5 text-sm font-semibold text-[#0e1b2c] transition-colors hover:bg-[#d4ab6b]"
            >
              Ir al formulario de alta
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PARTNER_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="border border-[#14263D]/12 border-t-2 border-t-[#C69A57] bg-[#F5F6F7]/55 p-6"
                >
                  <Icon className="h-6 w-6 text-[#a67c3c]" aria-hidden="true" />
                  <h3 className="mt-4 text-lg font-bold text-[#14263D]">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">{item.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3 Steps */}
      <section className="border-t border-[#14263D]/10 bg-[#14263D] py-16 text-white lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#C69A57]">
              Cómo funciona para empresas
            </p>
            <h2 className="mt-2.5 text-3xl font-bold leading-tight">
              Empieza a recibir oportunidades en 3 pasos
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {PARTNER_STEPS.map((item) => (
              <div key={item.step} className="border border-white/15 bg-white/5 p-6">
                <span className="font-mono text-xs font-bold text-[#C69A57] tabular-nums">
                  Paso {item.step}
                </span>
                <h3 className="mt-2 text-lg font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/80">{item.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/15 pt-6 text-xs text-white/85">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#C69A57]" aria-hidden="true" />
              Sin permanencia
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ClipboardCheck className="h-4 w-4 text-[#C69A57]" aria-hidden="true" />
              Resumen previo del proyecto antes de pasar el contacto
            </span>
          </div>
          <div className="mt-8 border border-[#C69A57]/40 bg-white/5 p-5 text-sm leading-relaxed text-white/90">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#C69A57]">
              Ejemplo orientativo de colaboración
            </p>
            <p className="mt-2">
              Si decides presupuestar una reforma de cocina o vivienda y el cliente finalmente
              contrata contigo (por ejemplo, una obra de 10.000 €), únicamente entonces se aplica el
              porcentaje pactado previamente sobre obra cerrada (emitimos factura clara). Si el
              cliente no acepta el presupuesto, no hay ningún coste para ti.
            </p>
          </div>
        </div>
      </section>

      {/* Registration form */}
      <CollaboratorSection standalone defaultOpen onOpenPrivacy={onOpenPrivacy} />

      {/* FAQ for collaborators */}
      <section className="border-t border-[#14263D]/10 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
              Preguntas frecuentes
            </p>
            <h2 className="mt-2.5 text-3xl font-bold leading-tight text-[#14263D]">
              Dudas habituales de empresas colaboradoras
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
            {PARTNER_FAQS.map((faq) => (
              <div key={faq.question} className="border border-[#14263D]/12 bg-[#F5F6F7]/50 p-6">
                <h3 className="text-base font-bold text-[#14263D]">{faq.question}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5a6470]">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
