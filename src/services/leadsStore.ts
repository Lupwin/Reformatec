import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  type Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { serializeJsonWithLimit } from '../utils/safeJson';
import {
  computeHybridFromCollections,
  getUtf8ByteLength,
  type HybridCollectionsResult,
  parseCommissionTermsSnapshot,
  truncateUtf8,
} from '../utils/commissions';

export const LEAD_STATUS_OPTIONS = [
  'nuevo',
  'buscando_colaborador',
  'presupuestado',
  'cerrado',
] as const;

export type LeadStatus = (typeof LEAD_STATUS_OPTIONS)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  nuevo: 'Nuevo',
  buscando_colaborador: 'Buscando colaborador',
  presupuestado: 'Presupuestado',
  cerrado: 'Cerrado',
};

export const COMMISSION_STATUS_OPTIONS = [
  'pendiente_devengo',
  'devengada',
  'facturada',
  'cobrada',
  'pendiente',
] as const;

export const ACTIVE_COMMISSION_STATUS_OPTIONS = [
  'pendiente_devengo',
  'devengada',
  'facturada',
  'cobrada',
] as const;

export type CommissionStatus = (typeof COMMISSION_STATUS_OPTIONS)[number];

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  pendiente_devengo: 'Pendiente de devengo',
  devengada: 'Devengada',
  facturada: 'Facturada',
  cobrada: 'Cobrada',
  pendiente: 'Pendiente (heredado)',
};

export const COMMISSION_BILLING_TYPE_OPTIONS = ['facturable', 'efectivo'] as const;

export const ACTIVE_COMMISSION_BILLING_TYPE_OPTIONS = ['facturable'] as const;

export type CommissionBillingType = (typeof COMMISSION_BILLING_TYPE_OPTIONS)[number];

export const COMMISSION_BILLING_TYPE_LABELS: Record<CommissionBillingType, string> = {
  facturable: 'Con factura (obligatorio)',
  efectivo: 'Histórico heredado (sin factura — revisar)',
};

export const COMMISSION_MODE_OPTIONS = ['hibrida', 'porcentaje', 'fijo', 'tramo'] as const;

export type CommissionMode = (typeof COMMISSION_MODE_OPTIONS)[number];

export const COMMISSION_MODE_LABELS: Record<CommissionMode, string> = {
  hibrida: 'Híbrida (fijo + %)',
  porcentaje: 'Porcentaje (%)',
  fijo: 'Importe fijo (€)',
  tramo: 'Por tramo (%)',
};

export const INCIDENT_TYPE_OPTIONS = [
  'cancelacion',
  'devolucion',
  'impago',
  'reclamacion',
] as const;

export type IncidentType = (typeof INCIDENT_TYPE_OPTIONS)[number];

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  cancelacion: 'Cancelación',
  devolucion: 'Devolución',
  impago: 'Impago',
  reclamacion: 'Reclamación',
};

export const INCIDENT_STATUS_OPTIONS = ['abierta', 'resuelta'] as const;

export type IncidentStatus = (typeof INCIDENT_STATUS_OPTIONS)[number];

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  abierta: 'Abierta',
  resuelta: 'Resuelta',
};

export const COLLAB_PAYMENT_METHOD_OPTIONS = [
  'transferencia',
  'efectivo',
  'bizum',
  'tarjeta',
  'otro',
] as const;

export type CollabPaymentMethod = (typeof COLLAB_PAYMENT_METHOD_OPTIONS)[number];

export const COLLAB_PAYMENT_METHOD_LABELS: Record<CollabPaymentMethod, string> = {
  transferencia: 'Transferencia',
  efectivo: 'Efectivo',
  bizum: 'Bizum',
  tarjeta: 'Tarjeta',
  otro: 'Otro',
};

export const CLOSURE_REASON_OPTIONS = [
  'ganada',
  'precio',
  'sin_respuesta',
  'fuera_zona',
  'cancelada',
] as const;

export type ClosureReason = (typeof CLOSURE_REASON_OPTIONS)[number];

export const CLOSURE_REASON_LABELS: Record<ClosureReason, string> = {
  ganada: 'Ganada (obra contratada)',
  precio: 'Perdida por precio',
  sin_respuesta: 'Sin respuesta del cliente',
  fuera_zona: 'Fuera de zona / sin colaborador',
  cancelada: 'Cancelada por el cliente',
};

export const SENT_STATUS_OPTIONS = [
  'enviada',
  'interesada',
  'rechazada',
  'presupuesto',
  'ganadora',
] as const;

export type SentCollaboratorStatus = (typeof SENT_STATUS_OPTIONS)[number];

export const SENT_STATUS_LABELS: Record<SentCollaboratorStatus, string> = {
  enviada: 'Enviada',
  interesada: 'Interesada',
  rechazada: 'Rechazada',
  presupuesto: 'Presupuestó',
  ganadora: 'Ganadora',
};

export interface SentCollaboratorEntry {
  date: string;
  name: string;
  status?: SentCollaboratorStatus;
  note?: string;
}

export function parseSentCollaborators(raw?: string): SentCollaboratorEntry[] {
  if (!raw?.trim()) return [];
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|');
      if (parts.length === 1) {
        return { date: '', name: parts[0].trim(), status: 'enviada' as SentCollaboratorStatus };
      }
      const date = parts[0].trim();
      const name = (parts[1] || '').trim();
      const maybeStatus = (parts[2] || '').trim();
      const status: SentCollaboratorStatus = (SENT_STATUS_OPTIONS as readonly string[]).includes(
        maybeStatus,
      )
        ? (maybeStatus as SentCollaboratorStatus)
        : 'enviada';
      const note = parts.slice(3).join('|').trim();
      return { date, name, status, note: note || undefined };
    })
    .filter((item) => item.name.length > 0);
}

export function serializeSentCollaborators(entries: SentCollaboratorEntry[]): string {
  const joined = entries
    .map((entry) => {
      const date = entry.date.trim();
      const name = entry.name.replace(/\|/g, '/').trim().replace(/\s+/g, ' ');
      const status = entry.status || 'enviada';
      const note = (entry.note || '').replace(/\|/g, '/').replace(/\n/g, ' ').trim();
      return note ? `${date}|${name}|${status}|${note}` : `${date}|${name}|${status}`;
    })
    .join('\n');
  return truncateUtf8(joined, 3000);
}

export function getTodayMadridIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export type QuoteAddonStatus = 'solicitada' | 'aprobada' | 'rechazada';

export const QUOTE_ADDON_STATUS_LABELS: Record<QuoteAddonStatus, string> = {
  solicitada: 'Solicitada (pendiente)',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};

export const QUOTE_ADDON_STATUS_STYLES: Record<QuoteAddonStatus, string> = {
  solicitada: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  aprobada: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  rechazada: 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]',
};

export const QUOTE_ADDON_STATUS_OPTIONS: QuoteAddonStatus[] = [
  'solicitada',
  'aprobada',
  'rechazada',
];

export interface QuoteAddon {
  id: string;
  date: string;
  concept: string;
  amount: number;
  status?: QuoteAddonStatus;
  requestedBy?: string;
  description?: string;
  clientApproved?: boolean;
  clientApprovedDate?: string;
  collabAccepted?: boolean;
  collabAcceptedDate?: string;
  annexRef?: string;
}

export interface ProjectRoles {
  /** Quién solicita el trabajo (ej. cliente, agente inmobiliario, administrador). */
  requester?: string;
  /** Quién es el propietario titular del inmueble. */
  propertyOwner?: string;
  /** Quién contrata formalmente al colaborador. */
  contractingParty?: string;
  /** Quién tiene facultad para aceptar el presupuesto inicial. */
  quoteApprover?: string;
  /** Quién realiza el pago al colaborador. */
  payerToCollab?: string;
  /** A quién se factura la comisión de intermediación de Reformatec. */
  commissionInvoicedTo?: string;
  /** Quién tiene autoridad para aprobar ampliaciones y partidas adicionales. */
  extensionApprover?: string;
}

export function parseProjectRoles(raw?: string): ProjectRoles {
  if (!raw?.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const obj = parsed as Record<string, unknown>;
    const str = (key: string) =>
      typeof obj[key] === 'string' && (obj[key] as string).trim()
        ? (obj[key] as string).trim().slice(0, 200)
        : undefined;
    return {
      requester: str('requester'),
      propertyOwner: str('propertyOwner'),
      contractingParty: str('contractingParty'),
      quoteApprover: str('quoteApprover'),
      payerToCollab: str('payerToCollab'),
      commissionInvoicedTo: str('commissionInvoicedTo'),
      extensionApprover: str('extensionApprover'),
    };
  } catch {
    return {};
  }
}

export function serializeProjectRoles(roles: ProjectRoles): string {
  const clean: Record<string, string> = {};
  const keys: (keyof ProjectRoles)[] = [
    'requester',
    'propertyOwner',
    'contractingParty',
    'quoteApprover',
    'payerToCollab',
    'commissionInvoicedTo',
    'extensionApprover',
  ];
  for (const k of keys) {
    const v = (roles[k] || '').trim().slice(0, 200);
    if (v) clean[k] = v;
  }
  if (Object.keys(clean).length === 0) return '';
  return serializeJsonWithLimit(clean, 4000, 'Roles del proyecto');
}

export interface CommissionPayment {
  id: string;
  date: string;
  amount: number;
  billingType: CommissionBillingType;
  paymentMethod?: CollabPaymentMethod;
  status: CommissionStatus;
  invoiceNumber?: string;
  note?: string;
}

export interface QuoteVersion {
  id: string;
  versionLabel: string;
  date: string;
  amount: number;
  note?: string;
}

