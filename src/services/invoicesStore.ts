import {
  collection,
  deleteDoc,
  doc,
  type DocumentData,
  getDocs,
  limit,
  orderBy,
  type Query,
  query,
  type QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  startAfter,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { type CommissionPaymentMethod } from '../utils/commissions';
import { serializeJsonWithLimit } from '../utils/safeJson';

export const SIF_VERSION = 'SIF-RF-1.0';

export type InvoiceSeries = 'ordinaria' | 'rectificativa';
export type InvoiceStatus = 'borrador' | 'emitida' | 'cobrada' | 'rectificada' | 'anulada';
export type RectificationType = 'total' | 'parcial';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  borrador: 'Borrador (sin numerar)',
  emitida: 'Emitida (pendiente)',
  cobrada: 'Cobrada',
  rectificada: 'Rectificada',
  anulada: 'Anulada',
};

export const INVOICE_STATUS_STYLES: Record<InvoiceStatus, string> = {
  borrador: 'border-[#5a6470]/30 bg-[#f1f5f9] text-[#475569]',
  emitida: 'border-[#005AA7]/30 bg-[#eef5fb] text-[#005AA7]',
  cobrada: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  rectificada: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  anulada: 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]',
};

export interface InvoicePartySnapshot {
  name: string;
  taxId?: string;
  address?: string;
  city?: string;
  email?: string;
  registryData?: string;
}

