import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  type CommissionConfig,
  DEFAULT_COMMISSION_CONFIG,
  parseCommissionConfigJson,
  serializeCommissionConfig,
} from '../utils/commissions';
import { serializeJsonWithLimit } from '../utils/safeJson';

export interface EmailTemplateSet {
  invoiceSubject: string;
  invoiceBody: string;
  approvalSubject: string;
  approvalBody: string;
  surveySubject: string;
  surveyBody: string;
  reminderSubject: string;
  reminderBody: string;
  expiryWarningSubject: string;
  expiryWarningBody: string;
}

export interface WaTemplateSet {
  senderName: string;
  firstContact: string;
  followUp: string;
  askPhotos: string;
  collabPitch: string;
  invoiceReminder: string;
}

export interface AdminOperationalSettings {
  waTemplates: WaTemplateSet;
  emailTemplates: EmailTemplateSet;
  invoicePrefix: string;
  rectificativePrefix: string;
  nextInvoiceSeq: number;
  nextRectificativeSeq: number;
  blockUnverifiedCollabAssignment: boolean;
  staleLeadHours: number;
  quoteFollowUpDays: number;
  paymentDueDays: number;
  defaultFooterNote: string;
  publicBaseUrl: string;
}

export const DEFAULT_PUBLIC_BASE_URL = 'https://www.reformatec.com';

/** Normalizes a configured public origin (only https://, no path/trailing slash). */
export function sanitizePublicBaseUrl(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return DEFAULT_PUBLIC_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_PUBLIC_BASE_URL;
    }
    return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
  } catch {
    return DEFAULT_PUBLIC_BASE_URL;
  }
}