export interface CollabPayment {
  id: string;
  date: string;
  amount: number;
  /** Base imponible sin IVA sobre la que se devenga la comisión variable. */
  taxableBase?: number;
  /** IVA de la obra (solo dato informativo, excluido de la comisión). */
  obraVatAmount?: number;
  method?: CollabPaymentMethod;
  reference?: string;
  note?: string;
  /** Usuario que registró el movimiento. */
  recordedBy?: string;
  /** Verificado mediante justificante por administración. */
  verified?: boolean;
}

export interface LeadIncident {
  id: string;
  date: string;
  type: IncidentType;
  amount?: number;
  status: IncidentStatus;
  note: string;
}

export function createClientItemId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseQuoteAddons(raw?: string): QuoteAddon[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: QuoteAddon[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const concept = typeof obj.concept === 'string' ? obj.concept.trim().slice(0, 160) : '';
      const amount = typeof obj.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : NaN;
      const date =
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : getTodayMadridIso();
      if (!concept || !Number.isFinite(amount) || amount === 0) continue;
      const statusRaw = typeof obj.status === 'string' ? obj.status : '';
      const status: QuoteAddonStatus | undefined = (
        QUOTE_ADDON_STATUS_OPTIONS as readonly string[]
      ).includes(statusRaw)
        ? (statusRaw as QuoteAddonStatus)
        : undefined;
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('ext'),
        date,
        concept,
        amount: Math.round(amount * 100) / 100,
        status,
        requestedBy:
          typeof obj.requestedBy === 'string' && obj.requestedBy.trim()
            ? obj.requestedBy.trim().slice(0, 120)
            : undefined,
        description:
          typeof obj.description === 'string' && obj.description.trim()
            ? obj.description.trim().slice(0, 500)
            : undefined,
        clientApproved: typeof obj.clientApproved === 'boolean' ? obj.clientApproved : undefined,
        clientApprovedDate:
          typeof obj.clientApprovedDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(obj.clientApprovedDate)
            ? obj.clientApprovedDate
            : undefined,
        collabAccepted: typeof obj.collabAccepted === 'boolean' ? obj.collabAccepted : undefined,
        collabAcceptedDate:
          typeof obj.collabAcceptedDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(obj.collabAcceptedDate)
            ? obj.collabAcceptedDate
            : undefined,
        annexRef:
          typeof obj.annexRef === 'string' && obj.annexRef.trim()
            ? obj.annexRef.trim().slice(0, 40)
            : undefined,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeQuoteAddons(addons: QuoteAddon[]): string {
  const clean = addons
    .map((a) => {
      const entry: Record<string, unknown> = {
        id: a.id.trim().slice(0, 40) || createClientItemId('ext'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : getTodayMadridIso(),
        concept: a.concept.trim().slice(0, 160),
        amount: Math.round(a.amount * 100) / 100,
      };
      if (a.status && (QUOTE_ADDON_STATUS_OPTIONS as readonly string[]).includes(a.status)) {
        entry.status = a.status;
      }
      if (a.requestedBy?.trim()) entry.requestedBy = a.requestedBy.trim().slice(0, 120);
      if (a.description?.trim()) entry.description = a.description.trim().slice(0, 500);
      if (typeof a.clientApproved === 'boolean') entry.clientApproved = a.clientApproved;
      if (a.clientApprovedDate && /^\d{4}-\d{2}-\d{2}$/.test(a.clientApprovedDate)) {
        entry.clientApprovedDate = a.clientApprovedDate;
      }
      if (typeof a.collabAccepted === 'boolean') entry.collabAccepted = a.collabAccepted;
      if (a.collabAcceptedDate && /^\d{4}-\d{2}-\d{2}$/.test(a.collabAcceptedDate)) {
        entry.collabAcceptedDate = a.collabAcceptedDate;
      }
      if (a.annexRef?.trim()) entry.annexRef = a.annexRef.trim().slice(0, 40);
      return entry;
    })
    .filter(
      (a) =>
        String(a.concept).length > 0 &&
        Number.isFinite(a.amount as number) &&
        (a.amount as number) !== 0,
    );
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 16000, 'Ampliaciones del presupuesto');
}

export function parseCommissionPayments(raw?: string): CommissionPayment[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: CommissionPayment[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const amount = typeof obj.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : NaN;
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const date =
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : getTodayMadridIso();
      const rawType = typeof obj.billingType === 'string' ? obj.billingType : 'facturable';
      const billingType: CommissionBillingType =
        rawType === 'efectivo' ? 'efectivo' : 'facturable';
      const rawStatus = typeof obj.status === 'string' ? obj.status : 'pendiente';
      const status: CommissionStatus = (COMMISSION_STATUS_OPTIONS as readonly string[]).includes(
        rawStatus,
      )
        ? (rawStatus as CommissionStatus)
        : 'pendiente';
      const rawMethod = typeof obj.paymentMethod === 'string' ? obj.paymentMethod : '';
      const paymentMethod: CollabPaymentMethod | undefined = (
        COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]
      ).includes(rawMethod)
        ? (rawMethod as CollabPaymentMethod)
        : undefined;
      const invoiceNumber =
        typeof obj.invoiceNumber === 'string' ? obj.invoiceNumber.trim().slice(0, 40) : '';
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 180) : '';
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('pag'),
        date,
        amount: Math.round(amount * 100) / 100,
        billingType,
        ...(paymentMethod ? { paymentMethod } : {}),
        status,
        ...(invoiceNumber ? { invoiceNumber } : {}),
        ...(note ? { note } : {}),
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeCommissionPayments(payments: CommissionPayment[]): string {
  const clean = payments
    .map((p) => {
      const inv = (p.invoiceNumber || '').trim().slice(0, 40);
      const note = (p.note || '').trim().slice(0, 180);
      const pm =
        p.paymentMethod && (COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]).includes(p.paymentMethod)
          ? p.paymentMethod
          : undefined;
      return {
        id: p.id.trim().slice(0, 40) || createClientItemId('pag'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : getTodayMadridIso(),
        amount: Math.round(p.amount * 100) / 100,
        billingType: p.billingType === 'efectivo' ? 'efectivo' : 'facturable',
        ...(pm ? { paymentMethod: pm } : {}),
        status: (COMMISSION_STATUS_OPTIONS as readonly string[]).includes(p.status)
          ? p.status
          : 'pendiente_devengo',
        ...(inv ? { invoiceNumber: inv } : {}),
        ...(note ? { note } : {}),
      };
    })
    .filter((p) => Number.isFinite(p.amount) && p.amount > 0);
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 12000, 'Pagos de comisión');
}

export function isQuoteAddonApproved(addon: QuoteAddon): boolean {
  // Legacy add-ons without status field are treated as approved to preserve historical totals
  return !addon.status || addon.status === 'aprobada';
}

export function sumQuoteAddons(addons: QuoteAddon[]): number {
  return (
    Math.round(
      addons
        .filter(isQuoteAddonApproved)
        .reduce((sum, a) => sum + (Number.isFinite(a.amount) ? a.amount : 0), 0) * 100,
    ) / 100
  );
}

export function parseQuoteVersions(raw?: string): QuoteVersion[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: QuoteVersion[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const versionLabel =
        typeof obj.versionLabel === 'string' ? obj.versionLabel.trim().slice(0, 40) : '';
      const amount = typeof obj.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : NaN;
      const date =
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : getTodayMadridIso();
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 180) : '';
      if (!versionLabel || !Number.isFinite(amount) || amount < 0) continue;
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('ver'),
        versionLabel,
        date,
        amount: Math.round(amount * 100) / 100,
        ...(note ? { note } : {}),
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeQuoteVersions(versions: QuoteVersion[]): string {
  const clean = versions
    .map((v) => {
      const note = (v.note || '').trim().slice(0, 180);
      return {
        id: v.id.trim().slice(0, 40) || createClientItemId('ver'),
        versionLabel: v.versionLabel.trim().slice(0, 40),
        date: /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : getTodayMadridIso(),
        amount: Math.round(v.amount * 100) / 100,
        ...(note ? { note } : {}),
      };
    })
    .filter((v) => v.versionLabel.length > 0 && Number.isFinite(v.amount) && v.amount >= 0);
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 8000, 'Versiones del presupuesto');
}

export function parseCollabPayments(raw?: string): CollabPayment[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: CollabPayment[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const amount = typeof obj.amount === 'number' && Number.isFinite(obj.amount) ? obj.amount : NaN;
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const date =
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : getTodayMadridIso();
      const rawMethod = typeof obj.method === 'string' ? obj.method : '';
      const method: CollabPaymentMethod | undefined = (
        COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]
      ).includes(rawMethod)
        ? (rawMethod as CollabPaymentMethod)
        : undefined;
      const reference =
        typeof obj.reference === 'string' ? obj.reference.trim().slice(0, 80) : '';
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 180) : '';
      const taxableBase =
        typeof obj.taxableBase === 'number' && Number.isFinite(obj.taxableBase) && obj.taxableBase >= 0
          ? Math.round(obj.taxableBase * 100) / 100
          : undefined;
      const obraVatAmount =
        typeof obj.obraVatAmount === 'number' && Number.isFinite(obj.obraVatAmount) && obj.obraVatAmount >= 0
          ? Math.round(obj.obraVatAmount * 100) / 100
          : undefined;
      const recordedBy =
        typeof obj.recordedBy === 'string' ? obj.recordedBy.trim().slice(0, 120) : '';
      const verified = typeof obj.verified === 'boolean' ? obj.verified : undefined;
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('cob'),
        date,
        amount: Math.round(amount * 100) / 100,
        ...(taxableBase !== undefined ? { taxableBase } : {}),
        ...(obraVatAmount !== undefined ? { obraVatAmount } : {}),
        ...(method ? { method } : {}),
        ...(reference ? { reference } : {}),
        ...(note ? { note } : {}),
        ...(recordedBy ? { recordedBy } : {}),
        ...(verified !== undefined ? { verified } : {}),
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeCollabPayments(payments: CollabPayment[]): string {
  const clean = payments
    .map((p) => {
      const reference = (p.reference || '').trim().slice(0, 80);
      const note = (p.note || '').trim().slice(0, 180);
      const recordedBy = (p.recordedBy || '').trim().slice(0, 120);
      const taxableBase =
        typeof p.taxableBase === 'number' && Number.isFinite(p.taxableBase) && p.taxableBase >= 0
          ? Math.round(p.taxableBase * 100) / 100
          : undefined;
      const obraVatAmount =
        typeof p.obraVatAmount === 'number' && Number.isFinite(p.obraVatAmount) && p.obraVatAmount >= 0
          ? Math.round(p.obraVatAmount * 100) / 100
          : undefined;
      return {
        id: p.id.trim().slice(0, 40) || createClientItemId('cob'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : getTodayMadridIso(),
        amount: Math.round(p.amount * 100) / 100,
        ...(taxableBase !== undefined ? { taxableBase } : {}),
        ...(obraVatAmount !== undefined ? { obraVatAmount } : {}),
        ...(p.method && (COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]).includes(p.method)
          ? { method: p.method }
          : {}),
        ...(reference ? { reference } : {}),
        ...(note ? { note } : {}),
        ...(recordedBy ? { recordedBy } : {}),
        ...(typeof p.verified === 'boolean' ? { verified: p.verified } : {}),
      };
    })
    .filter((p) => Number.isFinite(p.amount) && p.amount > 0);
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 12000, 'Pagos del cliente al colaborador');
}