export interface InvoiceLineItem {
  concept: string;
  qty: number;
  unitPrice: number;
  total: number;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  series: InvoiceSeries;
  fiscalYear?: number;
  status: InvoiceStatus;
  issueDate: string;
  operationDate: string;
  dueDate?: string;
  paidDate?: string;
  leadId?: string;
  leadReference?: string;
  collaboratorId?: string;
  collaboratorName?: string;
  paymentMethod: CommissionPaymentMethod;
  issuer: InvoicePartySnapshot;
  recipient: InvoicePartySnapshot;
  items: InvoiceLineItem[];
  baseAmount: number;
  vatRate: number;
  vatAmount: number;
  irpfRate: number;
  irpfAmount: number;
  totalAmount: number;
  rectifiedInvoiceId?: string;
  rectifiedInvoiceNumber?: string;
  rectificationReason?: string;
  rectificationType?: RectificationType;
  annulmentReason?: string;
  annulledAt?: string;
  chainIndex?: number;
  previousHash?: string;
  hash?: string;
  sifVersion?: string;
  sentAt?: string;
  sentToEmail?: string;
  notes?: string;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface InvoiceCounterRecord {
  id: string;
  year: number;
  series: InvoiceSeries;
  prefix: string;
  lastNumber: number;
  lastHash: string;
  lastInvoiceId: string;
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function parseParty(raw: unknown): InvoicePartySnapshot {
  if (typeof raw !== 'string') return { name: '' };
  try {
    const p = JSON.parse(raw) as Partial<InvoicePartySnapshot>;
    return {
      name: String(p.name || ''),
      taxId: p.taxId ? String(p.taxId) : undefined,
      address: p.address ? String(p.address) : undefined,
      city: p.city ? String(p.city) : undefined,
      email: p.email ? String(p.email) : undefined,
      registryData: p.registryData ? String(p.registryData) : undefined,
    };
  } catch {
    return { name: '' };
  }
}

function parseItems(raw: unknown): InvoiceLineItem[] {
  if (typeof raw !== 'string') return [];
  try {
    const arr = JSON.parse(raw) as unknown[];
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => {
        const it = item as Partial<InvoiceLineItem>;
        const qty = Number(it.qty) || 1;
        const unitPrice = Number(it.unitPrice) || 0;
        const total = Number.isFinite(Number(it.total)) ? Number(it.total) : round2(qty * unitPrice);
        return {
          concept: String(it.concept || '').slice(0, 300),
          qty,
          unitPrice,
          total,
        };
      })
      .filter((x) => x.concept.trim().length > 0);
  } catch {
    return [];
  }
}

function mapInvoiceDoc(snap: QueryDocumentSnapshot<DocumentData>): InvoiceRecord {
  const d = snap.data();
  const series: InvoiceSeries = d.series === 'rectificativa' ? 'rectificativa' : 'ordinaria';
  const status: InvoiceStatus =
    d.status === 'borrador' ||
    d.status === 'cobrada' ||
    d.status === 'rectificada' ||
    d.status === 'anulada'
      ? d.status
      : 'emitida';
  const paymentMethod: CommissionPaymentMethod =
    d.paymentMethod === 'tarjeta' ||
    d.paymentMethod === 'efectivo' ||
    d.paymentMethod === 'bizum' ||
    d.paymentMethod === 'otro'
      ? d.paymentMethod
      : 'transferencia';

  return {
    id: snap.id,
    invoiceNumber: typeof d.invoiceNumber === 'string' ? d.invoiceNumber : '',
    series,
    fiscalYear: typeof d.fiscalYear === 'number' ? d.fiscalYear : undefined,
    status,
    issueDate: typeof d.issueDate === 'string' ? d.issueDate : '',
    operationDate: typeof d.operationDate === 'string' ? d.operationDate : '',
    dueDate: typeof d.dueDate === 'string' ? d.dueDate : undefined,
    paidDate: typeof d.paidDate === 'string' ? d.paidDate : undefined,
    leadId: typeof d.leadId === 'string' ? d.leadId : undefined,
    leadReference: typeof d.leadReference === 'string' ? d.leadReference : undefined,
    collaboratorId: typeof d.collaboratorId === 'string' ? d.collaboratorId : undefined,
    collaboratorName: typeof d.collaboratorName === 'string' ? d.collaboratorName : undefined,
    paymentMethod,
    issuer: parseParty(d.issuerSnapshotJson),
    recipient: parseParty(d.recipientSnapshotJson),
    items: parseItems(d.itemsJson),
    baseAmount: typeof d.baseAmount === 'number' ? d.baseAmount : 0,
    vatRate: typeof d.vatRate === 'number' ? d.vatRate : 21,
    vatAmount: typeof d.vatAmount === 'number' ? d.vatAmount : 0,
    irpfRate: typeof d.irpfRate === 'number' ? d.irpfRate : 0,
    irpfAmount: typeof d.irpfAmount === 'number' ? d.irpfAmount : 0,
    totalAmount: typeof d.totalAmount === 'number' ? d.totalAmount : 0,
    rectifiedInvoiceId:
      typeof d.rectifiedInvoiceId === 'string' ? d.rectifiedInvoiceId : undefined,
    rectifiedInvoiceNumber:
      typeof d.rectifiedInvoiceNumber === 'string' ? d.rectifiedInvoiceNumber : undefined,
    rectificationReason:
      typeof d.rectificationReason === 'string' ? d.rectificationReason : undefined,
    rectificationType:
      d.rectificationType === 'parcial' || d.rectificationType === 'total'
        ? d.rectificationType
        : undefined,
    annulmentReason: typeof d.annulmentReason === 'string' ? d.annulmentReason : undefined,
    annulledAt: typeof d.annulledAt === 'string' ? d.annulledAt : undefined,
    chainIndex: typeof d.chainIndex === 'number' ? d.chainIndex : undefined,
    previousHash: typeof d.previousHash === 'string' ? d.previousHash : undefined,
    hash: typeof d.hash === 'string' ? d.hash : undefined,
    sifVersion: typeof d.sifVersion === 'string' ? d.sifVersion : undefined,
    sentAt: typeof d.sentAt === 'string' ? d.sentAt : undefined,
    sentToEmail: typeof d.sentToEmail === 'string' ? d.sentToEmail : undefined,
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

/**
 * Generates a deterministic SHA-256 fingerprint chaining each issued invoice
 * to the previous one in the same (series, fiscalYear) sequence.
 */
export async function computeInvoiceChainHash(fields: {
  sifVersion: string;
  invoiceNumber: string;
  series: InvoiceSeries;
  fiscalYear: number;
  issueDate: string;
  operationDate: string;
  issuerTaxId?: string;
  recipientTaxId?: string;
  baseAmount: number;
  vatRate: number;
  vatAmount: number;
  irpfRate: number;
  irpfAmount: number;
  totalAmount: number;
  previousHash: string;
}): Promise<string> {
  const canonical = [
    fields.sifVersion,
    fields.invoiceNumber,
    fields.series,
    String(fields.fiscalYear),
    fields.issueDate,
    fields.operationDate,
    (fields.issuerTaxId || '').trim().toUpperCase(),
    (fields.recipientTaxId || '').trim().toUpperCase(),
    fields.baseAmount.toFixed(2),
    fields.vatRate.toFixed(2),
    fields.vatAmount.toFixed(2),
    fields.irpfRate.toFixed(2),
    fields.irpfAmount.toFixed(2),
    fields.totalAmount.toFixed(2),
    fields.previousHash,
  ].join('|');

  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

export async function verifyInvoiceHashChain(
  invoices: InvoiceRecord[],
): Promise<{ ok: boolean; checked: number; errors: string[] }> {
  const errors: string[] = [];
  const chained = invoices.filter(
    (inv) => inv.status !== 'borrador' && inv.hash && inv.chainIndex && inv.fiscalYear,
  );
  const groups = new Map<string, InvoiceRecord[]>();
  for (const inv of chained) {
    const key = `${inv.series}_${inv.fiscalYear}`;
    const list = groups.get(key) || [];
    list.push(inv);
    groups.set(key, list);
  }

  for (const [key, list] of groups.entries()) {
    list.sort((a, b) => (a.chainIndex || 0) - (b.chainIndex || 0));
    let expectedPrev = 'GENESIS';
    for (const inv of list) {
      if ((inv.previousHash || '') !== expectedPrev) {
        errors.push(`${key} · ${inv.invoiceNumber}: enlace previousHash no coincide.`);
      }
      const recomputed = await computeInvoiceChainHash({
        sifVersion: inv.sifVersion || SIF_VERSION,
        invoiceNumber: inv.invoiceNumber,
        series: inv.series,
        fiscalYear: inv.fiscalYear || Number(inv.issueDate.slice(0, 4)),
        issueDate: inv.issueDate,
        operationDate: inv.operationDate,
        issuerTaxId: inv.issuer.taxId,
        recipientTaxId: inv.recipient.taxId,
        baseAmount: inv.baseAmount,
        vatRate: inv.vatRate,
        vatAmount: inv.vatAmount,
        irpfRate: inv.irpfRate,
        irpfAmount: inv.irpfAmount,
        totalAmount: inv.totalAmount,
        previousHash: inv.previousHash || 'GENESIS',
      });
      if (recomputed !== inv.hash) {
        errors.push(`${key} · ${inv.invoiceNumber}: huella SHA-256 alterada.`);
      }
      expectedPrev = inv.hash || '';
    }
  }

  return { ok: errors.length === 0, checked: chained.length, errors };
}

export async function fetchAdminInvoices(maxItems = 300): Promise<InvoiceRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 500);
  const path = 'invoices';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map(mapInvoiceDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/** Paginates across the entire invoices collection so SIF SHA-256 verification never truncates above 300 docs. */
export async function fetchAllAdminInvoices(batchSize = 250): Promise<InvoiceRecord[]> {
  const path = 'invoices';
  const all: InvoiceRecord[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = Math.min(Math.max(batchSize, 50), 500);
  try {
    for (let page = 0; page < 40; page++) {
      const q: Query<DocumentData> = cursor
        ? query(collection(db, path), orderBy('createdAt', 'desc'), startAfter(cursor), limit(pageSize))
        : query(collection(db, path), orderBy('createdAt', 'desc'), limit(pageSize));
      const snap = await getDocs(q);
      if (snap.empty) break;
      for (const docSnap of snap.docs) {
        all.push(mapInvoiceDoc(docSnap));
      }
      if (snap.docs.length < pageSize) break;
      cursor = snap.docs[snap.docs.length - 1];
    }
    return all;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function verifyAllInvoiceHashChains(): Promise<{
  ok: boolean;
  checked: number;
  totalLoaded: number;
  errors: string[];
}> {
  const allInvoices = await fetchAllAdminInvoices(250);
  const report = await verifyInvoiceHashChain(allInvoices);
  return { ...report, totalLoaded: allInvoices.length };
}

export async function fetchInvoiceCounters(): Promise<InvoiceCounterRecord[]> {
  const path = 'invoiceCounters';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        year: typeof data.year === 'number' ? data.year : 0,
        series: data.series === 'rectificativa' ? 'rectificativa' : 'ordinaria',
        prefix: typeof data.prefix === 'string' ? data.prefix : 'F',
        lastNumber: typeof data.lastNumber === 'number' ? data.lastNumber : 0,
        lastHash: typeof data.lastHash === 'string' ? data.lastHash : '',
        lastInvoiceId: typeof data.lastInvoiceId === 'string' ? data.lastInvoiceId : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface IssueInvoiceInput {
  series: InvoiceSeries;
  issueDate: string;
  operationDate: string;
  dueDate?: string;
  leadId?: string;
  leadReference?: string;
  collaboratorId?: string;
  collaboratorName?: string;
  paymentMethod: CommissionPaymentMethod;
  issuer: InvoicePartySnapshot;
  recipient: InvoicePartySnapshot;
  items: InvoiceLineItem[];
  vatRate: number;
  irpfRate: number;
  rectifiedInvoiceId?: string;
  rectifiedInvoiceNumber?: string;
  rectificationReason?: string;
  rectificationType?: RectificationType;
  notes?: string;
  createdBy: string;
  draftInvoiceId?: string;
}

function calculateInvoiceTotals(input: Pick<IssueInvoiceInput, 'series' | 'items' | 'vatRate' | 'irpfRate'>) {
  const rawBase = round2(input.items.reduce((acc, it) => acc + round2(it.total), 0));
  const baseAmount =
    input.series === 'rectificativa' && rawBase > 0 ? round2(-rawBase) : rawBase;
  const vatAmount = round2(baseAmount * (input.vatRate / 100));
  const irpfAmount = round2(baseAmount * (input.irpfRate / 100));
  const totalAmount = round2(baseAmount + vatAmount - irpfAmount);
  return { baseAmount, vatAmount, irpfAmount, totalAmount };
}

function buildOptionalInvoiceFields(input: IssueInvoiceInput): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  if (input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate)) extra.dueDate = input.dueDate;
  if (input.leadId?.trim()) extra.leadId = input.leadId.trim();
  if (input.leadReference?.trim()) extra.leadReference = input.leadReference.trim().slice(0, 30);
  if (input.collaboratorId?.trim()) extra.collaboratorId = input.collaboratorId.trim();
  if (input.collaboratorName?.trim()) {
    extra.collaboratorName = input.collaboratorName.trim().slice(0, 160);
  }
  if (input.rectifiedInvoiceId?.trim()) {
    extra.rectifiedInvoiceId = input.rectifiedInvoiceId.trim();
  }
  if (input.rectifiedInvoiceNumber?.trim()) {
    extra.rectifiedInvoiceNumber = input.rectifiedInvoiceNumber.trim().slice(0, 40);
  }
  if (input.rectificationReason?.trim()) {
    extra.rectificationReason = input.rectificationReason.trim().slice(0, 600);
  }
  if (input.series === 'rectificativa') {
    extra.rectificationType = input.rectificationType === 'parcial' ? 'parcial' : 'total';
  }
  if (input.notes?.trim()) extra.notes = input.notes.trim().slice(0, 2000);
  return extra;
}

/**
 * Saves an editable draft WITHOUT consuming a sequence number or chaining a hash.
 */
export async function saveDraftInvoice(input: IssueInvoiceInput): Promise<InvoiceRecord> {
  const invoiceRef = input.draftInvoiceId
    ? doc(db, 'invoices', input.draftInvoiceId)
    : doc(collection(db, 'invoices'));
  const fiscalYear = Number(input.issueDate.slice(0, 4)) || new Date().getFullYear();
  const placeholder = `BORRADOR-${invoiceRef.id.slice(0, 6).toUpperCase()}`;
  const { baseAmount, vatAmount, irpfAmount, totalAmount } = calculateInvoiceTotals(input);

  const payload: Record<string, unknown> = {
    invoiceNumber: placeholder,
    series: input.series,
    fiscalYear,
    status: 'borrador',
    issueDate: input.issueDate,
    operationDate: input.operationDate,
    paymentMethod: input.paymentMethod,
    issuerSnapshotJson: serializeJsonWithLimit(input.issuer, 4000, 'Datos fiscales del emisor'),
    recipientSnapshotJson: serializeJsonWithLimit(
      input.recipient,
      4000,
      'Datos fiscales del cliente',
    ),
    itemsJson: serializeJsonWithLimit(input.items, 12000, 'Líneas de factura'),
    baseAmount,
    vatRate: round2(input.vatRate),
    vatAmount,
    irpfRate: round2(input.irpfRate),
    irpfAmount,
    totalAmount,
    createdBy: (input.createdBy || 'admin').slice(0, 160),
    updatedAt: serverTimestamp(),
    ...buildOptionalInvoiceFields(input),
  };

  try {
    await runTransaction(db, async (tx) => {
      if (input.draftInvoiceId) {
        const snap = await tx.get(invoiceRef);
        if (!snap.exists()) throw new Error('Borrador no encontrado.');
        if (snap.data().status !== 'borrador') {
          throw new Error('Solo se pueden editar facturas en estado borrador.');
        }
        tx.update(invoiceRef, payload);
      } else {
        tx.set(invoiceRef, { ...payload, createdAt: serverTimestamp() });
      }
    });

    return {
      id: invoiceRef.id,
      invoiceNumber: placeholder,
      series: input.series,
      fiscalYear,
      status: 'borrador',
      issueDate: input.issueDate,
      operationDate: input.operationDate,
      dueDate: input.dueDate,
      leadId: input.leadId,
      leadReference: input.leadReference,
      collaboratorId: input.collaboratorId,
      collaboratorName: input.collaboratorName,
      paymentMethod: input.paymentMethod,
      issuer: input.issuer,
      recipient: input.recipient,
      items: input.items,
      baseAmount,
      vatRate: round2(input.vatRate),
      vatAmount,
      irpfRate: round2(input.irpfRate),
      irpfAmount,
      totalAmount,
      rectifiedInvoiceId: input.rectifiedInvoiceId,
      rectifiedInvoiceNumber: input.rectifiedInvoiceNumber,
      rectificationReason: input.rectificationReason,
      rectificationType:
        input.series === 'rectificativa' ? input.rectificationType || 'total' : undefined,
      notes: input.notes,
      createdBy: input.createdBy,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, input.draftInvoiceId ? OperationType.UPDATE : OperationType.CREATE, 'invoices');
  }
}

/**
 * Atomically reserves the next monotonic sequence number in
 * /invoiceCounters/{series}_{year}, computes the SHA-256 chain hash, and emits
 * the immutable invoice record (optionally promoting an existing borrador).
 */
export async function issueInvoiceAtomic(input: IssueInvoiceInput): Promise<InvoiceRecord> {
  const settingsRef = doc(db, 'adminSettings', 'operations');
  const isPromotingDraft = Boolean(input.draftInvoiceId?.trim());
  const invoiceRef = isPromotingDraft
    ? doc(db, 'invoices', input.draftInvoiceId!.trim())
    : doc(collection(db, 'invoices'));
  const fiscalYear = Number(input.issueDate.slice(0, 4)) || new Date().getFullYear();
  const isRect = input.series === 'rectificativa';
  const counterId = `${input.series}_${fiscalYear}`;
  const counterRef = doc(db, 'invoiceCounters', counterId);
  const { baseAmount, vatAmount, irpfAmount, totalAmount } = calculateInvoiceTotals(input);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [settingsSnap, counterSnap, draftSnap] = await Promise.all([
        tx.get(settingsRef),
        tx.get(counterRef),
        isPromotingDraft ? tx.get(invoiceRef) : Promise.resolve(null),
      ]);

      if (isPromotingDraft) {
        if (!draftSnap || !draftSnap.exists() || draftSnap.data().status !== 'borrador') {
          throw new Error('La factura borrador no existe o ya fue emitida.');
        }
      }

      const sd = settingsSnap.exists() ? settingsSnap.data() : null;
      const invoicePrefix =
        sd && typeof sd.invoicePrefix === 'string' && sd.invoicePrefix.trim()
          ? sd.invoicePrefix.trim().slice(0, 16)
          : 'F';
      const rectificativePrefix =
        sd && typeof sd.rectificativePrefix === 'string' && sd.rectificativePrefix.trim()
          ? sd.rectificativePrefix.trim().slice(0, 16)
          : 'R';
      const prefix = isRect ? rectificativePrefix : invoicePrefix;

      const counterExists = counterSnap.exists();
      const prevNumber = counterExists ? Number(counterSnap.data().lastNumber) || 0 : 0;
      const previousHash =
        counterExists && typeof counterSnap.data().lastHash === 'string' && counterSnap.data().lastHash
          ? String(counterSnap.data().lastHash)
          : 'GENESIS';
      const nextNumber = prevNumber + 1;
      const invoiceNumber = `${prefix}${fiscalYear}-${String(nextNumber).padStart(4, '0')}`;

      const hash = await computeInvoiceChainHash({
        sifVersion: SIF_VERSION,
        invoiceNumber,
        series: input.series,
        fiscalYear,
        issueDate: input.issueDate,
        operationDate: input.operationDate,
        issuerTaxId: input.issuer.taxId,
        recipientTaxId: input.recipient.taxId,
        baseAmount,
        vatRate: round2(input.vatRate),
        vatAmount,
        irpfRate: round2(input.irpfRate),
        irpfAmount,
        totalAmount,
        previousHash,
      });

      const counterPayload = {
        year: fiscalYear,
        series: input.series,
        prefix,
        lastNumber: nextNumber,
        lastHash: hash,
        lastInvoiceId: invoiceRef.id,
        updatedAt: serverTimestamp(),
      };
      if (counterExists) {
        tx.update(counterRef, counterPayload);
      } else {
        tx.set(counterRef, counterPayload);
      }

      const invoicePayload: Record<string, unknown> = {
        invoiceNumber,
        series: input.series,
        fiscalYear,
        status: 'emitida',
        issueDate: input.issueDate,
        operationDate: input.operationDate,
        paymentMethod: input.paymentMethod,
        issuerSnapshotJson: serializeJsonWithLimit(
          input.issuer,
          4000,
          'Datos fiscales del emisor',
        ),
        recipientSnapshotJson: serializeJsonWithLimit(
          input.recipient,
          4000,
          'Datos fiscales del cliente',
        ),
        itemsJson: serializeJsonWithLimit(input.items, 12000, 'Líneas de factura'),
        baseAmount,
        vatRate: round2(input.vatRate),
        vatAmount,
        irpfRate: round2(input.irpfRate),
        irpfAmount,
        totalAmount,
        chainIndex: nextNumber,
        previousHash,
        hash,
        sifVersion: SIF_VERSION,
        createdBy: (input.createdBy || 'admin').slice(0, 160),
        updatedAt: serverTimestamp(),
        ...buildOptionalInvoiceFields(input),
      };

      if (isPromotingDraft) {
        tx.update(invoiceRef, invoicePayload);
      } else {
        tx.set(invoiceRef, { ...invoicePayload, createdAt: serverTimestamp() });
      }

      // Only mark original invoice as 'rectificada' on a total rectification
      const rectType: RectificationType = input.rectificationType === 'parcial' ? 'parcial' : 'total';
      if (isRect && rectType === 'total' && input.rectifiedInvoiceId?.trim()) {
        const origRef = doc(db, 'invoices', input.rectifiedInvoiceId.trim());
        tx.update(origRef, {
          status: 'rectificada',
          updatedAt: serverTimestamp(),
        });
      }

      return { invoiceNumber, chainIndex: nextNumber, previousHash, hash };
    });

    return {
      id: invoiceRef.id,
      invoiceNumber: result.invoiceNumber,
      series: input.series,
      fiscalYear,
      status: 'emitida',
      issueDate: input.issueDate,
      operationDate: input.operationDate,
      dueDate: input.dueDate,
      leadId: input.leadId,
      leadReference: input.leadReference,
      collaboratorId: input.collaboratorId,
      collaboratorName: input.collaboratorName,
      paymentMethod: input.paymentMethod,
      issuer: input.issuer,
      recipient: input.recipient,
      items: input.items,
      baseAmount,
      vatRate: round2(input.vatRate),
      vatAmount,
      irpfRate: round2(input.irpfRate),
      irpfAmount,
      totalAmount,
      rectifiedInvoiceId: input.rectifiedInvoiceId,
      rectifiedInvoiceNumber: input.rectifiedInvoiceNumber,
      rectificationReason: input.rectificationReason,
      rectificationType: isRect ? input.rectificationType || 'total' : undefined,
      chainIndex: result.chainIndex,
      previousHash: result.previousHash,
      hash: result.hash,
      sifVersion: SIF_VERSION,
      notes: input.notes,
      createdBy: input.createdBy,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'invoices');
  }
}

export async function updateInvoiceStatus(
  invoiceId: string,
  patch: {
    status?: InvoiceStatus;
    paidDate?: string;
    sentAt?: string;
    sentToEmail?: string;
    notes?: string;
    annulmentReason?: string;
    annulledAt?: string;
  },
): Promise<void> {
  const path = `invoices/${invoiceId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status) payload.status = patch.status;
  if (patch.paidDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.paidDate)) {
    payload.paidDate = patch.paidDate;
  }
  if (patch.sentAt) payload.sentAt = patch.sentAt.slice(0, 40);
  if (patch.sentToEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.sentToEmail)) {
    payload.sentToEmail = patch.sentToEmail.trim().slice(0, 160);
  }
  if (patch.notes !== undefined) payload.notes = patch.notes.trim().slice(0, 2000);
  if (patch.annulmentReason !== undefined) {
    payload.annulmentReason = patch.annulmentReason.trim().slice(0, 600);
  }
  if (patch.annulledAt) payload.annulledAt = patch.annulledAt.slice(0, 40);
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function annulInvoiceRecord(invoiceId: string, reason: string): Promise<void> {
  const cleanReason = reason.trim();
  if (cleanReason.length < 5) {
    throw new Error('Indica un motivo de anulación (mínimo 5 caracteres).');
  }
  await updateInvoiceStatus(invoiceId, {
    status: 'anulada',
    annulmentReason: cleanReason,
    annulledAt: new Date().toISOString().slice(0, 19),
  });
}

export async function deleteDraftInvoice(invoiceId: string): Promise<void> {
  const path = `invoices/${invoiceId}`;
  try {
    await deleteDoc(doc(db, 'invoices', invoiceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