/** Resolves the public origin used for customer/collaborator links (never emits private ais-dev preview URLs). */
export function resolvePublicBaseUrl(configured?: string | null): string {
  const clean = sanitizePublicBaseUrl(configured);
  if (clean && !clean.includes('ais-dev-') && !clean.includes('localhost')) {
    return clean;
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateSet = {
  invoiceSubject: 'Factura {factura} · {marca}',
  invoiceBody:
    'Hola {nombre},\n\nAdjuntamos la factura {factura} correspondiente a la intermediación del expediente {ref} ({servicio}).\n\nImporte total: {total}\nVencimiento: {vencimiento}\n\nQuedamos a tu disposición para cualquier aclaración.\n\nUn saludo,\n{marca}',
  approvalSubject: 'Aprobación pendiente · {titulo} ({ref})',
  approvalBody:
    'Hola {nombre},\n\nTe enviamos el enlace seguro para revisar y aprobar/firmar «{titulo}» (expediente {ref}):\n\n{enlace}\n\nEste enlace estará vigente hasta el {caducidad}.\n\nUn saludo,\n{marca}',
  surveySubject: '¿Cómo fue tu reforma {ref}? · {marca}',
  surveyBody:
    'Hola {nombre},\n\nNos encantaría conocer tu valoración sobre la reforma {servicio} (expediente {ref}). Solo te llevará un minuto:\n\n{enlace}\n\n¡Muchas gracias por tu confianza!\n{marca}',
  reminderSubject: 'Recordatorio de seguimiento · {ref} ({marca})',
  reminderBody:
    'Hola {nombre},\n\nTe escribimos para hacer seguimiento del expediente {ref} ({servicio}) en {zona}.\n\n{detalle}\n\nUn saludo,\n{marca}',
  expiryWarningSubject: 'Documentación próxima a caducar · {marca}',
  expiryWarningBody:
    'Hola {nombre},\n\nHemos detectado documentación o acuerdos próximos a vencer ({detalle}). Por favor, envíanos la versión actualizada para mantener tu ficha activa.\n\nUn saludo,\n{marca}',
};

export const DEFAULT_WA_TEMPLATE_SET: WaTemplateSet = {
  senderName: 'Equipo Reformatec',
  firstContact:
    'Hola {nombre}, soy {remitente}. Hemos recibido tu solicitud ({ref}) para {servicio} en {zona}. ¿Te viene bien una llamada breve hoy?',
  followUp:
    'Hola {nombre}, te escribo desde {remitente} para saber si pudiste revisar el presupuesto de tu {servicio} ({ref}).',
  askPhotos:
    'Hola {nombre}, soy {remitente}. Para agilizar la valoración de {servicio} ({ref}), ¿nos puedes enviar alguna foto o plano aproximado?',
  collabPitch:
    'Hola {contacto}, tenemos nueva oportunidad ({ref}): {servicio} en {zona}. ¿Tienes disponibilidad para valorarla?',
  invoiceReminder:
    'Hola {contacto}, te recordamos la factura {factura} ({comision}) del expediente {ref}. Quedamos atentos a cualquier duda.',
};

export const DEFAULT_OPERATIONAL_SETTINGS: AdminOperationalSettings = {
  waTemplates: DEFAULT_WA_TEMPLATE_SET,
  emailTemplates: DEFAULT_EMAIL_TEMPLATES,
  invoicePrefix: 'F',
  rectificativePrefix: 'R',
  nextInvoiceSeq: 1,
  nextRectificativeSeq: 1,
  blockUnverifiedCollabAssignment: false,
  staleLeadHours: 48,
  quoteFollowUpDays: 7,
  paymentDueDays: 15,
  defaultFooterNote:
    'Factura emitida por servicios de intermediación comercial y coordinación de proyectos de reforma.',
  publicBaseUrl: DEFAULT_PUBLIC_BASE_URL,
};

function safeParseJson<T extends object>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return { ...fallback };
  try {
    const parsed = JSON.parse(raw) as Partial<T>;
    if (!parsed || typeof parsed !== 'object') return { ...fallback };
    return { ...fallback, ...parsed };
  } catch {
    return { ...fallback };
  }
}

export async function fetchAdminOperationalSettings(): Promise<AdminOperationalSettings> {
  const path = 'adminSettings/operations';
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'operations'));
    if (!snap.exists()) return DEFAULT_OPERATIONAL_SETTINGS;
    const d = snap.data();
    return {
      waTemplates: safeParseJson(d.waTemplatesJson, DEFAULT_WA_TEMPLATE_SET),
      emailTemplates: safeParseJson(d.emailTemplatesJson, DEFAULT_EMAIL_TEMPLATES),
      invoicePrefix:
        typeof d.invoicePrefix === 'string' && d.invoicePrefix.trim()
          ? d.invoicePrefix.trim().slice(0, 16)
          : 'F',
      rectificativePrefix:
        typeof d.rectificativePrefix === 'string' && d.rectificativePrefix.trim()
          ? d.rectificativePrefix.trim().slice(0, 16)
          : 'R',
      nextInvoiceSeq:
        typeof d.nextInvoiceSeq === 'number' && Number.isInteger(d.nextInvoiceSeq) && d.nextInvoiceSeq >= 1
          ? d.nextInvoiceSeq
          : 1,
      nextRectificativeSeq:
        typeof d.nextRectificativeSeq === 'number' &&
        Number.isInteger(d.nextRectificativeSeq) &&
        d.nextRectificativeSeq >= 1
          ? d.nextRectificativeSeq
          : 1,
      blockUnverifiedCollabAssignment: Boolean(d.blockUnverifiedCollabAssignment),
      staleLeadHours:
        typeof d.staleLeadHours === 'number' && d.staleLeadHours >= 1 ? Math.round(d.staleLeadHours) : 48,
      quoteFollowUpDays:
        typeof d.quoteFollowUpDays === 'number' && d.quoteFollowUpDays >= 1
          ? Math.round(d.quoteFollowUpDays)
          : 7,
      paymentDueDays:
        typeof d.paymentDueDays === 'number' && d.paymentDueDays >= 1 ? Math.round(d.paymentDueDays) : 15,
      defaultFooterNote:
        typeof d.defaultFooterNote === 'string'
          ? d.defaultFooterNote.slice(0, 800)
          : DEFAULT_OPERATIONAL_SETTINGS.defaultFooterNote,
      publicBaseUrl: sanitizePublicBaseUrl(
        typeof d.publicBaseUrl === 'string' ? d.publicBaseUrl : DEFAULT_PUBLIC_BASE_URL,
      ),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAdminOperationalSettings(
  settings: AdminOperationalSettings,
): Promise<void> {
  const path = 'adminSettings/operations';
  const payload = {
    waTemplatesJson: serializeJsonWithLimit(settings.waTemplates, 12000, 'Plantillas de WhatsApp'),
    emailTemplatesJson: serializeJsonWithLimit(settings.emailTemplates, 16000, 'Plantillas de correo'),
    invoicePrefix: (settings.invoicePrefix.trim() || 'F').slice(0, 16),
    rectificativePrefix: (settings.rectificativePrefix.trim() || 'R').slice(0, 16),
    nextInvoiceSeq: Math.max(1, Math.min(999999, Math.round(settings.nextInvoiceSeq || 1))),
    nextRectificativeSeq: Math.max(
      1,
      Math.min(999999, Math.round(settings.nextRectificativeSeq || 1)),
    ),
    blockUnverifiedCollabAssignment: Boolean(settings.blockUnverifiedCollabAssignment),
    staleLeadHours: Math.max(1, Math.min(720, Math.round(settings.staleLeadHours || 48))),
    quoteFollowUpDays: Math.max(1, Math.min(180, Math.round(settings.quoteFollowUpDays || 7))),
    paymentDueDays: Math.max(1, Math.min(180, Math.round(settings.paymentDueDays || 15))),
    defaultFooterNote: settings.defaultFooterNote.trim().slice(0, 800),
    publicBaseUrl: sanitizePublicBaseUrl(settings.publicBaseUrl),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'adminSettings', 'operations'), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAdminWaTemplates(waTemplates: WaTemplateSet): Promise<void> {
  const path = 'adminSettings/operations';
  const waTemplatesJson = serializeJsonWithLimit(waTemplates, 12000, 'Plantillas de WhatsApp');
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'operations'));
    if (snap.exists()) {
      await updateDoc(doc(db, 'adminSettings', 'operations'), {
        waTemplatesJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await saveAdminOperationalSettings({
        ...DEFAULT_OPERATIONAL_SETTINGS,
        waTemplates,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPrivateCommissionConfig(
  legacyFallback?: CommissionConfig,
): Promise<CommissionConfig> {
  const path = 'adminSettings/commissions';
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'commissions'));
    if (!snap.exists()) return legacyFallback || DEFAULT_COMMISSION_CONFIG;
    const raw = snap.data().commissionConfigJson;
    return typeof raw === 'string'
      ? parseCommissionConfigJson(raw)
      : legacyFallback || DEFAULT_COMMISSION_CONFIG;
  } catch {
    return legacyFallback || DEFAULT_COMMISSION_CONFIG;
  }
}

export async function savePrivateCommissionConfig(config: CommissionConfig): Promise<void> {
  const path = 'adminSettings/commissions';
  try {
    await setDoc(doc(db, 'adminSettings', 'commissions'), {
      commissionConfigJson: serializeCommissionConfig(config),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function renderMessageTemplate(
  template: string,
  vars: Record<string, string | undefined>,
): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => vars[key] ?? '');
}
