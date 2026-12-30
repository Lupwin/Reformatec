import {
  addDoc,
  collection,
  doc,
  type DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { type CollaboratorRecord } from './collaboratorsStore';
import { type LeadRecord, parseCollabPayments, parseQuoteAddons, sumCollabPayments } from './leadsStore';
import { computeComplianceSummary } from '../utils/compliance';
import { serializeJsonWithLimit } from '../utils/safeJson';

export type PortalSubmissionType =
  | 'aceptacion_obra'
  | 'cobro_cliente'
  | 'propuesta_ampliacion'
  | 'documento_cumplimiento'
  | 'comentario';

export const PORTAL_SUBMISSION_TYPE_LABELS: Record<PortalSubmissionType, string> = {
  aceptacion_obra: 'Aceptación de obra',
  cobro_cliente: 'Cobro recibido del cliente',
  propuesta_ampliacion: 'Propuesta de ampliación',
  documento_cumplimiento: 'Actualización documental',
  comentario: 'Comentario / aviso',
};

export interface CollaboratorPortalRecord {
  id: string;
  portalKey: string;
  email: string;
  collaboratorId: string;
  companyName: string;
  active: boolean;
  contractStatus?: string;
  insuranceExpiryDate?: string;
  verificationStatus?: string;
  complianceSummaryJson?: string;
  updatedAt: Date | null;
}

export interface PortalProjectRecord {
  id: string;
  leadId: string;
  referenceId: string;
  collaboratorId: string;
  collaboratorEmail: string;
  serviceType: string;
  location: string;
  surfaceM2?: number;
  status: string;
  clientFirstName?: string;
  quoteAmount?: number;
  commissionFixedAmount?: number;
  commissionPercent?: number;
  commissionStatus?: string;
  assignedDate?: string;
  milestonesJson?: string;
  addonsSummaryJson?: string;
  collabPaidTotal?: number;
  updatedAt: Date | null;
}

export interface PortalSubmissionRecord {
  id: string;
  collaboratorId: string;
  collaboratorEmail: string;
  companyName: string;
  leadId?: string;
  referenceId?: string;
  type: PortalSubmissionType;
  amount?: number;
  paymentDate?: string;
  paymentMethod?: string;
  receiptRef?: string;
  title: string;
  notes?: string;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  adminNote?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function emailToPortalKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 120);
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

export async function syncCollaboratorPortalAccess(
  collab: CollaboratorRecord,
  active: boolean,
  contractStatus?: string,
): Promise<void> {
  const email = collab.email.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('El colaborador debe tener un correo válido para habilitar el portal.');
  }
  const portalKey = emailToPortalKey(email);
  const compSummary = computeComplianceSummary(collab);
  const payload: Record<string, unknown> = {
    portalKey,
    email,
    collaboratorId: collab.id,
    companyName: collab.companyName.trim().slice(0, 160),
    active,
    complianceSummaryJson: serializeJsonWithLimit(compSummary, 6000, 'Resumen de cumplimiento'),
    updatedAt: serverTimestamp(),
  };
  if (contractStatus) payload.contractStatus = contractStatus.slice(0, 60);
  if (collab.insuranceExpiryDate) payload.insuranceExpiryDate = collab.insuranceExpiryDate;
  if (collab.verificationStatus) payload.verificationStatus = collab.verificationStatus;

  try {
    await setDoc(doc(db, 'collaboratorPortals', portalKey), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `collaboratorPortals/${portalKey}`);
  }
}

