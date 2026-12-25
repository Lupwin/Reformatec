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
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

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

export const COMMISSION_STATUS_OPTIONS = ['pendiente', 'facturada', 'cobrada'] as const;

export type CommissionStatus = (typeof COMMISSION_STATUS_OPTIONS)[number];

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  pendiente: 'Pendiente',
  facturada: 'Facturada',
  cobrada: 'Cobrada',
};

export const COMMISSION_BILLING_TYPE_OPTIONS = ['facturable', 'efectivo'] as const;

export type CommissionBillingType = (typeof COMMISSION_BILLING_TYPE_OPTIONS)[number];

export const COMMISSION_BILLING_TYPE_LABELS: Record<CommissionBillingType, string> = {
  facturable: 'Con factura (facturable)',
  efectivo: 'Efectivo (sin factura)',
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
  return entries
    .map((entry) => {
      const date = entry.date.trim();
      const name = entry.name.replace(/\|/g, '/').trim().replace(/\s+/g, ' ');
      const status = entry.status || 'enviada';
      const note = (entry.note || '').replace(/\|/g, '/').replace(/\n/g, ' ').trim();
      return note ? `${date}|${name}|${status}|${note}` : `${date}|${name}|${status}`;
    })
    .join('\n')
    .slice(0, 3000);
}

export function getTodayMadridIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export interface QuoteAddon {
  id: string;
  date: string;
  concept: string;
  amount: number;
}

export interface CommissionPayment {
  id: string;
  date: string;
  amount: number;
  billingType: CommissionBillingType;
  status: CommissionStatus;
  invoiceNumber?: string;
  note?: string;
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
      result.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createClientItemId('ext'),
        date,
        concept,
        amount: Math.round(amount * 100) / 100,
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeQuoteAddons(addons: QuoteAddon[]): string {
  const clean = addons
    .map((a) => ({
      id: a.id.trim().slice(0, 40) || createClientItemId('ext'),
      date: /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : getTodayMadridIso(),
      concept: a.concept.trim().slice(0, 160),
      amount: Math.round(a.amount * 100) / 100,
    }))
    .filter((a) => a.concept.length > 0 && Number.isFinite(a.amount) && a.amount !== 0);
  if (clean.length === 0) return '';
  return JSON.stringify(clean).slice(0, 8000);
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
      return {
        id: p.id.trim().slice(0, 40) || createClientItemId('pag'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : getTodayMadridIso(),
        amount: Math.round(p.amount * 100) / 100,
        billingType: p.billingType === 'efectivo' ? 'efectivo' : 'facturable',
        status: (COMMISSION_STATUS_OPTIONS as readonly string[]).includes(p.status)
          ? p.status
          : 'pendiente',
        ...(inv ? { invoiceNumber: inv } : {}),
        ...(note ? { note } : {}),
      };
    })
    .filter((p) => Number.isFinite(p.amount) && p.amount > 0);
  if (clean.length === 0) return '';
  return JSON.stringify(clean).slice(0, 12000);
}

export function sumQuoteAddons(addons: QuoteAddon[]): number {
  return Math.round(addons.reduce((sum, a) => sum + (Number.isFinite(a.amount) ? a.amount : 0), 0) * 100) / 100;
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

  const sanitizedLocation = input.location.trim().slice(0, 120);
  const sanitizedDescription = input.description.trim().slice(0, 3000);
  const sanitizedName = input.name.trim().slice(0, 120);
  const sanitizedPhone = input.phone.trim().replace(/[^0-9+() .-]/g, '').slice(0, 30);
  const sanitizedEmail = input.email.trim().slice(0, 160);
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

      const sanitizedSource = (input.source || '').replace(/\s+/g, ' ').trim().slice(0, 160);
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
    payload.location = patch.location.trim().slice(0, 120);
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
    payload.description = patch.description.trim().slice(0, 3000);
  }
  if (patch.name !== undefined) {
    payload.name = patch.name.trim().slice(0, 120);
  }
  if (patch.phone !== undefined) {
    payload.phone = patch.phone.trim().replace(/[^0-9+() .-]/g, '').slice(0, 30);
  }
  if (patch.email !== undefined) {
    payload.email = patch.email.trim().slice(0, 160);
  }
  if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.notes !== undefined) {
    payload.notes = patch.notes.slice(0, 4000);
  }
  if (patch.collaboratorName !== undefined) {
    payload.collaboratorName = patch.collaboratorName.trim().slice(0, 160);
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
    const cleanInv = (patch.invoiceNumber || '').trim().slice(0, 40);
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
    const cleanAddons = (patch.quoteAddonsJson || '').trim().slice(0, 8000);
    if (!cleanAddons) {
      payload.quoteAddonsJson = deleteField();
    } else {
      payload.quoteAddonsJson = cleanAddons;
    }
  }
  if (patch.commissionPaymentsJson !== undefined) {
    const cleanPayments = (patch.commissionPaymentsJson || '').trim().slice(0, 12000);
    if (!cleanPayments) {
      payload.commissionPaymentsJson = deleteField();
    } else {
      payload.commissionPaymentsJson = cleanPayments;
    }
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
    const cleanLog = (patch.sentCollaborators || '').trim().slice(0, 3000);
    if (!cleanLog) {
      payload.sentCollaborators = deleteField();
    } else {
      payload.sentCollaborators = cleanLog;
    }
  }

  try {
    await updateDoc(doc(db, 'leads', leadId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  // Keep public non-PII status mirror synced when referenceId & (status or serviceType) are provided
  if (
    patch.referenceId &&
    /^RF-\d{4}-\d{4,6}$/.test(patch.referenceId) &&
    (patch.status || patch.serviceType)
  ) {
    const statusRef = doc(db, 'leadStatuses', patch.referenceId);
    try {
      const existingStatus = await getDoc(statusRef);
      if (existingStatus.exists()) {
        const statusPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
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
  counterResetToYear?: number;
}

export async function purgeAdminData(
  options: PurgeAdminDataOptions,
): Promise<PurgeAdminDataResult> {
  let deletedLeads = 0;
  let deletedStatuses = 0;
  let deletedCollaborators = 0;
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

  if (options.resetCounter) {
    const targetYear = options.year ?? getCurrentMadridYear();
    await setAdminNextLeadNumber(1, targetYear);
    counterResetToYear = targetYear;
  }

  return {
    deletedLeads,
    deletedStatuses,
    deletedCollaborators,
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