export function sumCollabPayments(payments: CollabPayment[]): number {
  return (
    Math.round(
      payments.reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
    ) / 100
  );
}

export function parseLeadIncidents(raw?: string): LeadIncident[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: LeadIncident[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawType = typeof obj.type === 'string' ? obj.type : 'reclamacion';
      const type: IncidentType = (INCIDENT_TYPE_OPTIONS as readonly string[]).includes(rawType)
        ? (rawType as IncidentType)
        : 'reclamacion';
      const rawStatus = typeof obj.status === 'string' ? obj.status : 'abierta';
      const status: IncidentStatus = (INCIDENT_STATUS_OPTIONS as readonly string[]).includes(
        rawStatus,
      )
        ? (rawStatus as IncidentStatus)
        : 'abierta';
      const date =
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : getTodayMadridIso();
      const amount =
        typeof obj.amount === 'number' && Number.isFinite(obj.amount) && obj.amount >= 0
          ? Math.round(obj.amount * 100) / 100
          : undefined;
      const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 300) : '';
      if (!note) continue;
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('inc'),
        date,
        type,
        ...(amount !== undefined ? { amount } : {}),
        status,
        note,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeLeadIncidents(incidents: LeadIncident[]): string {
  const clean = incidents
    .map((inc) => {
      const note = inc.note.trim().slice(0, 300);
      const amount =
        typeof inc.amount === 'number' && Number.isFinite(inc.amount) && inc.amount >= 0
          ? Math.round(inc.amount * 100) / 100
          : undefined;
      return {
        id: inc.id.trim().slice(0, 40) || createClientItemId('inc'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(inc.date) ? inc.date : getTodayMadridIso(),
        type: (INCIDENT_TYPE_OPTIONS as readonly string[]).includes(inc.type)
          ? inc.type
          : 'reclamacion',
        ...(amount !== undefined ? { amount } : {}),
        status: (INCIDENT_STATUS_OPTIONS as readonly string[]).includes(inc.status)
          ? inc.status
          : 'abierta',
        note,
      };
    })
    .filter((inc) => inc.note.length > 0);
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 8000, 'Incidencias del expediente');
}

export function sumLeadIncidents(
  incidents: LeadIncident[],
  statusFilter?: IncidentStatus,
): number {
  return (
    Math.round(
      incidents
        .filter((inc) => (!statusFilter ? true : inc.status === statusFilter))
        .reduce(
          (sum, inc) => sum + (typeof inc.amount === 'number' && Number.isFinite(inc.amount) ? inc.amount : 0),
          0,
        ) * 100,
    ) / 100
  );
}

export function getLeadTotalQuote(lead: Pick<LeadRecord, 'quoteAmount' | 'quoteAddonsJson'>): number | undefined {
  const addonsTotal = sumQuoteAddons(parseQuoteAddons(lead.quoteAddonsJson));
  if (typeof lead.quoteAmount !== 'number' && addonsTotal === 0) return undefined;
  return Math.round(((lead.quoteAmount || 0) + addonsTotal) * 100) / 100;
}

export function deriveOverallCommissionStatus(
  totalCommission: number | undefined,
  payments: CommissionPayment[],
  fallback: CommissionStatus = 'pendiente',
): CommissionStatus {
  if (payments.length === 0) return fallback;
  const target = typeof totalCommission === 'number' && totalCommission > 0 ? totalCommission : 0;
  const collected = payments
    .filter((p) => p.status === 'cobrada')
    .reduce((s, p) => s + p.amount, 0);
  const issuedOrCollected = payments
    .filter((p) => p.status === 'facturada' || p.status === 'cobrada')
    .reduce((s, p) => s + p.amount, 0);
  if (target > 0 && collected + 0.01 >= target) return 'cobrada';
  if (target === 0 && payments.every((p) => p.status === 'cobrada')) return 'cobrada';
  if (issuedOrCollected > 0) return 'facturada';
  return 'pendiente';
}

export interface LeadRecord {
  id: string;
  referenceId: string;
  sequenceNumber: number;
  year: number;
  serviceType: string;
  location: string;
  surfaceM2?: number;
  timeline: string;
  budget: string;
  description: string;
  name: string;
  phone: string;
  email: string;
  privacyAccepted: boolean;
  status: LeadStatus;
  notes?: string;
  collaboratorName?: string;
  collaboratorId?: string;
  quoteAmount?: number;
  commissionPercent?: number;
  commissionAmount?: number;
  commissionStatus?: CommissionStatus;
  commissionPaidDate?: string;
  invoiceNumber?: string;
  commissionBillingType?: CommissionBillingType;
  quoteAddonsJson?: string;
  commissionPaymentsJson?: string;
  assignedDate?: string;
  acceptedQuoteDate?: string;
  quoteVersionsJson?: string;
  commissionMode?: CommissionMode;
  commissionTierLabel?: string;
  commissionFixedAmount?: number;
  collabPaymentsJson?: string;
  incidentsJson?: string;
  acquisitionCost?: number;
  commissionTermsSnapshotJson?: string;
  commissionOverrideReason?: string;
  commissionPaymentMethod?: CollabPaymentMethod;
  auditLogJson?: string;
  clientAccountId?: string;
  propertyId?: string;
  propertyLabel?: string;
  projectRolesJson?: string;
  milestonesJson?: string;
  latestSurveyRating?: number;
  latestSurveyComment?: string;
  portalSyncedAt?: string;
  closureReason?: ClosureReason;
  nextFollowUpDate?: string;
  sentCollaborators?: string;
  attachmentsCount?: number;
  source?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function computeGrossCommission(
  quoteAmount: number | undefined,
  commissionPercent: number | undefined,
): number | undefined {
  if (
    typeof quoteAmount !== 'number' ||
    !Number.isFinite(quoteAmount) ||
    quoteAmount < 0 ||
    typeof commissionPercent !== 'number' ||
    !Number.isFinite(commissionPercent) ||
    commissionPercent < 0
  ) {
    return undefined;
  }
  return Math.round(quoteAmount * (commissionPercent / 100) * 100) / 100;
}

export function computeEffectiveCommission(
  commissionMode: CommissionMode,
  totalQuote: number | undefined,
  commissionPercent: number | undefined,
  commissionFixedAmount: number | undefined,
): number | undefined {
  if (commissionMode === 'fijo') {
    if (
      typeof commissionFixedAmount === 'number' &&
      Number.isFinite(commissionFixedAmount) &&
      commissionFixedAmount >= 0
    ) {
      return Math.round(commissionFixedAmount * 100) / 100;
    }
    return undefined;
  }
  if (commissionMode === 'hibrida') {
    const fixed =
      typeof commissionFixedAmount === 'number' &&
      Number.isFinite(commissionFixedAmount) &&
      commissionFixedAmount >= 0
        ? commissionFixedAmount
        : 0;
    const variable = computeGrossCommission(totalQuote, commissionPercent) ?? 0;
    if (
      (commissionFixedAmount === undefined || !Number.isFinite(commissionFixedAmount)) &&
      (totalQuote === undefined || commissionPercent === undefined)
    ) {
      return undefined;
    }
    return Math.round((fixed + variable) * 100) / 100;
  }
  return computeGrossCommission(totalQuote, commissionPercent);
}

/**
 * Devuelve el desglose de comisión devengada según cobros reales del colaborador.
 * Usa el snapshot congelado del proyecto si existe; si no, los campos vigentes de la ficha.
 */
export function getLeadHybridBreakdown(lead: LeadRecord): HybridCollectionsResult {
  const snapshot = parseCommissionTermsSnapshot(lead.commissionTermsSnapshotJson);
  const mode: CommissionMode = lead.commissionMode || (snapshot ? 'hibrida' : 'porcentaje');
  const fixedFee =
    mode === 'hibrida' || mode === 'fijo'
      ? (snapshot?.fixedFee ?? lead.commissionFixedAmount ?? 0)
      : 0;
  const variablePercent =
    mode === 'fijo' ? 0 : (snapshot?.variablePercent ?? lead.commissionPercent ?? 0);
  const collections = parseCollabPayments(lead.collabPaymentsJson);
  return computeHybridFromCollections(collections, fixedFee, variablePercent);
}

export function getLeadAccruedCommission(lead: LeadRecord): number {
  const collections = parseCollabPayments(lead.collabPaymentsJson);
  if (collections.length === 0) return 0;
  return getLeadHybridBreakdown(lead).totalAccrued;
}

export function getClientGroupKey(lead: Pick<LeadRecord, 'email' | 'phone'>): string {
  const cleanEmail = lead.email.trim().toLowerCase();
  if (cleanEmail) return `email:${cleanEmail}`;
  const digits = lead.phone.replace(/\D/g, '');
  const normalizedPhone = digits.length >= 9 ? digits.slice(-9) : digits;
  return `phone:${normalizedPhone}`;
}

export interface PublicLeadStatus {
  referenceId: string;
  serviceType: string;
  status: LeadStatus;
  updatedAt: Date | null;
  progressPercent?: number;
  approvedAddonsCount?: number;
  pendingAddonsCount?: number;
  publicNote?: string;
  milestonesJson?: string;
}

export interface CreateLeadInput {
  serviceType: string;
  location: string;
  surfaceM2?: number;
  timeline: string;
  budget: string;
  description: string;
  name: string;
  phone: string;
  email: string;
  privacyAccepted: true;
  source?: string;
  attachmentsCount?: number;
}

export interface CreateLeadResult {
  leadId: string;
  referenceId: string;
  sequenceNumber: number;
  year: number;
}

function getCurrentMadridYear(): number {
  const yearStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
  }).format(new Date());
  const parsed = Number(yearStr);
  return Number.isInteger(parsed) && parsed >= 2024 && parsed <= 2100
    ? parsed
    : new Date().getFullYear();
}