export async function syncLeadToPortalProject(
  lead: LeadRecord,
  collab: CollaboratorRecord,
): Promise<void> {
  const email = collab.email.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('El colaborador no tiene un correo electrónico válido.');
  }
  const firstName = (lead.name || '').trim().split(/\s+/)[0]?.slice(0, 60) || '';
  const collabPayments = parseCollabPayments(lead.collabPaymentsJson);
  const paidTotal = sumCollabPayments(collabPayments);
  const addons = parseQuoteAddons(lead.quoteAddonsJson).map((a) => ({
    id: a.id,
    label: a.concept,
    amount: a.amount,
    status: a.status || 'aprobada',
    annexRef: a.annexRef,
  }));

  const payload: Record<string, unknown> = {
    leadId: lead.id,
    referenceId: lead.referenceId,
    collaboratorId: collab.id,
    collaboratorEmail: email,
    serviceType: lead.serviceType.slice(0, 80),
    location: lead.location.slice(0, 120),
    status: lead.status,
    clientFirstName: firstName,
    collabPaidTotal: Math.round(paidTotal * 100) / 100,
    addonsSummaryJson: serializeJsonWithLimit(addons, 8000, 'Resumen de ampliaciones del portal'),
    updatedAt: serverTimestamp(),
  };
  if (typeof lead.surfaceM2 === 'number' && Number.isFinite(lead.surfaceM2)) {
    payload.surfaceM2 = lead.surfaceM2;
  }
  if (typeof lead.quoteAmount === 'number' && Number.isFinite(lead.quoteAmount)) {
    payload.quoteAmount = lead.quoteAmount;
  }
  if (typeof lead.commissionFixedAmount === 'number' && Number.isFinite(lead.commissionFixedAmount)) {
    payload.commissionFixedAmount = lead.commissionFixedAmount;
  }
  if (typeof lead.commissionPercent === 'number' && Number.isFinite(lead.commissionPercent)) {
    payload.commissionPercent = lead.commissionPercent;
  }
  if (lead.commissionStatus) payload.commissionStatus = lead.commissionStatus;
  if (lead.assignedDate) payload.assignedDate = lead.assignedDate;
  if (lead.milestonesJson) payload.milestonesJson = lead.milestonesJson.slice(0, 8000);

  try {
    await setDoc(doc(db, 'portalProjects', lead.id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `portalProjects/${lead.id}`);
  }
}

export async function fetchCollaboratorPortalByEmail(
  email: string,
): Promise<CollaboratorPortalRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;
  try {
    const q = query(
      collection(db, 'collaboratorPortals'),
      where('email', '==', cleanEmail),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const s = snap.docs[0];
    const d = s.data();
    return {
      id: s.id,
      portalKey: String(d.portalKey || s.id),
      email: String(d.email || cleanEmail),
      collaboratorId: String(d.collaboratorId || ''),
      companyName: String(d.companyName || ''),
      active: Boolean(d.active),
      contractStatus: typeof d.contractStatus === 'string' ? d.contractStatus : undefined,
      insuranceExpiryDate:
        typeof d.insuranceExpiryDate === 'string' ? d.insuranceExpiryDate : undefined,
      verificationStatus:
        typeof d.verificationStatus === 'string' ? d.verificationStatus : undefined,
      complianceSummaryJson:
        typeof d.complianceSummaryJson === 'string' ? d.complianceSummaryJson : undefined,
      updatedAt: toDateOrNull(d.updatedAt),
    };
  } catch {
    return null;
  }
}

