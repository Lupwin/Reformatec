import {
  AlertCircle,
  ArrowRight,
  Check,
  Loader2,
  MessageCircle,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import {
  fetchPublicLeadStatus,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_OPTIONS,
  type LeadStatus,
  type PublicLeadStatus,
} from '../services/leadsStore';

interface StatusPageProps {
  onNavigate: (path: string) => void;
}

const STATUS_DESCRIPTIONS: Record<LeadStatus, string> = {
  nuevo: 'Hemos recibido tu solicitud y la estamos revisando.',
  buscando_colaborador:
    'Estamos buscando una empresa colaboradora adecuada en tu zona y especialidad.',
  presupuestado:
    'Tu proyecto ya ha sido trasladado para valoración o cuenta con propuesta en curso.',
  cerrado: 'La gestión de esta solicitud se ha completado o cerrado.',
};

const REFERENCE_PATTERN = /^RF-\d{4}-\d{4,6}$/;

function formatDateTime(date: Date | null): string {
  if (!date) return 'Reciente';
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function StatusPage({ onNavigate }: StatusPageProps) {
  const { config } = useSiteConfig();
  const [referenceInput, setReferenceInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notFoundRef, setNotFoundRef] = useState<string | null>(null);
  const [result, setResult] = useState<PublicLeadStatus | null>(null);

  const performLookup = useCallback(async (rawValue: string) => {
    const normalized = rawValue.trim().toUpperCase();
    setErrorMessage(null);
    setNotFoundRef(null);
    setResult(null);

    if (!normalized) {
      setErrorMessage('Introduce el número de referencia que recibiste en tu correo.');
      return;
    }

    if (!REFERENCE_PATTERN.test(normalized)) {
      setErrorMessage('El formato debe ser similar a RF-2026-0001.');
      return;
    }

    setLoading(true);
    try {
      const found = await fetchPublicLeadStatus(normalized);
      if (!found) {
        setNotFoundRef(normalized);
        return;
      }
      setResult(found);
    } catch {
      setErrorMessage(
        'No hemos podido consultar el estado en este momento. Inténtalo de nuevo en unos minutos.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref');
    if (refParam) {
      const normalized = refParam.trim().toUpperCase();
      setReferenceInput(normalized);
      if (REFERENCE_PATTERN.test(normalized)) {
        void performLookup(normalized);
      }
    }
  }, [performLookup]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalized = referenceInput.trim().toUpperCase();
    if (typeof window !== 'undefined' && REFERENCE_PATTERN.test(normalized)) {
      const nextUrl = `/estado?ref=${encodeURIComponent(normalized)}`;
      window.history.replaceState(null, '', nextUrl);
    }
    void performLookup(normalized);
  };

  const currentStepIndex = result ? LEAD_STATUS_OPTIONS.indexOf(result.status) : -1;

  const whatsappQueryUrl = result
    ? `https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(
        `Hola, quiero consultar sobre mi solicitud de reforma con referencia ${result.referenceId}.`,
      )}`
    : `https://wa.me/${config.whatsappNumber}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Consultar estado' }]}
        eyebrow="Seguimiento de solicitud"
        title="Consulta el estado de tu proyecto"
        subtitle="Introduce el número de referencia que recibiste al enviar tu solicitud (por ejemplo, RF-2026-0001) para comprobar en qué fase se encuentra."
        onNavigate={onNavigate}
      />

      <section className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto max-w-[820px] px-5 sm:px-8">
          <form
            onSubmit={handleSubmit}
            noValidate
            className="border border-[#14263D]/12 bg-white p-6 sm:p-8"
          >
            <label
              htmlFor="status-reference-input"
              className="block text-sm font-semibold text-[#14263D]"
            >
              Número de referencia
            </label>
            <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5a6470]"
                  aria-hidden="true"
                />
                <input
                  id="status-reference-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Ej. RF-2026-0001"
                  value={referenceInput}
                  onChange={(e) => {
                    setReferenceInput(e.target.value.toUpperCase());
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="min-h-[48px] w-full border border-[#14263D]/20 bg-white py-3 pl-10 pr-4 font-mono text-sm font-semibold uppercase tracking-wide text-[#14263D] placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-[#5a6470]/80 focus:border-[#005AA7] focus:outline-none focus:ring-2 focus:ring-[#005AA7]/20"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {loading ? 'Consultando…' : 'Consultar estado'}
              </button>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-[#5a6470]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#a67c3c]" aria-hidden="true" />
              Por privacidad, esta consulta solo muestra la fase actual y el tipo de reforma, nunca
              datos personales.
            </p>
          </form>

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 flex items-start gap-3 border border-[#9b1c1c]/30 bg-[#fef2f2] p-4 text-sm text-[#7f1d1d]"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {notFoundRef && (
            <div
              role="status"
              className="mt-6 border border-[#C69A57]/60 bg-[#faf7f1] p-6 sm:p-8"
            >
              <h2 className="text-lg font-bold text-[#14263D]">
                No encontramos la referencia {notFoundRef}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#333333]">
                Comprueba que el código coincide exactamente con el del correo de confirmación. Las
                solicitudes enviadas hace tiempo podrían no estar todavía disponibles en la consulta
                automática.
              </p>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <a
                  href={`https://wa.me/${config.whatsappNumber}?text=${encodeURIComponent(
                    `Hola, no encuentro el estado de mi referencia ${notFoundRef}. ¿Podéis revisarla?`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Escribir por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/contacto')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center border border-[#14263D]/25 bg-white px-5 py-2.5 text-sm font-semibold text-[#14263D] transition-colors hover:border-[#14263D]"
                >
                  Ir a contacto
                </button>
              </div>
            </div>
          )}

          {result && (
            <div
              role="status"
              aria-live="polite"
              className="mt-6 border border-[#14263D]/12 border-t-2 border-t-[#C69A57] bg-white p-6 sm:p-9"
            >
              <div className="flex flex-col gap-4 border-b border-[#14263D]/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#a67c3c]">
                    Referencia consultada
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#14263D] tabular-nums">
                    {result.referenceId}
                  </p>
                  {result.serviceType && (
                    <p className="mt-1 text-sm text-[#5a6470]">
                      Tipo de proyecto:{' '}
                      <span className="font-semibold text-[#14263D]">{result.serviceType}</span>
                    </p>
                  )}
                </div>

                <div className="sm:text-right">
                  <p className="text-xs text-[#5a6470]">Estado actual</p>
                  <p className="mt-1 inline-block border border-[#005AA7]/35 bg-[#f2f7fc] px-3 py-1 text-sm font-semibold text-[#005AA7]">
                    {result.status === 'nuevo' ? 'Recibida' : LEAD_STATUS_LABELS[result.status]}
                  </p>
                  <p className="mt-1.5 text-xs text-[#5a6470]">
                    Actualizado: {formatDateTime(result.updatedAt)}
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5a6470]">
                  Fases del seguimiento
                </p>
                <ol className="mt-5 space-y-5">
                  {LEAD_STATUS_OPTIONS.map((stepKey, idx) => {
                    const isCompleted = idx < currentStepIndex;
                    const isCurrent = idx === currentStepIndex;
                    const label = stepKey === 'nuevo' ? 'Recibida' : LEAD_STATUS_LABELS[stepKey];

                    return (
                      <li key={stepKey} className="flex items-start gap-4">
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border text-xs font-bold tabular-nums ${
                            isCompleted
                              ? 'border-[#15803d] bg-[#15803d] text-white'
                              : isCurrent
                                ? 'border-[#C69A57] bg-[#14263D] text-[#C69A57]'
                                : 'border-[#14263D]/20 bg-[#F5F6F7] text-[#5a6470]'
                          }`}
                          aria-hidden="true"
                        >
                          {isCompleted ? <Check className="h-4 w-4" /> : idx + 1}
                        </span>
                        <div className="flex-1 pt-0.5">
                          <p
                            className={`text-sm font-bold ${
                              isCurrent || isCompleted ? 'text-[#14263D]' : 'text-[#5a6470]'
                            }`}
                          >
                            {label}
                            {isCurrent && (
                              <span className="ml-2 text-xs font-semibold text-[#a67c3c]">
                                (Fase actual)
                              </span>
                            )}
                          </p>
                          <p
                            className={`mt-1 text-sm leading-relaxed ${
                              isCurrent ? 'text-[#333333]' : 'text-[#5a6470]'
                            }`}
                          >
                            {STATUS_DESCRIPTIONS[stepKey]}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>

                {(typeof result.progressPercent === 'number' ||
                  typeof result.approvedAddonsCount === 'number' ||
                  typeof result.pendingAddonsCount === 'number' ||
                  result.publicNote ||
                  result.milestonesJson) && (
                  <div className="mt-7 space-y-4 border-t border-[#14263D]/10 pt-5">
                    {typeof result.progressPercent === 'number' && (
                      <div>
                        <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[#14263D]">
                          <span>Progreso de obra</span>
                          <span className="tabular-nums">{result.progressPercent}%</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden bg-[#14263D]/10">
                          <div
                            className="h-full bg-[#005AA7] transition-all"
                            style={{ width: `${Math.min(100, Math.max(0, result.progressPercent))}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {(typeof result.approvedAddonsCount === 'number' ||
                      typeof result.pendingAddonsCount === 'number') && (
                      <div className="flex flex-wrap gap-2 text-xs">
                        {typeof result.approvedAddonsCount === 'number' && (
                          <span className="border border-[#15803d]/30 bg-[#f4fbf6] px-2.5 py-1 font-semibold text-[#15803d]">
                            Ampliaciones aprobadas: {result.approvedAddonsCount}
                          </span>
                        )}
                        {typeof result.pendingAddonsCount === 'number' &&
                          result.pendingAddonsCount > 0 && (
                            <span className="border border-[#C69A57]/45 bg-[#faf4e8] px-2.5 py-1 font-semibold text-[#8a6328]">
                              Ampliaciones pendientes: {result.pendingAddonsCount}
                            </span>
                          )}
                      </div>
                    )}

                    {result.publicNote && (
                      <div className="border border-[#005AA7]/20 bg-[#eef5fb] px-4 py-3 text-xs text-[#14263D]">
                        <strong className="font-semibold">Nota de seguimiento: </strong>
                        {result.publicNote}
                      </div>
                    )}

                    {(() => {
                      if (!result.milestonesJson) return null;
                      try {
                        const list = JSON.parse(result.milestonesJson) as Array<{
                          phase?: string;
                          title?: string;
                          date?: string;
                          completed?: boolean;
                        }>;
                        if (!Array.isArray(list) || list.length === 0) return null;
                        return (
                          <div className="space-y-2">
                            <p className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                              Hitos de la reforma
                            </p>
                            <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/12 bg-[#F5F6F7]">
                              {list.map((m, i) => (
                                <li
                                  key={i}
                                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`inline-block h-2.5 w-2.5 shrink-0 ${
                                        m.completed ? 'bg-[#15803d]' : 'bg-[#14263D]/25'
                                      }`}
                                    />
                                    <span className="font-semibold text-[#14263D]">
                                      {m.phase ? `${m.phase}: ` : ''}
                                      {m.title}
                                    </span>
                                  </div>
                                  <span className="shrink-0 text-[11px] text-[#5a6470]">
                                    {m.date || (m.completed ? 'Completado' : 'Pendiente')}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      } catch {
                        return null;
                      }
                    })()}
                  </div>
                )}
              </div>

              <div className="mt-8 flex flex-col gap-3 border-t border-[#14263D]/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-[#5a6470]">
                  ¿Necesitas añadir un dato, fotos o una duda sobre tu referencia?
                </p>
                <a
                  href={whatsappQueryUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Escribir por WhatsApp
                </a>
              </div>
            </div>
          )}

          {!result && !notFoundRef && (
            <div className="mt-8 flex flex-col items-start justify-between gap-4 border border-[#14263D]/10 bg-white p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-sm font-bold text-[#14263D]">
                  ¿Todavía no tienes número de referencia?
                </p>
                <p className="mt-1 text-xs text-[#5a6470]">
                  Envíanos los detalles de tu reforma y te asignaremos una referencia al instante.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/contacto')}
                className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 border border-[#14263D] bg-white px-5 py-2 text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#14263D] hover:text-white"
              >
                Solicitar presupuesto
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
