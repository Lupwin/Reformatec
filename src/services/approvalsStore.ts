import {
  collection,
  doc,
  type DocumentData,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { resolvePublicBaseUrl } from './adminSettingsStore';

export type ApprovalKind = 'ampliacion' | 'presupuesto' | 'contrato' | 'encuesta';
export type ApprovalStatus = 'pendiente' | 'aprobado' | 'rechazado' | 'caducado';

export const APPROVAL_KIND_LABELS: Record<ApprovalKind, string> = {
  ampliacion: 'Ampliación de obra',
  presupuesto: 'Presupuesto inicial',
  contrato: 'Contrato / Anexo',
  encuesta: 'Encuesta de satisfacción',
};

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  pendiente: 'Pendiente',
  aprobado: 'Aprobado / Firmado',
  rechazado: 'Rechazado',
  caducado: 'Caducado',
};

export const APPROVAL_STATUS_STYLES: Record<ApprovalStatus, string> = {
  pendiente: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  aprobado: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  rechazado: 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]',
  caducado: 'border-[#14263D]/20 bg-[#f3f4f6] text-[#4b5563]',
};

export interface ApprovalTokenRecord {
  id: string;
  tokenId: string;
  kind: ApprovalKind;
  status: ApprovalStatus;
  leadId?: string;
  leadReference?: string;
  contractId?: string;
  contractNumber?: string;
  addonId?: string;
  collaboratorId?: string;
  collaboratorName?: string;
  title: string;
  summaryText: string;
  recipientName: string;
  recipientEmail?: string;
  amountExVat?: number;
  vatRate?: number;
  docVersion?: string;
  contentHash?: string;
  expiresAtIso: string;
  decisionByName?: string;
  decisionByIdDoc?: string;
  decisionNote?: string;
  rating?: number;
  publishConsent?: boolean;
  decidedAt: Date | null;
  syncedToRecord?: boolean;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function generateSecureApprovalToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export function buildApprovalUrl(tokenId: string, publicBaseUrl?: string | null): string {
  const base = resolvePublicBaseUrl(publicBaseUrl);
  return `${base}/aprobar?token=${encodeURIComponent(tokenId)}`;
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function mapApprovalDoc(
  id: string,
  d: Record<string, unknown>,
): ApprovalTokenRecord {
  const kind: ApprovalKind =
    d.kind === 'presupuesto' || d.kind === 'contrato' || d.kind === 'encuesta'
      ? d.kind
      : 'ampliacion';
  const status: ApprovalStatus =
    d.status === 'aprobado' || d.status === 'rechazado' || d.status === 'caducado'
      ? d.status
      : 'pendiente';
  return {
    id,
    tokenId: String(d.tokenId || id),
    kind,
    status,
    leadId: typeof d.leadId === 'string' ? d.leadId : undefined,
    leadReference: typeof d.leadReference === 'string' ? d.leadReference : undefined,
    contractId: typeof d.contractId === 'string' ? d.contractId : undefined,
    contractNumber: typeof d.contractNumber === 'string' ? d.contractNumber : undefined,
    addonId: typeof d.addonId === 'string' ? d.addonId : undefined,
    collaboratorId: typeof d.collaboratorId === 'string' ? d.collaboratorId : undefined,
    collaboratorName: typeof d.collaboratorName === 'string' ? d.collaboratorName : undefined,
    title: String(d.title || ''),
    summaryText: String(d.summaryText || ''),
    recipientName: String(d.recipientName || ''),
    recipientEmail: typeof d.recipientEmail === 'string' ? d.recipientEmail : undefined,
    amountExVat: typeof d.amountExVat === 'number' ? d.amountExVat : undefined,
    vatRate: typeof d.vatRate === 'number' ? d.vatRate : undefined,
    docVersion: typeof d.docVersion === 'string' ? d.docVersion : undefined,
    contentHash: typeof d.contentHash === 'string' ? d.contentHash : undefined,
    expiresAtIso: String(d.expiresAtIso || ''),
    decisionByName: typeof d.decisionByName === 'string' ? d.decisionByName : undefined,
    decisionByIdDoc: typeof d.decisionByIdDoc === 'string' ? d.decisionByIdDoc : undefined,
    decisionNote: typeof d.decisionNote === 'string' ? d.decisionNote : undefined,
    rating: typeof d.rating === 'number' ? d.rating : undefined,
    publishConsent: typeof d.publishConsent === 'boolean' ? d.publishConsent : undefined,
    decidedAt: toDateOrNull(d.decidedAt),
    syncedToRecord: Boolean(d.syncedToRecord),
    createdBy: String(d.createdBy || ''),
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export async function createApprovalToken(input: {
  kind: ApprovalKind;
  leadId?: string;
  leadReference?: string;
  contractId?: string;
  contractNumber?: string;
  addonId?: string;
  collaboratorId?: string;
  collaboratorName?: string;
  title: string;
  summaryText: string;
  recipientName: string;
  recipientEmail?: string;
  amountExVat?: number;
  vatRate?: number;
  docVersion?: string;
  contentHash?: string;
  expiresInDays?: number;
  publicBaseUrl?: string;
  createdBy: string;
}): Promise<{ tokenId: string; url: string; expiresAtIso: string }> {
  const tokenId = generateSecureApprovalToken();
  const days = Math.max(1, Math.min(90, input.expiresInDays ?? 14));
  const exp = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const expiresAtIso = exp.toISOString().slice(0, 10);

  const payload: Record<string, unknown> = {
    tokenId,
    kind: input.kind,
    status: 'pendiente',
    title: input.title.trim().slice(0, 200),
    summaryText: input.summaryText.trim().slice(0, 6000),
    recipientName: input.recipientName.trim().slice(0, 160),
    expiresAtIso,
    expiresAt: Timestamp.fromDate(exp),
    createdBy: (input.createdBy || 'admin').slice(0, 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.leadId?.trim()) payload.leadId = input.leadId.trim();
  if (input.leadReference?.trim()) payload.leadReference = input.leadReference.trim().slice(0, 30);
  if (input.contractId?.trim()) payload.contractId = input.contractId.trim();
  if (input.contractNumber?.trim()) payload.contractNumber = input.contractNumber.trim().slice(0, 30);
  if (input.addonId?.trim()) payload.addonId = input.addonId.trim().slice(0, 60);
  if (input.collaboratorId?.trim()) payload.collaboratorId = input.collaboratorId.trim();
  if (input.collaboratorName?.trim()) {
    payload.collaboratorName = input.collaboratorName.trim().slice(0, 160);
  }
  if (input.recipientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.recipientEmail.trim())) {
    payload.recipientEmail = input.recipientEmail.trim().slice(0, 160);
  }
  if (typeof input.amountExVat === 'number' && Number.isFinite(input.amountExVat) && input.amountExVat >= 0) {
    payload.amountExVat = Math.round(input.amountExVat * 100) / 100;
  }
  if (typeof input.vatRate === 'number' && Number.isFinite(input.vatRate)) {
    payload.vatRate = Math.max(0, Math.min(100, input.vatRate));
  }
  if (input.docVersion?.trim()) payload.docVersion = input.docVersion.trim().slice(0, 40);
  if (input.contentHash?.trim()) payload.contentHash = input.contentHash.trim().slice(0, 128);

  try {
    await setDoc(doc(db, 'approvalTokens', tokenId), payload);
    return { tokenId, url: buildApprovalUrl(tokenId, input.publicBaseUrl), expiresAtIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `approvalTokens/${tokenId}`);
  }
}

export type PublicApprovalFetchResult =
  | { status: 'found'; record: ApprovalTokenRecord }
  | { status: 'not_found' }
  | { status: 'error'; message: string };

export async function fetchPublicApprovalTokenDetailed(
  tokenId: string,
): Promise<PublicApprovalFetchResult> {
  const clean = tokenId.trim();
  if (!/^[a-zA-Z0-9_-]{24,64}$/.test(clean)) {
    return { status: 'not_found' };
  }
  try {
    const snap = await getDoc(doc(db, 'approvalTokens', clean));
    if (!snap.exists()) return { status: 'not_found' };
    return { status: 'found', record: mapApprovalDoc(snap.id, snap.data() as Record<string, unknown>) };
  } catch (err) {
    const code = String((err as { code?: string })?.code || '');
    if (code === 'permission-denied') {
      return {
        status: 'error',
        message: 'No tienes permiso para abrir este enlace. Solicita uno nuevo a Reformatec.',
      };
    }
    return {
      status: 'error',
      message:
        'Error de conexión al cargar el documento. Comprueba tu conexión a internet e inténtalo de nuevo.',
    };
  }
}

export async function fetchPublicApprovalToken(tokenId: string): Promise<ApprovalTokenRecord | null> {
  const result = await fetchPublicApprovalTokenDetailed(tokenId);
  return result.status === 'found' ? result.record : null;
}

export async function submitPublicApprovalDecision(
  tokenId: string,
  decision: {
    status: 'aprobado' | 'rechazado';
    decisionByName: string;
    decisionByIdDoc?: string;
    decisionNote?: string;
    rating?: number;
    publishConsent?: boolean;
  },
): Promise<void> {
  const payload: Record<string, unknown> = {
    status: decision.status,
    decisionByName: decision.decisionByName.trim().slice(0, 160),
    decidedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (decision.decisionByIdDoc?.trim()) {
    payload.decisionByIdDoc = decision.decisionByIdDoc.trim().slice(0, 40);
  }
  if (decision.decisionNote?.trim()) {
    payload.decisionNote = decision.decisionNote.trim().slice(0, 1000);
  }
  if (typeof decision.rating === 'number' && decision.rating >= 1 && decision.rating <= 5) {
    payload.rating = Math.round(decision.rating);
  }
  if (typeof decision.publishConsent === 'boolean') {
    payload.publishConsent = decision.publishConsent;
  }
  try {
    await updateDoc(doc(db, 'approvalTokens', tokenId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `approvalTokens/${tokenId}`);
  }
}

export async function fetchAdminApprovalTokens(maxItems = 250): Promise<ApprovalTokenRecord[]> {
  try {
    const q = query(
      collection(db, 'approvalTokens'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(maxItems, 1), 400)),
    );
    const snap = await getDocs(q);
    return snap.docs.map((s: QueryDocumentSnapshot<DocumentData>) =>
      mapApprovalDoc(s.id, s.data() as Record<string, unknown>),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'approvalTokens');
  }
}

export async function markApprovalSynced(tokenId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'approvalTokens', tokenId), {
      syncedToRecord: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `approvalTokens/${tokenId}`);
  }
}