export function formatSequentialReference(year: number, sequenceNumber: number): string {
  const padded = String(sequenceNumber).padStart(4, '0');
  return `RF-${year}-${padded}`;
}

export async function createLeadWithSequentialRef(
  input: CreateLeadInput,
): Promise<CreateLeadResult> {
  const year = getCurrentMadridYear();
  const counterId = `leads_${year}`;
  const counterRef = doc(db, 'counters', counterId);
  const leadRef = doc(collection(db, 'leads'));

  const sanitizedLocation = truncateUtf8(input.location.trim(), 120);
  const sanitizedDescription = truncateUtf8(input.description.trim(), 3000);
  const sanitizedName = truncateUtf8(input.name.trim(), 120);
  const sanitizedPhone = truncateUtf8(input.phone.trim().replace(/[^0-9+() .-]/g, ''), 30);
  const sanitizedEmail = truncateUtf8(input.email.trim(), 160);
  const hasSurface =
    typeof input.surfaceM2 === 'number' &&
    Number.isFinite(input.surfaceM2) &&
    input.surfaceM2 > 0 &&
    input.surfaceM2 <= 10000;

  try {
    return await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const currentLast = counterSnap.exists()
        ? Number(counterSnap.data()?.lastNumber || 0)
        : 0;
      const nextNumber = currentLast + 1;
      const referenceId = formatSequentialReference(year, nextNumber);
      const statusRef = doc(db, 'leadStatuses', referenceId);

      if (counterSnap.exists()) {
        tx.update(counterRef, {
          lastNumber: nextNumber,
          lastLeadId: leadRef.id,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          year,
          lastNumber: 1,
          lastLeadId: leadRef.id,
          updatedAt: serverTimestamp(),
        });
      }

      const leadDocData: Record<string, unknown> = {
        referenceId,
        sequenceNumber: nextNumber,
        year,
        serviceType: input.serviceType,
        location: sanitizedLocation,
        timeline: input.timeline,
        budget: input.budget,
        description: sanitizedDescription,
        name: sanitizedName,
        phone: sanitizedPhone,
        email: sanitizedEmail,
        privacyAccepted: true,
        status: 'nuevo',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const sanitizedSource = truncateUtf8((input.source || '').replace(/\s+/g, ' ').trim(), 160);
      if (sanitizedSource) {
        leadDocData.source = sanitizedSource;
      }

      if (
        typeof input.attachmentsCount === 'number' &&
        Number.isInteger(input.attachmentsCount) &&
        input.attachmentsCount >= 0 &&
        input.attachmentsCount <= 3
      ) {
        leadDocData.attachmentsCount = input.attachmentsCount;
      }

      if (hasSurface) {
        leadDocData.surfaceM2 = input.surfaceM2;
      }

      tx.set(leadRef, leadDocData);

      // Non-PII public status mirror for /estado lookup
      tx.set(statusRef, {
        referenceId,
        serviceType: input.serviceType,
        status: 'nuevo',
        updatedAt: serverTimestamp(),
      });

      return {
        leadId: leadRef.id,
        referenceId,
        sequenceNumber: nextNumber,
        year,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leads/${leadRef.id}`);
  }
}

function toDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as Timestamp).toDate;
    if (typeof fn === 'function') {
      return fn.call(value);
    }
  }
  return null;
}

export async function fetchPublicLeadStatus(
  rawReferenceId: string,
): Promise<PublicLeadStatus | null> {
  const ref = rawReferenceId.trim().toUpperCase();
  if (!/^RF-\d{4}-\d{4,6}$/.test(ref)) {
    return null;
  }
  const path = `leadStatuses/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'leadStatuses', ref));
    if (!snap.exists()) return null;
    const data = snap.data();
    const rawStatus = String(data.status || 'nuevo');
    const status: LeadStatus = (LEAD_STATUS_OPTIONS as readonly string[]).includes(rawStatus)
      ? (rawStatus as LeadStatus)
      : 'nuevo';
    return {
      referenceId: String(data.referenceId || ref),
      serviceType: String(data.serviceType || ''),
      status,
      updatedAt: toDateOrNull(data.updatedAt),
      progressPercent:
        typeof data.progressPercent === 'number' ? data.progressPercent : undefined,
      approvedAddonsCount:
        typeof data.approvedAddonsCount === 'number' ? data.approvedAddonsCount : undefined,
      pendingAddonsCount:
        typeof data.pendingAddonsCount === 'number' ? data.pendingAddonsCount : undefined,
      publicNote: typeof data.publicNote === 'string' ? data.publicNote : undefined,
      milestonesJson: typeof data.milestonesJson === 'string' ? data.milestonesJson : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface LeadsPageResult {
  items: LeadRecord[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}

function mapLeadDoc(docSnap: QueryDocumentSnapshot<DocumentData>): LeadRecord {
  const data = docSnap.data();
  const rawStatus = String(data.status || 'nuevo');
  const status: LeadStatus = (LEAD_STATUS_OPTIONS as readonly string[]).includes(rawStatus)
    ? (rawStatus as LeadStatus)
    : 'nuevo';
  const rawCommStatus = typeof data.commissionStatus === 'string' ? data.commissionStatus : '';
  const commissionStatus: CommissionStatus | undefined = (
    COMMISSION_STATUS_OPTIONS as readonly string[]
  ).includes(rawCommStatus)
    ? (rawCommStatus as CommissionStatus)
    : undefined;

  const rawClosure = typeof data.closureReason === 'string' ? data.closureReason : '';
  const closureReason: ClosureReason | undefined = (
    CLOSURE_REASON_OPTIONS as readonly string[]
  ).includes(rawClosure)
    ? (rawClosure as ClosureReason)
    : undefined;

  const rawBillingType =
    typeof data.commissionBillingType === 'string' ? data.commissionBillingType : '';
  const commissionBillingType: CommissionBillingType | undefined = (
    COMMISSION_BILLING_TYPE_OPTIONS as readonly string[]
  ).includes(rawBillingType)
    ? (rawBillingType as CommissionBillingType)
    : undefined;

  const rawCommMode = typeof data.commissionMode === 'string' ? data.commissionMode : '';
  const commissionMode: CommissionMode | undefined = (
    COMMISSION_MODE_OPTIONS as readonly string[]
  ).includes(rawCommMode)
    ? (rawCommMode as CommissionMode)
    : undefined;

  return {
    id: docSnap.id,
    referenceId: String(data.referenceId || ''),
    sequenceNumber: Number(data.sequenceNumber || 0),
    year: Number(data.year || 0),
    serviceType: String(data.serviceType || ''),
    location: String(data.location || ''),
    surfaceM2: typeof data.surfaceM2 === 'number' ? data.surfaceM2 : undefined,
    timeline: String(data.timeline || ''),
    budget: String(data.budget || ''),
    description: String(data.description || ''),
    name: String(data.name || ''),
    phone: String(data.phone || ''),
    email: String(data.email || ''),
    privacyAccepted: Boolean(data.privacyAccepted),
    status,
    notes: typeof data.notes === 'string' ? data.notes : '',
    collaboratorName: typeof data.collaboratorName === 'string' ? data.collaboratorName : '',
    collaboratorId: typeof data.collaboratorId === 'string' ? data.collaboratorId : undefined,
    quoteAmount:
      typeof data.quoteAmount === 'number' && Number.isFinite(data.quoteAmount)
        ? data.quoteAmount
        : undefined,
    commissionPercent:
      typeof data.commissionPercent === 'number' && Number.isFinite(data.commissionPercent)
        ? data.commissionPercent
        : undefined,
    commissionAmount:
      typeof data.commissionAmount === 'number' && Number.isFinite(data.commissionAmount)
        ? data.commissionAmount
        : undefined,
    commissionStatus,
    commissionPaidDate:
      typeof data.commissionPaidDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.commissionPaidDate)
        ? data.commissionPaidDate
        : undefined,
    invoiceNumber: typeof data.invoiceNumber === 'string' ? data.invoiceNumber : '',
    commissionBillingType,
    quoteAddonsJson: typeof data.quoteAddonsJson === 'string' ? data.quoteAddonsJson : '',
    commissionPaymentsJson:
      typeof data.commissionPaymentsJson === 'string' ? data.commissionPaymentsJson : '',
    assignedDate:
      typeof data.assignedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.assignedDate)
        ? data.assignedDate
        : undefined,
    acceptedQuoteDate:
      typeof data.acceptedQuoteDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.acceptedQuoteDate)
        ? data.acceptedQuoteDate
        : undefined,
    quoteVersionsJson: typeof data.quoteVersionsJson === 'string' ? data.quoteVersionsJson : '',
    commissionMode,
    commissionTierLabel:
      typeof data.commissionTierLabel === 'string' ? data.commissionTierLabel : '',
    commissionFixedAmount:
      typeof data.commissionFixedAmount === 'number' && Number.isFinite(data.commissionFixedAmount)
        ? data.commissionFixedAmount
        : undefined,
    collabPaymentsJson: typeof data.collabPaymentsJson === 'string' ? data.collabPaymentsJson : '',
    incidentsJson: typeof data.incidentsJson === 'string' ? data.incidentsJson : '',
    acquisitionCost:
      typeof data.acquisitionCost === 'number' && Number.isFinite(data.acquisitionCost)
        ? data.acquisitionCost
        : undefined,
    commissionTermsSnapshotJson:
      typeof data.commissionTermsSnapshotJson === 'string'
        ? data.commissionTermsSnapshotJson
        : '',
    commissionOverrideReason:
      typeof data.commissionOverrideReason === 'string' ? data.commissionOverrideReason : '',
    commissionPaymentMethod:
      typeof data.commissionPaymentMethod === 'string' &&
      (COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]).includes(data.commissionPaymentMethod)
        ? (data.commissionPaymentMethod as CollabPaymentMethod)
        : undefined,
    auditLogJson: typeof data.auditLogJson === 'string' ? data.auditLogJson : '',
    clientAccountId:
      typeof data.clientAccountId === 'string' && data.clientAccountId.trim()
        ? data.clientAccountId.trim()
        : undefined,
    propertyId:
      typeof data.propertyId === 'string' && data.propertyId.trim()
        ? data.propertyId.trim()
        : undefined,
    propertyLabel: typeof data.propertyLabel === 'string' ? data.propertyLabel : undefined,
    projectRolesJson: typeof data.projectRolesJson === 'string' ? data.projectRolesJson : '',
    milestonesJson: typeof data.milestonesJson === 'string' ? data.milestonesJson : '',
    latestSurveyRating:
      typeof data.latestSurveyRating === 'number' && Number.isFinite(data.latestSurveyRating)
        ? data.latestSurveyRating
        : undefined,
    latestSurveyComment:
      typeof data.latestSurveyComment === 'string' ? data.latestSurveyComment : undefined,
    portalSyncedAt: typeof data.portalSyncedAt === 'string' ? data.portalSyncedAt : undefined,
    closureReason,
    nextFollowUpDate:
      typeof data.nextFollowUpDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.nextFollowUpDate)
        ? data.nextFollowUpDate
        : undefined,
    sentCollaborators: typeof data.sentCollaborators === 'string' ? data.sentCollaborators : '',
    attachmentsCount:
      typeof data.attachmentsCount === 'number' && Number.isInteger(data.attachmentsCount)
        ? data.attachmentsCount
        : undefined,
    source: typeof data.source === 'string' ? data.source : undefined,
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export async function fetchAdminLeadsPage(
  pageSize = 150,
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
): Promise<LeadsPageResult> {
  const safeLimit = Math.min(Math.max(pageSize, 1), 200);
  const path = 'leads';
  try {
    const constraints = cursor
      ? [orderBy('createdAt', 'desc'), startAfter(cursor), limit(safeLimit + 1)]
      : [orderBy('createdAt', 'desc'), limit(safeLimit + 1)];
    const q = query(collection(db, path), ...constraints);
    const snapshot = await getDocs(q);
    const hasMore = snapshot.docs.length > safeLimit;
    const docs = hasMore ? snapshot.docs.slice(0, safeLimit) : snapshot.docs;
    return {
      items: docs.map(mapLeadDoc),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAdminLeads(maxItems = 150): Promise<LeadRecord[]> {
  const page = await fetchAdminLeadsPage(maxItems);
  return page.items;
}

export async function updateAdminLead(
  leadId: string,
  patch: {
    status?: LeadStatus;
    notes?: string;
    collaboratorName?: string;
    collaboratorId?: string | null;
    quoteAmount?: number | null;
    commissionPercent?: number | null;
    commissionAmount?: number | null;
    commissionStatus?: CommissionStatus | null;
    commissionPaidDate?: string | null;
    invoiceNumber?: string | null;
    commissionBillingType?: CommissionBillingType | null;
    quoteAddonsJson?: string | null;
    commissionPaymentsJson?: string | null;
    assignedDate?: string | null;
    acceptedQuoteDate?: string | null;
    quoteVersionsJson?: string | null;
    commissionMode?: CommissionMode | null;
    commissionTierLabel?: string | null;
    commissionFixedAmount?: number | null;
    collabPaymentsJson?: string | null;
    incidentsJson?: string | null;
    acquisitionCost?: number | null;
    commissionTermsSnapshotJson?: string | null;
    commissionOverrideReason?: string | null;
    commissionPaymentMethod?: CollabPaymentMethod | null;
    auditLogJson?: string | null;
    clientAccountId?: string | null;
    propertyId?: string | null;
    propertyLabel?: string | null;
    projectRolesJson?: string | null;
    milestonesJson?: string | null;
    latestSurveyRating?: number | null;
    latestSurveyComment?: string | null;
    portalSyncedAt?: string | null;
    publicStatusMirror?: {
      progressPercent?: number;
      approvedAddonsCount?: number;
      pendingAddonsCount?: number;
      publicNote?: string;
      milestonesJson?: string;
    };
    closureReason?: ClosureReason | null;
    nextFollowUpDate?: string | null;
    sentCollaborators?: string | null;
    referenceId?: string;
    serviceType?: string;
    location?: string;
    surfaceM2?: number | null;
    timeline?: string;
    budget?: string;
    description?: string;
    name?: string;
    phone?: string;
    email?: string;
  },
): Promise<void> {
  const path = `leads/${leadId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.serviceType !== undefined) {
    payload.serviceType = patch.serviceType;
  }
  if (patch.location !== undefined) {
    const cleanLocation = truncateUtf8(patch.location.trim(), 120);
    if (getUtf8ByteLength(cleanLocation) < 2) {
      throw new Error('La localidad debe tener al menos 2 caracteres.');
    }
    payload.location = cleanLocation;
  }
  if (patch.surfaceM2 !== undefined) {
    if (
      patch.surfaceM2 === null ||
      !Number.isFinite(patch.surfaceM2) ||
      patch.surfaceM2 <= 0
    ) {
      payload.surfaceM2 = deleteField();
    } else {
      payload.surfaceM2 = Math.min(Math.round(patch.surfaceM2 * 100) / 100, 10000);
    }
  }
  if (patch.timeline !== undefined) {
    payload.timeline = patch.timeline;
  }
  if (patch.budget !== undefined) {
    payload.budget = patch.budget;
  }
  if (patch.description !== undefined) {
    const cleanDescription = truncateUtf8(patch.description.trim(), 3000);
    if (getUtf8ByteLength(cleanDescription) < 10) {
      throw new Error('La descripción debe tener al menos 10 caracteres.');
    }
    payload.description = cleanDescription;
  }
  if (patch.name !== undefined) {
    const cleanName = truncateUtf8(patch.name.trim(), 120);
    if (getUtf8ByteLength(cleanName) < 2) {
      throw new Error('El nombre debe tener al menos 2 caracteres.');
    }
    payload.name = cleanName;
  }
  if (patch.phone !== undefined) {
    const cleanPhone = truncateUtf8(patch.phone.trim().replace(/[^0-9+() .-]/g, ''), 30);
    if (cleanPhone.length < 7 || !/^[0-9+() .-]+$/.test(cleanPhone)) {
      throw new Error('El teléfono debe tener entre 7 y 30 dígitos o símbolos válidos.');
    }
    payload.phone = cleanPhone;
  }
  if (patch.email !== undefined) {
    const cleanEmail = truncateUtf8(patch.email.trim(), 160);
    if (cleanEmail.length < 5 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('El correo electrónico no tiene un formato válido.');
    }
    payload.email = cleanEmail;
  }
  if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.notes !== undefined) {
    payload.notes = truncateUtf8(patch.notes, 4000);
  }
  if (patch.collaboratorName !== undefined) {
    payload.collaboratorName = truncateUtf8(patch.collaboratorName.trim(), 160);
  }
  if (patch.collaboratorId !== undefined) {
    const cleanId = (patch.collaboratorId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
      payload.collaboratorId = deleteField();
    } else {
      payload.collaboratorId = cleanId;
    }
  }
  if (patch.quoteAmount !== undefined) {
    if (
      patch.quoteAmount === null ||
      !Number.isFinite(patch.quoteAmount) ||
      patch.quoteAmount < 0
    ) {
      payload.quoteAmount = deleteField();
    } else {
      payload.quoteAmount = Math.min(Math.round(patch.quoteAmount * 100) / 100, 10000000);
    }
  }
  if (patch.commissionPercent !== undefined) {
    if (
      patch.commissionPercent === null ||
      !Number.isFinite(patch.commissionPercent) ||
      patch.commissionPercent < 0
    ) {
      payload.commissionPercent = deleteField();
    } else {
      payload.commissionPercent = Math.min(
        Math.round(patch.commissionPercent * 100) / 100,
        100,
      );
    }
  }
  if (patch.commissionAmount !== undefined) {
    if (
      patch.commissionAmount === null ||
      !Number.isFinite(patch.commissionAmount) ||
      patch.commissionAmount < 0
    ) {
      payload.commissionAmount = deleteField();
    } else {
      payload.commissionAmount = Math.min(
        Math.round(patch.commissionAmount * 100) / 100,
        10000000,
      );
    }
  }
  if (patch.commissionStatus !== undefined) {
    if (
      patch.commissionStatus === null ||
      !(COMMISSION_STATUS_OPTIONS as readonly string[]).includes(patch.commissionStatus)
    ) {
      payload.commissionStatus = deleteField();
    } else {
      payload.commissionStatus = patch.commissionStatus;
    }
  }
  if (patch.commissionPaidDate !== undefined) {
    const cleanDate = (patch.commissionPaidDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.commissionPaidDate = deleteField();
    } else {
      payload.commissionPaidDate = cleanDate;
    }
  }
  if (patch.nextFollowUpDate !== undefined) {
    const cleanDate = (patch.nextFollowUpDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.nextFollowUpDate = deleteField();
    } else {
      payload.nextFollowUpDate = cleanDate;
    }
  }
  if (patch.invoiceNumber !== undefined) {
    const cleanInv = truncateUtf8((patch.invoiceNumber || '').trim(), 40);
    if (!cleanInv) {
      payload.invoiceNumber = deleteField();
    } else {
      payload.invoiceNumber = cleanInv;
    }
  }
  if (patch.commissionBillingType !== undefined) {
    if (
      patch.commissionBillingType === null ||
      !(COMMISSION_BILLING_TYPE_OPTIONS as readonly string[]).includes(patch.commissionBillingType)
    ) {
      payload.commissionBillingType = deleteField();
    } else {
      payload.commissionBillingType = patch.commissionBillingType;
    }
  }
  if (patch.quoteAddonsJson !== undefined) {
    const cleanAddons = truncateUtf8((patch.quoteAddonsJson || '').trim(), 16000);
    if (!cleanAddons) {
      payload.quoteAddonsJson = deleteField();
    } else {
      payload.quoteAddonsJson = cleanAddons;
    }
  }
  if (patch.commissionPaymentsJson !== undefined) {
    const cleanPayments = truncateUtf8((patch.commissionPaymentsJson || '').trim(), 12000);
    if (!cleanPayments) {
      payload.commissionPaymentsJson = deleteField();
    } else {
      payload.commissionPaymentsJson = cleanPayments;
    }
  }
  if (patch.assignedDate !== undefined) {
    const cleanDate = (patch.assignedDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.assignedDate = deleteField();
    } else {
      payload.assignedDate = cleanDate;
    }
  }
  if (patch.acceptedQuoteDate !== undefined) {
    const cleanDate = (patch.acceptedQuoteDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.acceptedQuoteDate = deleteField();
    } else {
      payload.acceptedQuoteDate = cleanDate;
    }
  }
  if (patch.quoteVersionsJson !== undefined) {
    const cleanVersions = truncateUtf8((patch.quoteVersionsJson || '').trim(), 8000);
    if (!cleanVersions) {
      payload.quoteVersionsJson = deleteField();
    } else {
      payload.quoteVersionsJson = cleanVersions;
    }
  }
  if (patch.commissionMode !== undefined) {
    if (
      patch.commissionMode === null ||
      !(COMMISSION_MODE_OPTIONS as readonly string[]).includes(patch.commissionMode)
    ) {
      payload.commissionMode = deleteField();
    } else {
      payload.commissionMode = patch.commissionMode;
    }
  }
  if (patch.commissionTierLabel !== undefined) {
    const cleanTier = truncateUtf8((patch.commissionTierLabel || '').trim(), 120);
    if (!cleanTier) {
      payload.commissionTierLabel = deleteField();
    } else {
      payload.commissionTierLabel = cleanTier;
    }
  }
  if (patch.commissionFixedAmount !== undefined) {
    if (
      patch.commissionFixedAmount === null ||
      !Number.isFinite(patch.commissionFixedAmount) ||
      patch.commissionFixedAmount < 0
    ) {
      payload.commissionFixedAmount = deleteField();
    } else {
      payload.commissionFixedAmount = Math.min(
        Math.round(patch.commissionFixedAmount * 100) / 100,
        10000000,
      );
    }
  }
  if (patch.collabPaymentsJson !== undefined) {
    const cleanCollab = truncateUtf8((patch.collabPaymentsJson || '').trim(), 12000);
    if (!cleanCollab) {
      payload.collabPaymentsJson = deleteField();
    } else {
      payload.collabPaymentsJson = cleanCollab;
    }
  }
  if (patch.incidentsJson !== undefined) {
    const cleanIncidents = truncateUtf8((patch.incidentsJson || '').trim(), 8000);
    if (!cleanIncidents) {
      payload.incidentsJson = deleteField();
    } else {
      payload.incidentsJson = cleanIncidents;
    }
  }
  if (patch.acquisitionCost !== undefined) {
    if (
      patch.acquisitionCost === null ||
      !Number.isFinite(patch.acquisitionCost) ||
      patch.acquisitionCost < 0
    ) {
      payload.acquisitionCost = deleteField();
    } else {
      payload.acquisitionCost = Math.min(
        Math.round(patch.acquisitionCost * 100) / 100,
        1000000,
      );
    }
  }
  if (patch.commissionTermsSnapshotJson !== undefined) {
    const cleanSnap = truncateUtf8((patch.commissionTermsSnapshotJson || '').trim(), 4000);
    payload.commissionTermsSnapshotJson = cleanSnap ? cleanSnap : deleteField();
  }
  if (patch.commissionOverrideReason !== undefined) {
    const cleanReason = truncateUtf8((patch.commissionOverrideReason || '').trim(), 400);
    payload.commissionOverrideReason = cleanReason ? cleanReason : deleteField();
  }
  if (patch.commissionPaymentMethod !== undefined) {
    if (
      patch.commissionPaymentMethod === null ||
      !(COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]).includes(patch.commissionPaymentMethod)
    ) {
      payload.commissionPaymentMethod = deleteField();
    } else {
      payload.commissionPaymentMethod = patch.commissionPaymentMethod;
    }
  }
  if (patch.auditLogJson !== undefined) {
    const cleanAudit = truncateUtf8((patch.auditLogJson || '').trim(), 16000);
    payload.auditLogJson = cleanAudit ? cleanAudit : deleteField();
  }
  if (patch.closureReason !== undefined) {
    if (
      patch.closureReason === null ||
      !(CLOSURE_REASON_OPTIONS as readonly string[]).includes(patch.closureReason)
    ) {
      payload.closureReason = deleteField();
    } else {
      payload.closureReason = patch.closureReason;
    }
  }
  if (patch.sentCollaborators !== undefined) {
    const cleanLog = truncateUtf8((patch.sentCollaborators || '').trim(), 3000);
    if (!cleanLog) {
      payload.sentCollaborators = deleteField();
    } else {
      payload.sentCollaborators = cleanLog;
    }
  }
  if (patch.clientAccountId !== undefined) {
    const cleanId = (patch.clientAccountId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
      payload.clientAccountId = deleteField();
    } else {
      payload.clientAccountId = cleanId;
    }
  }
  if (patch.propertyId !== undefined) {
    const cleanId = (patch.propertyId || '').trim();
    if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
      payload.propertyId = deleteField();
    } else {
      payload.propertyId = cleanId;
    }
  }
  if (patch.propertyLabel !== undefined) {
    const cleanLabel = truncateUtf8((patch.propertyLabel || '').trim(), 200);
    if (!cleanLabel) {
      payload.propertyLabel = deleteField();
    } else {
      payload.propertyLabel = cleanLabel;
    }
  }
  if (patch.projectRolesJson !== undefined) {
    const cleanRoles = truncateUtf8((patch.projectRolesJson || '').trim(), 4000);
    if (!cleanRoles) {
      payload.projectRolesJson = deleteField();
    } else {
      payload.projectRolesJson = cleanRoles;
    }
  }
  if (patch.milestonesJson !== undefined) {
    const cleanMs = truncateUtf8((patch.milestonesJson || '').trim(), 12000);
    payload.milestonesJson = cleanMs ? cleanMs : deleteField();
  }
  if (patch.latestSurveyRating !== undefined) {
    if (
      patch.latestSurveyRating === null ||
      !Number.isFinite(patch.latestSurveyRating) ||
      patch.latestSurveyRating < 1 ||
      patch.latestSurveyRating > 5
    ) {
      payload.latestSurveyRating = deleteField();
    } else {
      payload.latestSurveyRating = Math.round(patch.latestSurveyRating * 10) / 10;
    }
  }
  if (patch.latestSurveyComment !== undefined) {
    const cleanComment = truncateUtf8((patch.latestSurveyComment || '').trim(), 1000);
    payload.latestSurveyComment = cleanComment ? cleanComment : deleteField();
  }
  if (patch.portalSyncedAt !== undefined) {
    const cleanSync = truncateUtf8((patch.portalSyncedAt || '').trim(), 40);
    payload.portalSyncedAt = cleanSync ? cleanSync : deleteField();
  }

  const payloadKeys = Object.keys(payload);
  if (payloadKeys.length > 1) {
    try {
      await updateDoc(doc(db, 'leads', leadId), payload);
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : String(error);
      if (rawMsg.includes('Missing or insufficient permissions') || rawMsg.includes('permission-denied')) {
        const reasons: string[] = [];
        try {
          const snap = await getDoc(doc(db, 'leads', leadId));
          if (!snap.exists()) {
            reasons.push('El expediente ya no existe en Firestore.');
          } else {
            const existing = snap.data() as Record<string, unknown>;
            const merged: Record<string, unknown> = { ...existing };
            for (const [k, v] of Object.entries(payload)) {
              if (v && typeof v === 'object' && '_methodName' in v && (v as { _methodName?: string })._methodName === 'deleteField') {
                delete merged[k];
              } else {
                merged[k] = v;
              }
            }
            const requiredKeys = [
              'referenceId', 'sequenceNumber', 'year', 'serviceType', 'location',
              'timeline', 'budget', 'description', 'name', 'phone', 'email',
              'privacyAccepted', 'status', 'createdAt', 'updatedAt',
            ];
            const allowedKeys = new Set([
              ...requiredKeys,
              'surfaceM2', 'notes', 'collaboratorName', 'quoteAmount', 'commissionPercent',
              'commissionAmount', 'commissionStatus', 'commissionPaidDate', 'nextFollowUpDate',
              'sentCollaborators', 'attachmentsCount', 'closureReason', 'collaboratorId',
              'invoiceNumber', 'commissionBillingType', 'quoteAddonsJson', 'commissionPaymentsJson',
              'assignedDate', 'acceptedQuoteDate', 'quoteVersionsJson', 'commissionMode',
              'commissionTierLabel', 'commissionFixedAmount', 'collabPaymentsJson', 'incidentsJson',
              'acquisitionCost', 'commissionTermsSnapshotJson', 'commissionOverrideReason',
              'commissionPaymentMethod', 'auditLogJson', 'clientAccountId', 'propertyId',
              'propertyLabel', 'projectRolesJson', 'source', 'milestonesJson',
              'latestSurveyRating', 'latestSurveyComment', 'portalSyncedAt',
            ]);
            const missing = requiredKeys.filter((k) => !(k in merged));
            if (missing.length > 0) reasons.push(`Faltan campos obligatorios: ${missing.join(', ')}`);
            const extra = Object.keys(merged).filter((k) => !allowedKeys.has(k));
            if (extra.length > 0) reasons.push(`Campos no permitidos en el documento: ${extra.join(', ')}`);

            const refId = merged.referenceId;
            const seq = merged.sequenceNumber;
            const yr = merged.year;
            if (typeof refId !== 'string' || !/^RF-[0-9]{4}-[0-9]{4,6}$/.test(refId)) {
              reasons.push('referenceId inválido');
            }
            if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 1 || seq > 999999) {
              reasons.push(`sequenceNumber inválido (${typeof seq})`);
            }
            if (typeof yr !== 'number' || !Number.isInteger(yr) || yr < 2024 || yr > 2100) {
              reasons.push(`year inválido (${typeof yr})`);
            }
            if (typeof refId === 'string' && typeof seq === 'number' && typeof yr === 'number') {
              const expectedRef = `RF-${yr}-${String(seq).padStart(4, '0')}`;
              if (refId !== expectedRef) reasons.push(`referenceId no coincide con año/número`);
            }
            if (!['Reforma integral', 'Cocina', 'Baño', 'Local comercial', 'Instalaciones', 'Otros trabajos'].includes(String(merged.serviceType || ''))) {
              reasons.push(`serviceType no permitido: "${String(merged.serviceType || '')}"`);
            }
            if (!['Lo antes posible', 'En 1-3 meses', 'En 3-6 meses', 'Solo estoy valorando opciones'].includes(String(merged.timeline || ''))) {
              reasons.push(`timeline no permitido: "${String(merged.timeline || '')}"`);
            }
            if (!['Menos de 5.000 €', 'Entre 5.000 y 15.000 €', 'Entre 15.000 y 30.000 €', 'Más de 30.000 €', 'Todavía no lo sé'].includes(String(merged.budget || ''))) {
              reasons.push(`budget no permitido: "${String(merged.budget || '')}"`);
            }
            if (merged.privacyAccepted !== true) {
              reasons.push('privacyAccepted no es true');
            }
            if (!['nuevo', 'buscando_colaborador', 'presupuestado', 'cerrado'].includes(String(merged.status || ''))) {
              reasons.push(`status no permitido: "${String(merged.status || '')}"`);
            }
            if ('attachmentsCount' in merged && (typeof merged.attachmentsCount !== 'number' || !Number.isInteger(merged.attachmentsCount) || merged.attachmentsCount < 0 || merged.attachmentsCount > 3)) {
              reasons.push('attachmentsCount fuera de rango (0-3)');
            }
            if ('source' in merged && (typeof merged.source !== 'string' || getUtf8ByteLength(merged.source) > 160)) {
              reasons.push('source supera 160 bytes o no es texto');
            }
            if ('surfaceM2' in merged && (typeof merged.surfaceM2 !== 'number' || merged.surfaceM2 <= 0 || merged.surfaceM2 > 10000)) {
              reasons.push('surfaceM2 fuera de rango (1-10000)');
            }
            if ('commissionStatus' in merged && !(COMMISSION_STATUS_OPTIONS as readonly string[]).includes(String(merged.commissionStatus))) {
              reasons.push(`commissionStatus no permitido: "${String(merged.commissionStatus)}"`);
            }
            if ('commissionBillingType' in merged && !(COMMISSION_BILLING_TYPE_OPTIONS as readonly string[]).includes(String(merged.commissionBillingType))) {
              reasons.push(`commissionBillingType no permitido: "${String(merged.commissionBillingType)}"`);
            }
            if ('commissionMode' in merged && !(COMMISSION_MODE_OPTIONS as readonly string[]).includes(String(merged.commissionMode))) {
              reasons.push(`commissionMode no permitido: "${String(merged.commissionMode)}"`);
            }
            if ('commissionPaymentMethod' in merged && !(COLLAB_PAYMENT_METHOD_OPTIONS as readonly string[]).includes(String(merged.commissionPaymentMethod))) {
              reasons.push(`commissionPaymentMethod no permitido: "${String(merged.commissionPaymentMethod)}"`);
            }
            if ('closureReason' in merged && !(CLOSURE_REASON_OPTIONS as readonly string[]).includes(String(merged.closureReason))) {
              reasons.push(`closureReason no permitido: "${String(merged.closureReason)}"`);
            }
            const numRanges: Array<[string, number, number]> = [
              ['quoteAmount', 0, 10000000],
              ['commissionPercent', 0, 100],
              ['commissionAmount', 0, 10000000],
              ['commissionFixedAmount', 0, 10000000],
              ['acquisitionCost', 0, 1000000],
              ['latestSurveyRating', 1, 5],
            ];
            for (const [k, minVal, maxVal] of numRanges) {
              if (k in merged && (typeof merged[k] !== 'number' || !Number.isFinite(merged[k] as number) || (merged[k] as number) < minVal || (merged[k] as number) > maxVal)) {
                reasons.push(`${k} fuera de rango (${minVal}-${maxVal})`);
              }
            }
            const createdAt = existing.createdAt;
            if (!createdAt || typeof createdAt !== 'object' || !('toDate' in createdAt)) {
              reasons.push('createdAt no es un Timestamp válido');
            }
            const stringLimits: Record<string, number> = {
              location: 120, description: 3000, name: 120, phone: 30, email: 160,
              notes: 4000, collaboratorName: 160, sentCollaborators: 3000, invoiceNumber: 40,
              quoteAddonsJson: 16000, commissionPaymentsJson: 12000, quoteVersionsJson: 8000,
              commissionTierLabel: 120, collabPaymentsJson: 12000, incidentsJson: 8000,
              commissionTermsSnapshotJson: 4000, commissionOverrideReason: 400,
              auditLogJson: 16000, propertyLabel: 200, projectRolesJson: 4000,
              milestonesJson: 12000, latestSurveyComment: 1000, portalSyncedAt: 40,
            };
            for (const [k, maxBytes] of Object.entries(stringLimits)) {
              if (k in merged && (typeof merged[k] !== 'string' || getUtf8ByteLength(merged[k] as string) > maxBytes)) {
                reasons.push(`${k} inválido o supera ${maxBytes} bytes`);
              }
            }
            const idFields = ['collaboratorId', 'clientAccountId', 'propertyId'];
            for (const k of idFields) {
              if (k in merged && (typeof merged[k] !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(merged[k] as string))) {
                reasons.push(`${k} tiene formato de ID inválido`);
              }
            }
            const dateFields = ['commissionPaidDate', 'nextFollowUpDate', 'assignedDate', 'acceptedQuoteDate'];
            for (const k of dateFields) {
              if (k in merged && (typeof merged[k] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(merged[k] as string))) {
                reasons.push(`${k} no es fecha YYYY-MM-DD`);
              }
            }
            if (typeof merged.description === 'string' && getUtf8ByteLength(merged.description) < 10) {
              reasons.push('description tiene menos de 10 bytes');
            }
            if (!/^[a-zA-Z0-9_-]{1,128}$/.test(leadId)) {
              reasons.push(`leadId con formato inválido: "${leadId}"`);
            }
            if (typeof merged.location === 'string' && getUtf8ByteLength(merged.location) < 2) {
              reasons.push('location tiene menos de 2 bytes');
            }
            if (typeof merged.name === 'string' && getUtf8ByteLength(merged.name) < 2) {
              reasons.push('name tiene menos de 2 bytes');
            }
            if (typeof merged.phone === 'string' && (getUtf8ByteLength(merged.phone) < 7 || getUtf8ByteLength(merged.phone) > 30 || !/^[0-9+() .-]+$/.test(merged.phone))) {
              reasons.push(`phone no cumple formato/longitud (${getUtf8ByteLength(merged.phone)} bytes)`);
            }
            if (typeof merged.email === 'string' && (getUtf8ByteLength(merged.email) < 5 || getUtf8ByteLength(merged.email) > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(merged.email))) {
              reasons.push(`email no cumple formato/longitud (${getUtf8ByteLength(merged.email)} bytes)`);
            }
            const currentUser = auth.currentUser;
            if (!currentUser) {
              reasons.push('No hay sesión activa en Firebase Auth');
            } else {
              const emailLower = (currentUser.email || '').toLowerCase();
              if (!currentUser.emailVerified) {
                reasons.push(`Correo no verificado (${currentUser.email || 'sin email'})`);
              } else if (emailLower !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
                try {
                  const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
                  if (!adminSnap.exists()) {
                    reasons.push(`Usuario ${currentUser.email} sin documento en /admins/${currentUser.uid}`);
                  } else {
                    const ad = adminSnap.data() as Record<string, unknown>;
                    const role = String(ad.role || '');
                    const active = !('active' in ad) || ad.active === true;
                    if (!active) {
                      reasons.push(`Usuario ${currentUser.email} está desactivado en /admins`);
                    } else if (!['superadmin', 'admin', 'gestor'].includes(role)) {
                      reasons.push(`Rol "${role}" sin permiso de edición operativa en expedientes (${currentUser.email})`);
                    }
                  }
                } catch {
                  reasons.push(`No se pudo comprobar rol de ${currentUser.email}`);
                }
              }
            }
            const changedKeys = Object.keys(payload).filter((k) => {
              if (k === 'updatedAt') return false;
              return JSON.stringify(existing[k]) !== JSON.stringify(merged[k]);
            });
            if (reasons.length === 0) {
              let tokenInfo = 'sin token';
              if (currentUser) {
                try {
                  const tokenResult = await currentUser.getIdTokenResult(false);
                  tokenInfo = `jwt:${String(tokenResult.claims.email || 'sin-email')}/v:${String(tokenResult.claims.email_verified)}`;
                } catch {
                  tokenInfo = 'jwt:error';
                }
              }
              const shapeInfo = changedKeys.map((k) => {
                const v = merged[k];
                if (v === undefined) return `${k}:del`;
                if (typeof v === 'string') return `${k}:str(${getUtf8ByteLength(v)}B)`;
                if (typeof v === 'number') return `${k}:num(${v})`;
                return `${k}:${typeof v}`;
              });
              reasons.push(
                `Regla Firestore denegada sin fallo local (usuario: ${currentUser?.email || 'anon'}, verificada: ${String(currentUser?.emailVerified)}, ${tokenInfo}, cambios: ${shapeInfo.join(', ') || 'solo updatedAt'})`,
              );
            }
          }
        } catch (diagErr) {
          reasons.push(`No se pudo inspeccionar el documento: ${diagErr instanceof Error ? diagErr.message : String(diagErr)}`);
        }
        console.error('Lead update rule diagnosis:', { leadId, reasons });
        throw new Error(`[lead-rule-check] ${reasons.join(' · ')}`);
      }
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // Keep public non-PII status mirror synced when referenceId & (status, serviceType or publicStatusMirror) are provided
  if (
    patch.referenceId &&
    /^RF-\d{4}-\d{4,6}$/.test(patch.referenceId) &&
    (patch.status || patch.serviceType || patch.publicStatusMirror)
  ) {
    const statusRef = doc(db, 'leadStatuses', patch.referenceId);
    try {
      const existingStatus = await getDoc(statusRef);
      const mirrorFields: Record<string, unknown> = {};
      if (patch.publicStatusMirror) {
        if (typeof patch.publicStatusMirror.progressPercent === 'number') {
          mirrorFields.progressPercent = Math.max(
            0,
            Math.min(100, Math.round(patch.publicStatusMirror.progressPercent)),
          );
        }
        if (typeof patch.publicStatusMirror.approvedAddonsCount === 'number') {
          mirrorFields.approvedAddonsCount = Math.max(
            0,
            Math.min(100, Math.round(patch.publicStatusMirror.approvedAddonsCount)),
          );
        }
        if (typeof patch.publicStatusMirror.pendingAddonsCount === 'number') {
          mirrorFields.pendingAddonsCount = Math.max(
            0,
            Math.min(100, Math.round(patch.publicStatusMirror.pendingAddonsCount)),
          );
        }
        if (typeof patch.publicStatusMirror.publicNote === 'string') {
          mirrorFields.publicNote = truncateUtf8(patch.publicStatusMirror.publicNote.trim(), 300);
        }
        if (typeof patch.publicStatusMirror.milestonesJson === 'string') {
          mirrorFields.milestonesJson = truncateUtf8(patch.publicStatusMirror.milestonesJson, 4000);
        }
      }
      if (existingStatus.exists()) {
        const statusPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
          ...mirrorFields,
        };
        if (patch.status) statusPatch.status = patch.status;
        if (patch.serviceType) statusPatch.serviceType = patch.serviceType;
        await updateDoc(statusRef, statusPatch);
      } else if (patch.serviceType && patch.status) {
        await setDoc(statusRef, {
          referenceId: patch.referenceId,
          serviceType: patch.serviceType,
          status: patch.status,
          updatedAt: serverTimestamp(),
          ...mirrorFields,
        });
      }
    } catch {
      console.warn('[lead-status] WARN could not sync public status mirror');
    }
  }
}

export async function deleteAdminLead(leadId: string, referenceId?: string): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  if (referenceId && /^RF-\d{4}-\d{4,6}$/.test(referenceId)) {
    try {
      await deleteDoc(doc(db, 'leadStatuses', referenceId));
    } catch {
      // Ignore if status mirror didn't exist for legacy leads
    }
  }
}

export interface AdminLeadCounterInfo {
  year: number;
  counterId: string;
  lastNumber: number;
  nextNumber: number;
  exists: boolean;
}

export async function getAdminLeadCounter(year = getCurrentMadridYear()): Promise<AdminLeadCounterInfo> {
  const safeYear = Math.min(2100, Math.max(2024, Math.trunc(year)));
  const counterId = `leads_${safeYear}`;
  try {
    const snap = await getDoc(doc(db, 'counters', counterId));
    const lastNumber = snap.exists() ? Math.max(0, Math.trunc(Number(snap.data()?.lastNumber || 0))) : 0;
    return {
      year: safeYear,
      counterId,
      lastNumber,
      nextNumber: lastNumber + 1,
      exists: snap.exists(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `counters/${counterId}`);
  }
}

export async function setAdminNextLeadNumber(
  nextNumber: number,
  year = getCurrentMadridYear(),
): Promise<AdminLeadCounterInfo> {
  const safeYear = Math.min(2100, Math.max(2024, Math.trunc(year)));
  const parsedNext = Math.trunc(nextNumber);
  if (!Number.isFinite(parsedNext) || parsedNext < 1 || parsedNext > 999999) {
    throw new Error('El número inicial debe ser un entero entre 1 y 999999.');
  }
  const counterId = `leads_${safeYear}`;
  const lastNumber = parsedNext - 1;
  try {
    await setDoc(doc(db, 'counters', counterId), {
      year: safeYear,
      lastNumber,
      lastLeadId: 'admin_reset',
      updatedAt: serverTimestamp(),
    });
    return {
      year: safeYear,
      counterId,
      lastNumber,
      nextNumber: parsedNext,
      exists: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `counters/${counterId}`);
  }
}

async function deleteAllDocsInCollection(collectionName: string): Promise<number> {
  let totalDeleted = 0;
  const maxBatches = 50;
  for (let i = 0; i < maxBatches; i++) {
    const snap = await getDocs(query(collection(db, collectionName), limit(250)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
    totalDeleted += snap.size;
    if (snap.size < 250) break;
  }
  return totalDeleted;
}

export interface PurgeAdminDataOptions {
  deleteLeads: boolean;
  deleteCollaborators: boolean;
  resetCounter: boolean;
  year?: number;
}

export interface PurgeAdminDataResult {
  deletedLeads: number;
  deletedStatuses: number;
  deletedCollaborators: number;
  deletedPortalProjects: number;
  deletedPortalSubmissions: number;
  deletedApprovalTokens: number;
  counterResetToYear?: number;
}

export async function purgeAdminData(
  options: PurgeAdminDataOptions & {
    deletePortalData?: boolean;
    deleteApprovalTokens?: boolean;
  },
): Promise<PurgeAdminDataResult> {
  let deletedLeads = 0;
  let deletedStatuses = 0;
  let deletedCollaborators = 0;
  let deletedPortalProjects = 0;
  let deletedPortalSubmissions = 0;
  let deletedApprovalTokens = 0;
  let counterResetToYear: number | undefined;

  if (options.deleteLeads) {
    try {
      deletedLeads = await deleteAllDocsInCollection('leads');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'leads');
    }
    try {
      deletedStatuses = await deleteAllDocsInCollection('leadStatuses');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'leadStatuses');
    }
  }

  if (options.deleteCollaborators) {
    try {
      deletedCollaborators = await deleteAllDocsInCollection('collaborators');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'collaborators');
    }
  }

  if (options.deletePortalData) {
    try {
      deletedPortalProjects = await deleteAllDocsInCollection('portalProjects');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'portalProjects');
    }
    try {
      deletedPortalSubmissions = await deleteAllDocsInCollection('portalSubmissions');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'portalSubmissions');
    }
  }

  if (options.deleteApprovalTokens) {
    try {
      deletedApprovalTokens = await deleteAllDocsInCollection('approvalTokens');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'approvalTokens');
    }
  }

  if (options.resetCounter) {
    const targetYear = options.year ?? getCurrentMadridYear();
    await setAdminNextLeadNumber(1, targetYear);
    counterResetToYear = targetYear;
  }

  return {
    deletedLeads,
    deletedStatuses,
    deletedCollaborators,
    deletedPortalProjects,
    deletedPortalSubmissions,
    deletedApprovalTokens,
    counterResetToYear,
  };
}

export function buildCollaboratorSummary(lead: LeadRecord): string {
  const surfaceText =
    lead.surfaceM2 !== undefined ? `${lead.surfaceM2} m²` : 'No especificada';
  return [
    `Oportunidad de reforma · Ref. ${lead.referenceId}`,
    `Tipo: ${lead.serviceType}`,
    `Zona: ${lead.location}`,
    `Superficie aprox.: ${surfaceText}`,
    `Inicio previsto: ${lead.timeline}`,
    `Presupuesto orientativo: ${lead.budget}`,
    `Descripción: ${lead.description}`,
  ].join('\n');
}