function mapPortalProject(s: QueryDocumentSnapshot<DocumentData>): PortalProjectRecord {
  const d = s.data();
  return {
    id: s.id,
    leadId: String(d.leadId || s.id),
    referenceId: String(d.referenceId || ''),
    collaboratorId: String(d.collaboratorId || ''),
    collaboratorEmail: String(d.collaboratorEmail || ''),
    serviceType: String(d.serviceType || ''),
    location: String(d.location || ''),
    surfaceM2: typeof d.surfaceM2 === 'number' ? d.surfaceM2 : undefined,
    status: String(d.status || ''),
    clientFirstName: typeof d.clientFirstName === 'string' ? d.clientFirstName : undefined,
    quoteAmount: typeof d.quoteAmount === 'number' ? d.quoteAmount : undefined,
    commissionFixedAmount:
      typeof d.commissionFixedAmount === 'number' ? d.commissionFixedAmount : undefined,
    commissionPercent: typeof d.commissionPercent === 'number' ? d.commissionPercent : undefined,
    commissionStatus: typeof d.commissionStatus === 'string' ? d.commissionStatus : undefined,
    assignedDate: typeof d.assignedDate === 'string' ? d.assignedDate : undefined,
    milestonesJson: typeof d.milestonesJson === 'string' ? d.milestonesJson : undefined,
    addonsSummaryJson: typeof d.addonsSummaryJson === 'string' ? d.addonsSummaryJson : undefined,
    collabPaidTotal: typeof d.collabPaidTotal === 'number' ? d.collabPaidTotal : undefined,
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export async function fetchMyPortalProjects(email: string): Promise<PortalProjectRecord[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, 'portalProjects'),
      where('collaboratorEmail', '==', cleanEmail),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapPortalProject).sort((a, b) => (b.updatedAt?.getTime() || 0) - (a.updatedAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portalProjects');
  }
}

function mapSubmission(s: QueryDocumentSnapshot<DocumentData>): PortalSubmissionRecord {
  const d = s.data();
  const type: PortalSubmissionType =
    d.type === 'aceptacion_obra' ||
    d.type === 'cobro_cliente' ||
    d.type === 'propuesta_ampliacion' ||
    d.type === 'documento_cumplimiento'
      ? d.type
      : 'comentario';
  const status: PortalSubmissionRecord['status'] =
    d.status === 'aprobada' || d.status === 'rechazada' ? d.status : 'pendiente';
  return {
    id: s.id,
    collaboratorId: String(d.collaboratorId || ''),
    collaboratorEmail: String(d.collaboratorEmail || ''),
    companyName: String(d.companyName || ''),
    leadId: typeof d.leadId === 'string' ? d.leadId : undefined,
    referenceId: typeof d.referenceId === 'string' ? d.referenceId : undefined,
    type,
    amount: typeof d.amount === 'number' ? d.amount : undefined,
    paymentDate: typeof d.paymentDate === 'string' ? d.paymentDate : undefined,
    paymentMethod: typeof d.paymentMethod === 'string' ? d.paymentMethod : undefined,
    receiptRef: typeof d.receiptRef === 'string' ? d.receiptRef : undefined,
    title: String(d.title || ''),
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    status,
    adminNote: typeof d.adminNote === 'string' ? d.adminNote : undefined,
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export async function fetchMyPortalSubmissions(email: string): Promise<PortalSubmissionRecord[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, 'portalSubmissions'),
      where('collaboratorEmail', '==', cleanEmail),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapSubmission).sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portalSubmissions');
  }
}

export async function fetchAdminPortalSubmissions(
  maxItems = 200,
): Promise<PortalSubmissionRecord[]> {
  try {
    const q = query(
      collection(db, 'portalSubmissions'),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(maxItems, 1), 300)),
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapSubmission);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'portalSubmissions');
  }
}

export async function createPortalSubmission(input: {
  portalKey?: string;
  collaboratorId: string;
  collaboratorEmail: string;
  companyName: string;
  leadId?: string;
  referenceId?: string;
  type: PortalSubmissionType;
  amount?: number;
  paymentDate?: string;
  paymentMethod?: string;
  receiptRef?: string;
  title: string;
  notes?: string;
}): Promise<string> {
  const cleanEmail = input.collaboratorEmail.trim().toLowerCase();
  const payload: Record<string, unknown> = {
    portalKey: (input.portalKey || emailToPortalKey(cleanEmail)).trim().slice(0, 128),
    collaboratorId: input.collaboratorId.trim(),
    collaboratorEmail: cleanEmail,
    companyName: input.companyName.trim().slice(0, 160),
    type: input.type,
    title: input.title.trim().slice(0, 160),
    status: 'pendiente',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.leadId?.trim()) payload.leadId = input.leadId.trim();
  if (input.referenceId?.trim()) payload.referenceId = input.referenceId.trim().slice(0, 30);
  if (typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount >= 0) {
    payload.amount = Math.round(input.amount * 100) / 100;
  }
  if (input.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)) {
    payload.paymentDate = input.paymentDate;
  }
  if (input.paymentMethod?.trim()) payload.paymentMethod = input.paymentMethod.trim().slice(0, 40);
  if (input.receiptRef?.trim()) payload.receiptRef = input.receiptRef.trim().slice(0, 240);
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 2000);
  try {
    const ref = await addDoc(collection(db, 'portalSubmissions'), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'portalSubmissions');
  }
}

export async function reviewPortalSubmission(
  submissionId: string,
  status: 'aprobada' | 'rechazada',
  adminNote?: string,
): Promise<void> {
  const payload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (adminNote?.trim()) payload.adminNote = adminNote.trim().slice(0, 600);
  try {
    await updateDoc(doc(db, 'portalSubmissions', submissionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `portalSubmissions/${submissionId}`);
  }
}
