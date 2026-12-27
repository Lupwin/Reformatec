import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Loader2,
  Mail,
  MessageCircle,
  Paperclip,
  ShieldCheck,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, type RefObject, useEffect, useState } from 'react';
import {
  BUDGET_OPTIONS,
  MUNICIPALITY_SUGGESTIONS,
  SERVICE_OPTIONS,
  type ServiceOption,
  SITE_CONFIG,
  TIMELINE_OPTIONS,
} from '../config/site';
import { createLeadWithSequentialRef } from '../services/leadsStore';
import { trackLeadConversion } from '../utils/analytics';
import { getLeadAttribution } from '../utils/attribution';
import { prepareLeadAttachment } from '../utils/imageCompression';
import { useSiteConfig } from './SiteConfigProvider';

const DRAFT_STORAGE_KEY = 'reformatec_lead_draft_v1';
const MAX_ATTACHMENTS = 3;
const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

interface PendingAttachment {
  id: string;
  filename: string;
  contentType: (typeof ALLOWED_MIME_TYPES)[number];
  sizeBytes: number;
  contentBase64: string;
  compressed?: boolean;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface LeadFormProps {
  selectedService: ServiceOption;
  onServiceChange: (service: ServiceOption) => void;
  locationPrefill: string;
  descriptionPrefill: string;
  budgetPrefill?: string;
  surfaceM2Prefill?: string;
  descriptionRef?: RefObject<HTMLTextAreaElement | null>;
  onOpenPrivacy: () => void;
  onNavigate?: (path: string) => void;
}

interface SubmitFeedback {
  type: 'success' | 'not_configured' | 'partial' | 'error';
  message: string;
  referenceId?: string;
  clientConfirmationSent?: boolean;
  dbWarning?: boolean;
}

export function LeadForm({
  selectedService,
  onServiceChange,
  locationPrefill,
  descriptionPrefill,
  budgetPrefill,
  surfaceM2Prefill,
  descriptionRef,
  onOpenPrivacy,
  onNavigate,
}: LeadFormProps) {
  const { config: siteConfig } = useSiteConfig();
  const isDirect = siteConfig.businessMode === 'ejecucion_directa';
  const waDigits = (siteConfig.whatsappNumber || SITE_CONFIG.whatsappNumber).replace(/\D/g, '');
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

  const [location, setLocation] = useState(locationPrefill);
  const [surfaceM2, setSurfaceM2] = useState(surfaceM2Prefill || '');
  const [timeline, setTimeline] = useState<string>(TIMELINE_OPTIONS[1]);
  const [budget, setBudget] = useState<string>(budgetPrefill || BUDGET_OPTIONS[4]);
  const [description, setDescription] = useState(descriptionPrefill);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [websiteUrl, setWebsiteUrl] = useState(''); // Honeypot
  const [startedAt] = useState<number>(() => Date.now());

  const [step, setStep] = useState<1 | 2>(1);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<SubmitFeedback | null>(null);

  useEffect(() => {
    if (locationPrefill) {
      setLocation(locationPrefill);
    }
  }, [locationPrefill]);

  useEffect(() => {
    if (descriptionPrefill) {
      setDescription(descriptionPrefill);
    }
  }, [descriptionPrefill]);

  useEffect(() => {
    if (budgetPrefill && (BUDGET_OPTIONS as readonly string[]).includes(budgetPrefill)) {
      setBudget(budgetPrefill);
    }
  }, [budgetPrefill]);

  useEffect(() => {
    if (surfaceM2Prefill) {
      setSurfaceM2(surfaceM2Prefill);
    }
  }, [surfaceM2Prefill]);

  // Restore draft once on mount (prefills take precedence when present)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<{
        serviceType: string;
        location: string;
        surfaceM2: string;
        timeline: string;
        budget: string;
        description: string;
        name: string;
        phone: string;
        email: string;
      }>;
      if (
        !descriptionPrefill &&
        draft.serviceType &&
        (SERVICE_OPTIONS as readonly string[]).includes(draft.serviceType)
      ) {
        onServiceChange(draft.serviceType as ServiceOption);
      }
      if (!locationPrefill && draft.location) setLocation(draft.location);
      if (!surfaceM2Prefill && draft.surfaceM2) setSurfaceM2(draft.surfaceM2);
      if (draft.timeline && (TIMELINE_OPTIONS as readonly string[]).includes(draft.timeline)) {
        setTimeline(draft.timeline);
      }
      if (!budgetPrefill && draft.budget && (BUDGET_OPTIONS as readonly string[]).includes(draft.budget)) {
        setBudget(draft.budget);
      }
      if (!descriptionPrefill && draft.description) setDescription(draft.description);
      if (draft.name) setName(draft.name);
      if (draft.phone) setPhone(draft.phone);
      if (draft.email) setEmail(draft.email);
    } catch {
      // Ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save draft automatically as the visitor fills the form
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!location && !surfaceM2 && !description && !name && !phone && !email) return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          serviceType: selectedService,
          location,
          surfaceM2,
          timeline,
          budget,
          description,
          name,
          phone,
          email,
        }),
      );
    } catch {
      // Ignore storage errors
    }
  }, [selectedService, location, surfaceM2, timeline, budget, description, name, phone, email]);

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    setAttachmentError(null);
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS - attachments.length;
    if (remainingSlots <= 0) {
      setAttachmentError(`Puedes adjuntar como máximo ${MAX_ATTACHMENTS} archivos.`);
      return;
    }

    const toProcess = selected.slice(0, remainingSlots);
    const added: PendingAttachment[] = [];
    for (const file of toProcess) {
      if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(file.type)) {
        setAttachmentError('Solo se permiten imágenes JPG, PNG, WebP o planos en PDF.');
        continue;
      }
      if (file.size > MAX_SINGLE_FILE_BYTES) {
        setAttachmentError(`"${file.name}" supera el límite de 5 MB por archivo.`);
        continue;
      }
      if (file.type === 'application/pdf' && file.size > 2.5 * 1024 * 1024) {
        setAttachmentError(`El PDF "${file.name}" supera el límite de 2,5 MB.`);
        continue;
      }
      try {
        const prepared = await prepareLeadAttachment(file);
        added.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          filename: prepared.filename,
          contentType: prepared.contentType,
          sizeBytes: prepared.sizeBytes,
          contentBase64: prepared.contentBase64,
          compressed: prepared.compressed,
        });
      } catch {
        setAttachmentError(`No se pudo cargar "${file.name}".`);
      }
    }

    if (selected.length > remainingSlots) {
      setAttachmentError(`Se han añadido solo ${remainingSlots} archivo(s) (máximo ${MAX_ATTACHMENTS}).`);
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
    setAttachmentError(null);
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!location.trim() || location.trim().length < 2) {
      errors.location = 'Indica la localidad o el código postal.';
    }
    if (surfaceM2.trim()) {
      const num = Number(surfaceM2.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0 || num > 10000) {
        errors.surfaceM2 = 'Introduce una superficie válida en m² (entre 1 y 10.000).';
      }
    }
    if (!description.trim() || description.trim().length < 10) {
      errors.description = 'Cuéntanos brevemente tu proyecto (mínimo 10 caracteres).';
    }
    if (!name.trim() || name.trim().length < 2) {
      errors.name = 'Introduce tu nombre.';
    }
    const digits = phone.replace(/\D/g, '');
    if (!phone.trim() || digits.length < 9 || !/^[+\d\s().-]+$/.test(phone.trim())) {
      errors.phone = 'Introduce un número de teléfono válido (al menos 9 dígitos).';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Introduce un correo electrónico válido.';
    }
    if (!privacyAccepted) {
      errors.privacyAccepted = 'Debes aceptar la política de privacidad para enviar la solicitud.';
    }
    return errors;
  };

  const validateStepOne = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!location.trim() || location.trim().length < 2) {
      errors.location = 'Indica la localidad o el código postal.';
    }
    if (surfaceM2.trim()) {
      const num = Number(surfaceM2.replace(',', '.'));
      if (!Number.isFinite(num) || num <= 0 || num > 10000) {
        errors.surfaceM2 = 'Introduce una superficie válida en m² (entre 1 y 10.000).';
      }
    }
    return errors;
  };

  const handleNextStep = () => {
    setFeedback(null);
    const errors = validateStepOne();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setStep(2);
    window.setTimeout(() => {
      descriptionRef?.current?.focus({ preventScroll: true });
    }, 50);
  };

  const resetFormFields = () => {
    setStep(1);
    setFieldErrors({});
    setLocation('');
    setSurfaceM2('');
    setDescription('');
    setName('');
    setPhone('');
    setEmail('');
    setPrivacyAccepted(false);
    setAttachments([]);
    setAttachmentError(null);
    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    const clientErrors = validateClient();
    setFieldErrors(clientErrors);
    if (Object.keys(clientErrors).length > 0) {
      if (clientErrors.location || clientErrors.surfaceM2) {
        setStep(1);
      }
      setFeedback({
        type: 'error',
        message: 'Revisa los campos marcados antes de enviar tu solicitud.',
      });
      return;
    }

    // Do not persist obvious honeypot spam in Firestore
    if (websiteUrl.trim().length > 0) {
      setFeedback({
        type: 'error',
        message: 'No se pudo procesar la solicitud. Inténtalo de nuevo.',
      });
      return;
    }

    setSubmitting(true);
    let savedReferenceId: string | undefined;
    let dbWriteFailed = false;

    try {
      // 1. Store atomically in Firestore to obtain sequential reference RF-YYYY-NNNN
      const parsedSurface = surfaceM2.trim()
        ? Number(surfaceM2.trim().replace(',', '.'))
        : undefined;

      const fromCalculator =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('origen') === 'calculadora';
      const leadSource = getLeadAttribution(fromCalculator ? 'Calculadora' : undefined);
      const attachmentsCount = attachments.length;

      try {
        const saved = await createLeadWithSequentialRef({
          serviceType: selectedService,
          location: location.trim(),
          surfaceM2: parsedSurface,
          timeline,
          budget,
          description: description.trim(),
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          privacyAccepted: true,
          source: leadSource,
          attachmentsCount,
        });
        savedReferenceId = saved.referenceId;
      } catch (dbErr) {
        const rawMsg = dbErr instanceof Error ? dbErr.message : '';
        if (rawMsg.toLowerCase().includes('quota exceeded')) {
          setFeedback({
            type: 'error',
            message:
              'El sistema de registro temporalmente ha alcanzado su límite diario. Puedes enviarnos tu solicitud directamente por WhatsApp o correo electrónico.',
          });
          return;
        }
        // Keep honest behavior: surface warning to user if DB registration did not succeed
        dbWriteFailed = true;
        console.error('Lead persistence failed before email dispatch.');
      }

      // 2. Deliver notification & confirmation emails with the sequential reference and attribution
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType: selectedService,
          location: location.trim(),
          surfaceM2: surfaceM2.trim() || undefined,
          timeline,
          budget,
          description: description.trim(),
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          privacyAccepted,
          referenceId: savedReferenceId,
          source: leadSource,
          attachmentsCount,
          attachments:
            attachments.length > 0
              ? attachments.map(({ filename, contentType, contentBase64 }) => ({
                  filename,
                  contentType,
                  contentBase64,
                }))
              : undefined,
          website_url: websiteUrl,
          startedAt,
        }),
      });

      const payload = await response.json().catch(() => null);

      if (response.ok && payload?.sent === true) {
        const finalRefId =
          savedReferenceId ||
          (typeof payload?.referenceId === 'string' ? payload.referenceId : undefined);
        trackLeadConversion(siteConfig.tracking, {
          serviceType: selectedService,
          location: location.trim(),
          referenceId: finalRefId,
        });
        setFeedback({
          type: 'success',
          message:
            'Hemos recibido tu solicitud. Revisaremos la información de tu proyecto para estudiar cómo podemos ayudarte.',
          referenceId: finalRefId,
          clientConfirmationSent: Boolean(payload?.clientConfirmationSent),
          dbWarning: dbWriteFailed,
        });
        resetFormFields();
        return;
      }

      if (savedReferenceId) {
        setFeedback({
          type: 'partial',
          referenceId: savedReferenceId,
          message:
            payload?.message ||
            'Tu solicitud ha quedado registrada con su número de referencia, pero el aviso automático por correo no se pudo enviar en este momento.',
        });
        return;
      }

      if (payload?.code === 'EMAIL_NOT_CONFIGURED' || response.status === 503) {
        setFeedback({
          type: 'not_configured',
          message:
            'El envío automático por correo desde el servidor todavía no está conectado. Puedes enviarnos tu solicitud completa ahora mismo por WhatsApp o abriendo tu correo con todos los datos rellenados.',
        });
        return;
      }

      if (payload?.fieldErrors && typeof payload.fieldErrors === 'object') {
        setFieldErrors(payload.fieldErrors);
      }

      setFeedback({
        type: 'error',
        message:
          payload?.message ||
          'No hemos podido enviar tu solicitud en este momento. Inténtalo de nuevo en unos minutos.',
      });
    } catch {
      if (savedReferenceId) {
        setFeedback({
          type: 'partial',
          referenceId: savedReferenceId,
          message:
            'Tu solicitud ha quedado registrada con su número de referencia, pero hubo un error de conexión al enviar el aviso por correo.',
        });
      } else {
        setFeedback({
          type: 'error',
          message:
            'Ha ocurrido un error de conexión al enviar tu solicitud. Comprueba tu red e inténtalo de nuevo.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    'w-full border border-[#14263D]/18 bg-white px-4 py-3 text-sm text-[#14263D] placeholder:text-[#5a6470]/80 transition-colors focus:border-[#005AA7] focus:outline-none focus:ring-2 focus:ring-[#005AA7]/20';
  const labelBase = 'mb-1.5 block text-sm font-semibold text-[#14263D]';
  const errorText = 'mt-1.5 text-xs font-medium text-[#9b1c1c]';

  if (feedback?.type === 'success') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="border border-[#15803d]/30 bg-[#f4fbf6] p-8 sm:p-10"
      >
        <div className="flex items-start gap-4">
          <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-[#15803d]" aria-hidden="true" />
          <div>
            <h3 className="text-2xl font-bold text-[#14263D]">
              ¡Gracias por contactar con {siteConfig.brandName}!
            </h3>
            <p className="mt-3 text-base leading-relaxed text-[#333333]">
              {feedback.message}
            </p>
            {feedback.referenceId && (
              <p className="mt-3 text-sm font-semibold text-[#14263D] tabular-nums">
                Referencia de tu solicitud: {feedback.referenceId}
              </p>
            )}
            {feedback.clientConfirmationSent && (
              <p className="mt-1.5 text-sm text-[#5a6470]">
                También te hemos enviado un correo de confirmación con el resumen de tu proyecto.
              </p>
            )}
            {feedback.dbWarning && (
              <p className="mt-2.5 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-xs text-[#7c5316]">
                Aviso: tu correo sí nos ha llegado correctamente, aunque no se pudo guardar el
                número de seguimiento en línea en este momento. Guarda este correo o escríbenos por
                WhatsApp si deseas consultar el estado.
              </p>
            )}
            <p className="mt-4 text-sm text-[#5a6470]">
              {isDirect
                ? `Recuerda que en ${siteConfig.brandName} elaboramos tu presupuesto de forma gratuita y sin compromiso.`
                : `Recuerda que ${siteConfig.brandName} facilita el contacto con empresas colaboradoras y que la solicitud inicial es gratuita y sin compromiso.`}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {feedback.referenceId && !feedback.dbWarning && (
                <a
                  href={`/estado?ref=${encodeURIComponent(feedback.referenceId)}`}
                  onClick={(e) => {
                    if (!onNavigate) return;
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    onNavigate(`/estado?ref=${encodeURIComponent(feedback.referenceId!)}`);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 bg-[#14263D] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
                >
                  Consultar estado de mi solicitud
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="min-h-[42px] cursor-pointer border border-[#14263D]/25 bg-white px-5 py-2.5 text-sm font-semibold text-[#14263D] transition-colors hover:bg-[#F5F6F7]"
              >
                Enviar otra solicitud
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const formattedSummary = [
    `Hola, he rellenado el formulario en la web de ${siteConfig.brandName}:`,
    ...(feedback?.referenceId ? [`Referencia: ${feedback.referenceId}`] : []),
    '',
    `Tipo de reforma: ${selectedService}`,
    `Ubicación: ${location.trim() || 'Por indicar'}`,
    `Superficie: ${surfaceM2.trim() ? `${surfaceM2.trim()} m²` : 'No especificada'}`,
    `Inicio previsto: ${timeline}`,
    `Presupuesto orientativo: ${budget}`,
    `Proyecto: ${description.trim() || 'Por detallar'}`,
    '',
    `Nombre: ${name.trim()}`,
    `Teléfono: ${phone.trim()}`,
    `Email: ${email.trim()}`,
  ].join('\n');

  const prefilledMailto = `mailto:${legalContactEmail}?subject=${encodeURIComponent(
    `[${siteConfig.brandName}] Solicitud: ${selectedService} — ${location.trim() || 'España'}${
      feedback?.referenceId ? ` (${feedback.referenceId})` : ''
    }`,
  )}&body=${encodeURIComponent(formattedSummary)}`;

  const prefilledWhatsapp = `https://wa.me/${waDigits}?text=${encodeURIComponent(
    formattedSummary,
  )}`;

  if (feedback?.type === 'partial') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="border border-[#C69A57]/60 bg-[#faf7f1] p-8 sm:p-10"
      >
        <div className="flex items-start gap-4">
          <Info className="mt-0.5 h-7 w-7 shrink-0 text-[#a67c3c]" aria-hidden="true" />
          <div>
            <h3 className="text-xl font-bold text-[#14263D]">
              Solicitud registrada — aviso por correo pendiente
            </h3>
            {feedback.referenceId && (
              <p className="mt-2.5 text-sm font-semibold text-[#14263D] tabular-nums">
                Referencia asignada: {feedback.referenceId}
              </p>
            )}
            <p className="mt-2.5 text-sm leading-relaxed text-[#333333]">{feedback.message}</p>
            <p className="mt-2 text-xs leading-relaxed text-[#5a6470]">
              Si quieres acelerar el contacto, también puedes enviarnos el resumen con tu referencia
              por WhatsApp o correo electrónico.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <a
                href={prefilledWhatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#15803d] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                Escribir por WhatsApp
              </a>
              <a
                href={prefilledMailto}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[#14263D] bg-white px-5 py-2.5 text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#14263D] hover:text-white"
              >
                <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                Abrir en mi correo
              </a>
            </div>
            <button
              type="button"
              onClick={() => {
                resetFormFields();
                setFeedback(null);
              }}
              className="mt-5 cursor-pointer border border-[#14263D]/25 bg-white px-5 py-2 text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#F5F6F7]"
            >
              Enviar otra solicitud
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="border border-[#14263D]/12 bg-white p-6 sm:p-8 lg:p-10"
    >

      {/* Honeypot anti-spam field */}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="website_url">No rellenar este campo</label>
        <input
          id="website_url"
          name="website_url"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={websiteUrl}
          onChange={(e) => setWebsiteUrl(e.target.value)}
        />
      </div>

      {/* 2-step progress indicator */}
      <div className="mb-6 border-b border-[#14263D]/10 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`cursor-pointer font-bold transition-colors ${
                step === 1 ? 'text-[#14263D]' : 'text-[#5a6470] hover:text-[#14263D]'
              }`}
            >
              1. Tu reforma
            </button>
            <span className="text-[#14263D]/25">/</span>
            <span className={`font-bold ${step === 2 ? 'text-[#14263D]' : 'text-[#5a6470]'}`}>
              2. Contacto y detalles
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[#a67c3c] tabular-nums">
            Paso {step} de 2
          </span>
        </div>
        <div className="mt-3 h-1 w-full bg-[#14263D]/10">
          <div
            className={`h-full bg-[#C69A57] transition-all duration-300 ${
              step === 1 ? 'w-1/2' : 'w-full'
            }`}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#5a6470]">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-[#a67c3c]" aria-hidden="true" />
            Respuesta inicial en menos de 24 h laborables
          </span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-[#a67c3c]" aria-hidden="true" />
            Sin llamadas masivas de 10 empresas
          </span>
        </div>
      </div>

      {/* Step 1: Project basics */}
      <div className={step === 1 ? 'grid grid-cols-1 gap-5 sm:grid-cols-2' : 'hidden'}>
        {/* 1. ¿Qué necesitas reformar? */}
        <div className="sm:col-span-2">
          <label htmlFor="serviceType" className={labelBase}>
            ¿Qué necesitas reformar? <span className="text-[#a67c3c]">*</span>
          </label>
          <select
            id="serviceType"
            name="serviceType"
            value={selectedService}
            onChange={(e) => onServiceChange(e.target.value as ServiceOption)}
            className={inputBase}
          >
            {SERVICE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* 2. ¿Dónde se realizará la reforma? */}
        <div>
          <label htmlFor="location" className={labelBase}>
            ¿Dónde se realizará la reforma? <span className="text-[#a67c3c]">*</span>
          </label>
          <input
            id="location"
            name="location"
            type="text"
            list="reformatec-municipalities"
            placeholder="Ej. Madrid, Colmenar Viejo, 28760…"
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              if (fieldErrors.location) setFieldErrors((p) => ({ ...p, location: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.location)}
            className={`${inputBase} ${fieldErrors.location ? 'border-[#9b1c1c]' : ''}`}
          />
          <datalist id="reformatec-municipalities">
            {MUNICIPALITY_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          {fieldErrors.location && <p className={errorText}>{fieldErrors.location}</p>}
        </div>

        {/* 3. Superficie aproximada */}
        <div>
          <label htmlFor="surfaceM2" className={labelBase}>
            Superficie aproximada en m²{' '}
            <span className="font-normal text-[#5a6470]">(opcional)</span>
          </label>
          <input
            id="surfaceM2"
            name="surfaceM2"
            type="number"
            inputMode="decimal"
            min={1}
            max={10000}
            step="1"
            placeholder="Ej. 85"
            value={surfaceM2}
            onChange={(e) => {
              setSurfaceM2(e.target.value);
              if (fieldErrors.surfaceM2) setFieldErrors((p) => ({ ...p, surfaceM2: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.surfaceM2)}
            className={`${inputBase} tabular-nums ${fieldErrors.surfaceM2 ? 'border-[#9b1c1c]' : ''}`}
          />
          {fieldErrors.surfaceM2 && <p className={errorText}>{fieldErrors.surfaceM2}</p>}
        </div>

        {/* 4. ¿Cuándo te gustaría comenzar? */}
        <div>
          <label htmlFor="timeline" className={labelBase}>
            ¿Cuándo te gustaría comenzar?
          </label>
          <select
            id="timeline"
            name="timeline"
            value={timeline}
            onChange={(e) => setTimeline(e.target.value)}
            className={inputBase}
          >
            {TIMELINE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Presupuesto aproximado */}
        <div>
          <label htmlFor="budget" className={labelBase}>
            Presupuesto aproximado
          </label>
          <select
            id="budget"
            name="budget"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className={inputBase}
          >
            {BUDGET_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 pt-2">
          <button
            type="button"
            onClick={handleNextStep}
            className="inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-7 py-3 text-sm font-semibold tracking-wide text-white transition-colors duration-150 hover:bg-[#1e3756] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C69A57] focus-visible:ring-offset-2"
          >
            Continuar al paso 2
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <p className="mt-2.5 text-center text-[11px] text-[#5a6470]">
            Gratis y sin compromiso · Te llevará menos de 1 minuto
          </p>
        </div>
      </div>

      {/* Step 2: Project details, attachments & contact */}
      <div className={step === 2 ? 'grid grid-cols-1 gap-5 sm:grid-cols-2' : 'hidden'}>
        {/* Compact summary chip of Step 1 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-[#F5F6F7] px-4 py-2.5 text-xs sm:col-span-2">
          <span className="text-[#14263D]">
            <strong>{selectedService}</strong> · {location.trim() || 'Ubicación pendiente'}
            {surfaceM2.trim() ? ` · ${surfaceM2.trim()} m²` : ''} · {budget}
          </span>
          <button
            type="button"
            onClick={() => setStep(1)}
            className="cursor-pointer font-semibold text-[#005AA7] hover:underline"
          >
            Editar
          </button>
        </div>

        {/* 6. Cuéntanos tu proyecto */}
        <div className="sm:col-span-2">
          <label htmlFor="description" className={labelBase}>
            Cuéntanos tu proyecto <span className="text-[#a67c3c]">*</span>
          </label>
          <textarea
            ref={descriptionRef}
            id="description"
            name="description"
            rows={4}
            placeholder="Describe qué te gustaría cambiar, el estado actual del espacio y cualquier detalle útil."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (fieldErrors.description) setFieldErrors((p) => ({ ...p, description: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.description)}
            className={`${inputBase} resize-y ${fieldErrors.description ? 'border-[#9b1c1c]' : ''}`}
          />
          {fieldErrors.description && <p className={errorText}>{fieldErrors.description}</p>}
        </div>

        {/* 7. Nombre */}
        <div>
          <label htmlFor="name" className={labelBase}>
            Nombre <span className="text-[#a67c3c]">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Tu nombre"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.name)}
            className={`${inputBase} ${fieldErrors.name ? 'border-[#9b1c1c]' : ''}`}
          />
          {fieldErrors.name && <p className={errorText}>{fieldErrors.name}</p>}
        </div>

        {/* 8. Teléfono */}
        <div>
          <label htmlFor="phone" className={labelBase}>
            Teléfono <span className="text-[#a67c3c]">*</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            placeholder="Ej. 600 000 000"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.phone)}
            className={`${inputBase} tabular-nums ${fieldErrors.phone ? 'border-[#9b1c1c]' : ''}`}
          />
          {fieldErrors.phone && <p className={errorText}>{fieldErrors.phone}</p>}
        </div>

        {/* 9. Correo electrónico */}
        <div className="sm:col-span-2">
          <label htmlFor="email" className={labelBase}>
            Correo electrónico <span className="text-[#a67c3c]">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="tu@correo.es"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            className={`${inputBase} ${fieldErrors.email ? 'border-[#9b1c1c]' : ''}`}
          />
          {fieldErrors.email && <p className={errorText}>{fieldErrors.email}</p>}
        </div>

        {/* 10. Fotos o planos opcionales (adjuntos en el correo) */}
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label htmlFor="leadAttachments" className={labelBase}>
              Fotos o planos <span className="font-normal text-[#5a6470]">(opcional)</span>
            </label>
            <span className="text-[11px] text-[#5a6470]">
              Hasta {MAX_ATTACHMENTS} archivos · Fotos optimizadas automáticamente o PDF (máx. 2,5 MB)
            </span>
          </div>

          <label
            htmlFor="leadAttachments"
            className={`mt-1 flex cursor-pointer items-center justify-center gap-2 border border-dashed border-[#14263D]/25 bg-[#F5F6F7]/65 px-4 py-3.5 text-xs font-semibold text-[#14263D] transition-colors hover:border-[#005AA7] hover:bg-[#f2f7fc] ${
              attachments.length >= MAX_ATTACHMENTS ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            <Paperclip className="h-4 w-4 text-[#a67c3c]" aria-hidden="true" />
            <span>
              {attachments.length >= MAX_ATTACHMENTS
                ? `Límite alcanzado (${MAX_ATTACHMENTS}/${MAX_ATTACHMENTS})`
                : 'Adjuntar fotos del espacio o plano'}
            </span>
            <input
              id="leadAttachments"
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              disabled={attachments.length >= MAX_ATTACHMENTS}
              onChange={(e) => void handleFilesSelected(e)}
              className="sr-only"
            />
          </label>

          {attachmentError && <p className={errorText}>{attachmentError}</p>}

          {attachments.length > 0 && (
            <ul className="mt-2.5 space-y-1.5">
              {attachments.map((file) => (
                <li
                  key={file.id}
                  className="flex items-center justify-between gap-3 border border-[#14263D]/12 bg-white px-3 py-2 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2 text-[#14263D]">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#005AA7]" aria-hidden="true" />
                    <span className="truncate font-medium">{file.filename}</span>
                    <span className="shrink-0 text-[#5a6470] tabular-nums">
                      ({formatFileSize(file.sizeBytes)}{file.compressed ? ' · optimizada' : ''})
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(file.id)}
                    aria-label={`Quitar ${file.filename}`}
                    className="cursor-pointer p-1 text-[#5a6470] hover:text-[#9b1c1c]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Protección de datos — Información básica */}
      <div
        className={`${
          step === 2 ? 'block' : 'hidden'
        } mt-6 border border-[#14263D]/10 bg-[#F5F6F7] p-4 text-xs leading-relaxed text-[#333333]`}
      >
        <p className="font-semibold text-[#14263D]">Información básica sobre protección de datos</p>
        <p className="mt-1.5">
          <strong>Responsable:</strong> {legalOwnerName}
          {legalOwnerDetails ? ` (${legalOwnerDetails})` : ''}.{' '}
          {isDirect ? (
            <>
              <strong>Finalidad:</strong> gestionar tu solicitud de presupuesto y contactar contigo
              para valorar y planificar tu reforma. <strong>Destinatarios:</strong> no cedemos tus
              datos a terceros con fines comerciales, salvo obligación legal.{' '}
            </>
          ) : (
            <>
              <strong>Finalidad:</strong> gestionar tu solicitud de presupuesto y ponerte en contacto
              con empresas colaboradoras que puedan valorar tu reforma.{' '}
              <strong>Destinatarios:</strong> los datos estrictamente necesarios podrán comunicarse a
              empresas colaboradoras del sector para responder a tu petición.{' '}
            </>
          )}
          <strong>Derechos:</strong> acceso, rectificación, supresión y demás derechos reconocidos
          en el RGPD escribiendo a {legalContactEmail}.
        </p>

        <label className="mt-3.5 flex cursor-pointer items-start gap-3">
          <input
            id="privacyAccepted"
            name="privacyAccepted"
            type="checkbox"
            checked={privacyAccepted}
            onChange={(e) => {
              setPrivacyAccepted(e.target.checked);
              if (fieldErrors.privacyAccepted) {
                setFieldErrors((p) => ({ ...p, privacyAccepted: '' }));
              }
            }}
            aria-invalid={Boolean(fieldErrors.privacyAccepted)}
            className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#14263D]"
          />
          <span className="text-xs font-medium text-[#14263D]">
            He leído la información sobre protección de datos y acepto la{' '}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="cursor-pointer text-[#005AA7] underline underline-offset-2 hover:text-[#14263D]"
            >
              Política de privacidad
            </button>{' '}
            {isDirect
              ? `para que ${siteConfig.brandName} gestione mi solicitud y me envíe presupuesto.`
              : `para que ${siteConfig.brandName} gestione mi solicitud y pueda facilitarla a empresas colaboradoras.`}
          </span>
        </label>
        {fieldErrors.privacyAccepted && (
          <p className={errorText}>{fieldErrors.privacyAccepted}</p>
        )}
      </div>

      {/* Inline error / unconfigured feedback */}
      {feedback && feedback.type === 'error' && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 border border-[#9b1c1c]/30 bg-[#fef2f2] p-4 text-sm text-[#7f1d1d]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p>{feedback.message}</p>
        </div>
      )}

      {feedback && feedback.type === 'not_configured' && (
        <div
          role="alert"
          className="mt-5 border border-[#C69A57]/55 bg-[#faf7f1] p-5 text-sm text-[#14263D]"
        >
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#a67c3c]" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-semibold">Tus datos son correctos — elige cómo enviárnoslos</p>
              <p className="mt-1 text-xs leading-relaxed text-[#333333]">{feedback.message}</p>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <a
                  href={prefilledWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#15803d] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#166534]"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Enviar solicitud por WhatsApp
                </a>
                <a
                  href={prefilledMailto}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 border border-[#14263D] bg-white px-5 py-2.5 text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#14263D] hover:text-white"
                >
                  <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Abrir en mi correo ({SITE_CONFIG.contactEmail})
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit */}
      {step === 2 && (
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row">
          <button
            type="button"
            disabled={submitting}
            onClick={() => setStep(1)}
            className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 border border-[#14263D]/25 bg-white px-5 py-3 text-sm font-semibold text-[#14263D] transition-colors hover:bg-[#F5F6F7] disabled:opacity-60"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Volver
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[52px] flex-1 cursor-pointer items-center justify-center gap-2.5 bg-[#14263D] px-7 py-3.5 text-sm font-semibold tracking-wide text-white transition-colors duration-150 hover:bg-[#1e3756] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C69A57] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Enviando solicitud…' : 'Solicitar presupuesto sin compromiso'}
          </button>
        </div>
      )}
    </form>
  );
}
