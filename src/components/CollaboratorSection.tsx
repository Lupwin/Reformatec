import { AlertCircle, ArrowRight, CheckCircle2, ChevronDown, Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import {
  type CollaboratorEntityType,
  createPublicCollaborator,
  ENTITY_TYPE_LABELS,
  ENTITY_TYPE_OPTIONS,
} from '../services/collaboratorsStore';
import { getLeadAttribution } from '../utils/attribution';
import { useSiteConfig } from './SiteConfigProvider';

interface CollaboratorSectionProps {
  onOpenPrivacy: () => void;
  defaultOpen?: boolean;
  standalone?: boolean;
}

export function CollaboratorSection({
  onOpenPrivacy,
  defaultOpen = false,
  standalone = false,
}: CollaboratorSectionProps) {
  const { config: siteConfig } = useSiteConfig();
  const legalOwnerName = siteConfig.legalOwnerName.trim() || siteConfig.brandName;
  const legalOwnerId = siteConfig.legalOwnerId.trim();
  const legalOwnerCity = siteConfig.legalOwnerCity.trim();
  const legalContactEmail = siteConfig.contactEmail.trim() || SITE_CONFIG.contactEmail;
  const legalOwnerDetails = [
    siteConfig.brandName,
    legalOwnerId ? `NIF / NIE / CIF ${legalOwnerId}` : '',
    legalOwnerCity,
  ]
    .filter(Boolean)
    .join(', ');

  const [formOpen, setFormOpen] = useState(defaultOpen || standalone);
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [provinces, setProvinces] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [entityType, setEntityType] = useState<CollaboratorEntityType | ''>('');
  const [monthlyCapacity, setMonthlyCapacity] = useState('');
  const [website, setWebsite] = useState('');
  const [hasInsurance, setHasInsurance] = useState(false);
  const [message, setMessage] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [startedAt] = useState<number>(() => Date.now());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (websiteUrl.trim().length > 0) {
      setError('No se pudo procesar la solicitud.');
      return;
    }

    if (companyName.trim().length < 2 || contactName.trim().length < 2) {
      setError('Indica el nombre de tu empresa y persona de contacto.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9 || !/^[+\d\s().-]+$/.test(phone.trim())) {
      setError('Introduce un teléfono válido (al menos 9 dígitos).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Introduce un correo electrónico válido.');
      return;
    }
    if (provinces.trim().length < 2 || specialties.trim().length < 2) {
      setError('Indica las zonas donde trabajas y tus especialidades principales.');
      return;
    }
    if (!privacyAccepted) {
      setError('Debes aceptar la política de privacidad para enviar tus datos.');
      return;
    }

    setSubmitting(true);
    let savedInDb = false;
    const collabSource = getLeadAttribution('Colaboradores');

    const payloadBase = {
      companyName: companyName.trim(),
      contactName: contactName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      provinces: provinces.trim(),
      specialties: specialties.trim(),
      entityType: entityType || undefined,
      monthlyCapacity: monthlyCapacity.trim() || undefined,
      website: website.trim() || undefined,
      hasInsurance: hasInsurance ? true : undefined,
      source: collabSource,
      message: message.trim(),
      privacyAccepted: true as const,
    };

    try {
      await createPublicCollaborator(payloadBase);
      savedInDb = true;
    } catch {
      console.warn('Collaborator persistence failed.');
    }

    try {
      const res = await fetch('/api/collaborators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payloadBase,
          website_url: websiteUrl,
          startedAt,
        }),
      });

      const payload = await res.json().catch(() => null);
      if (savedInDb || res.ok) {
        setConfirmationSent(Boolean(payload?.collaboratorConfirmationSent));
        setSubmitted(true);
        setCompanyName('');
        setContactName('');
        setPhone('');
        setEmail('');
        setProvinces('');
        setSpecialties('');
        setEntityType('');
        setMonthlyCapacity('');
        setWebsite('');
        setHasInsurance(false);
        setMessage('');
        setPrivacyAccepted(false);
        return;
      }

      setError('No pudimos enviar tus datos en este momento. Inténtalo de nuevo o escríbenos por correo.');
    } catch {
      if (savedInDb) {
        setSubmitted(true);
        return;
      }
      setError('Error de conexión al enviar tus datos. Comprueba tu red e inténtalo de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    'w-full border border-[#14263D]/18 bg-white px-4 py-2.5 text-sm text-[#14263D] placeholder:text-[#5a6470]/80 focus:border-[#005AA7] focus:outline-none focus:ring-2 focus:ring-[#005AA7]/20';

  return (
    <section
      id="colaboradores"
      className={
        standalone
          ? 'bg-[#F5F6F7] py-16 lg:py-20'
          : 'border-t border-[#14263D]/10 bg-[#F5F6F7] py-16 lg:py-20'
      }
    >
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
        {!standalone && (
          <div className="flex flex-col items-start justify-between gap-6 border border-[#14263D]/12 bg-white p-7 sm:p-9 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#a67c3c]">
                Red de profesionales
              </p>
              <h2 className="mt-2 text-2xl font-bold leading-tight text-[#14263D] sm:text-3xl">
                ¿Tienes una empresa de reformas? Colabora con nosotros
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#5a6470] sm:text-base">
                Buscamos empresas y autónomos de reformas e instalaciones en Madrid, Alicante, Málaga y
                cualquier provincia de España para derivar proyectos acordes a su zona y especialidad.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setFormOpen((v) => !v);
                setSubmitted(false);
                setError(null);
              }}
              aria-expanded={formOpen}
              className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap border border-[#14263D] bg-[#14263D] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
            >
              {formOpen ? 'Ocultar formulario' : 'Quiero colaborar'}
              {formOpen ? (
                <ChevronDown className="h-4 w-4 rotate-180" aria-hidden="true" />
              ) : (
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        )}

        {(formOpen || standalone) && (
          <div
            className={
              standalone
                ? 'border border-[#14263D]/12 bg-white p-7 sm:p-9 lg:p-10'
                : 'border-x border-b border-[#14263D]/12 bg-white p-7 sm:p-9'
            }
          >
            {standalone && (
              <div className="mb-6 border-b border-[#14263D]/10 pb-5">
                <h2 className="text-xl font-bold text-[#14263D] sm:text-2xl">
                  Alta de empresa o profesional colaborador
                </h2>
                <p className="mt-1.5 text-sm text-[#5a6470]">
                  Completa tus datos y te contactaremos cuando surjan proyectos que encajen con tu
                  zona y especialidad.
                </p>
              </div>
            )}
            {submitted ? (
              <div className="flex items-start gap-3 border border-[#15803d]/30 bg-[#f4fbf6] p-6">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#15803d]" aria-hidden="true" />
                <div>
                  <h3 className="text-lg font-bold text-[#14263D]">
                    ¡Gracias por tu interés en colaborar!
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#333333]">
                    Hemos guardado los datos de tu empresa. Cuando surjan proyectos acordes a tu
                    zona y especialidad, nos pondremos en contacto contigo.
                  </p>
                  {confirmationSent && (
                    <p className="mt-2 text-xs text-[#5a6470]">
                      También te hemos enviado un correo de confirmación con el resumen de los datos
                      recibidos.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} noValidate>
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
                  <label htmlFor="collab_website_url">No rellenar</label>
                  <input
                    id="collab_website_url"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <label htmlFor="collabCompany" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Empresa o nombre comercial <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabCompany"
                      type="text"
                      maxLength={160}
                      placeholder="Ej. Reformas Norte S.L."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabContact" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Persona de contacto <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabContact"
                      type="text"
                      maxLength={120}
                      placeholder="Tu nombre"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabPhone" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Teléfono <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabPhone"
                      type="tel"
                      maxLength={30}
                      placeholder="Ej. 600 000 000"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className={`${inputBase} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabEmail" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Correo electrónico <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabEmail"
                      type="email"
                      maxLength={160}
                      placeholder="contacto@tuempresa.es"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabProvinces" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Provincias o zonas <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabProvinces"
                      type="text"
                      maxLength={200}
                      placeholder="Ej. Madrid norte, Alicante..."
                      value={provinces}
                      onChange={(e) => setProvinces(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabSpecialties" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Especialidades <span className="text-[#a67c3c]">*</span>
                    </label>
                    <input
                      id="collabSpecialties"
                      type="text"
                      maxLength={300}
                      placeholder="Ej. Integrales, cocinas, baños, fontanería"
                      value={specialties}
                      onChange={(e) => setSpecialties(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabEntityType" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Tipo de perfil <span className="font-normal text-[#5a6470]">(opcional)</span>
                    </label>
                    <select
                      id="collabEntityType"
                      value={entityType}
                      onChange={(e) => setEntityType(e.target.value as CollaboratorEntityType | '')}
                      className={inputBase}
                    >
                      <option value="">Selecciona…</option>
                      {ENTITY_TYPE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {ENTITY_TYPE_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="collabCapacity" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Capacidad mensual <span className="font-normal text-[#5a6470]">(opcional)</span>
                    </label>
                    <input
                      id="collabCapacity"
                      type="text"
                      maxLength={60}
                      placeholder="Ej. 2-3 obras al mes"
                      value={monthlyCapacity}
                      onChange={(e) => setMonthlyCapacity(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div>
                    <label htmlFor="collabWebsite" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Web o Instagram <span className="font-normal text-[#5a6470]">(opcional)</span>
                    </label>
                    <input
                      id="collabWebsite"
                      type="text"
                      maxLength={200}
                      placeholder="Ej. @tuempresa o tuweb.es"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      className={inputBase}
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#333333]">
                      <input
                        type="checkbox"
                        checked={hasInsurance}
                        onChange={(e) => setHasInsurance(e.target.checked)}
                        className="h-4 w-4 shrink-0 cursor-pointer accent-[#14263D]"
                      />
                      <span>
                        Confirmo que estoy dado de alta y cuento con seguro de responsabilidad civil
                        (RC) en vigor. <span className="text-[#5a6470]">(Recomendado)</span>
                      </span>
                    </label>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label htmlFor="collabMessage" className="mb-1 block text-xs font-semibold text-[#14263D]">
                      Breve presentación <span className="font-normal text-[#5a6470]">(opcional)</span>
                    </label>
                    <textarea
                      id="collabMessage"
                      rows={2}
                      maxLength={2000}
                      placeholder="Tipo de proyectos que atendéis habitualmente, equipo propio, referencias de obras..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className={`${inputBase} resize-y`}
                    />
                  </div>
                </div>

                {/* First-layer RGPD disclosure */}
                <div className="mt-5 border border-[#14263D]/10 bg-[#F5F6F7] p-4 text-xs leading-relaxed text-[#333333]">
                  <p className="font-semibold text-[#14263D]">Información básica sobre protección de datos</p>
                  <p className="mt-1.5">
                    <strong>Responsable:</strong> {legalOwnerName}
                    {legalOwnerDetails ? ` (${legalOwnerDetails})` : ''}.{' '}
                    <strong>Finalidad:</strong> valorar el alta en la red de colaboradores y
                    contactarte cuando surjan proyectos acordes a tu zona y especialidad.{' '}
                    <strong>Destinatarios:</strong> no se ceden a terceros ajenos a la gestión
                    comercial de las solicitudes. <strong>Derechos:</strong> acceso, rectificación,
                    supresión y demás derechos RGPD escribiendo a {legalContactEmail}.
                  </p>
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs text-[#14263D]">
                    <input
                      type="checkbox"
                      checked={privacyAccepted}
                      onChange={(e) => setPrivacyAccepted(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#14263D]"
                    />
                    <span>
                      He leído la información sobre protección de datos y acepto la{' '}
                      <button
                        type="button"
                        onClick={onOpenPrivacy}
                        className="cursor-pointer font-semibold text-[#005AA7] underline underline-offset-2"
                      >
                        Política de privacidad
                      </button>{' '}
                      para gestionar los datos de mi empresa con fines de colaboración comercial.
                    </span>
                  </label>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mt-4 flex items-start gap-2.5 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3 text-xs text-[#7f1d1d]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <p>{error}</p>
                  </div>
                )}

                <div className="mt-5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-7 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756] disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    Enviar datos de colaboración
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
