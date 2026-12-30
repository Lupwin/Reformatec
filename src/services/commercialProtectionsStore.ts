import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addMonthsToIsoDate,
  type CommercialProtectionRecord,
  type CommercialProtectionStatus,
  type LinkedSubsequentProject,
  parseLinkedSubsequentProjects,
  PROTECTION_STATUS_OPTIONS,
} from '../utils/contractTemplates';
import { getTodayMadridIso } from './leadsStore';
import { serializeJsonWithLimit } from '../utils/safeJson';

function toDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as Timestamp).toDate;
    if (typeof fn === 'function') return fn.call(value);
  }
  return null;
}

export function generateNextProtectionNumber(
  existing: CommercialProtectionRecord[],
  year = new Date().getFullYear(),
): string {
  const prefix = `PR-${year}-`;
  let maxSeq = 0;
  for (const r of existing) {
    if (r.protectionNumber.startsWith(prefix)) {
      const n = Number(r.protectionNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function fetchAdminCommercialProtections(
  maxItems = 200,
): Promise<CommercialProtectionRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 250);
  const path = 'commercialProtections';
  try {
    const q = query(collection(db, path), orderBy('presentationDate', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawStatus = String(data.status || 'activa');
      const status: CommercialProtectionStatus = (
        PROTECTION_STATUS_OPTIONS as readonly string[]
      ).includes(rawStatus)
        ? (rawStatus as CommercialProtectionStatus)
        : 'activa';
      return {
        id: d.id,
        protectionNumber: String(data.protectionNumber || ''),
        status,
        scopeType: data.scopeType === 'b2b_cuenta' ? 'b2b_cuenta' : 'particular',
        b2bScopeDetail: typeof data.b2bScopeDetail === 'string' ? data.b2bScopeDetail : undefined,
        clientGroupKey: typeof data.clientGroupKey === 'string' ? data.clientGroupKey : undefined,
        clientName: String(data.clientName || ''),
        clientContact: typeof data.clientContact === 'string' ? data.clientContact : undefined,
        collaboratorId: typeof data.collaboratorId === 'string' ? data.collaboratorId : undefined,
        collaboratorName: String(data.collaboratorName || ''),
        leadId: typeof data.leadId === 'string' ? data.leadId : undefined,
        leadReference: typeof data.leadReference === 'string' ? data.leadReference : undefined,
        contractId: typeof data.contractId === 'string' ? data.contractId : undefined,
        contractNumber: typeof data.contractNumber === 'string' ? data.contractNumber : undefined,
        presentationDate: String(data.presentationDate || ''),
        endDate: String(data.endDate || ''),
        durationMonths: typeof data.durationMonths === 'number' ? data.durationMonths : 12,
        zoneOrProperty: String(data.zoneOrProperty || ''),
        serviceSpecialty: String(data.serviceSpecialty || ''),
        presentationEvidence: String(data.presentationEvidence || ''),
        preexistingDeclared: Boolean(data.preexistingDeclared),
        preexistingNote:
          typeof data.preexistingNote === 'string' ? data.preexistingNote : undefined,
        commissionSnapshotText: String(data.commissionSnapshotText || ''),
        linkedProjectsJson:
          typeof data.linkedProjectsJson === 'string' ? data.linkedProjectsJson : '[]',
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        createdBy: String(data.createdBy || 'admin'),
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateCommercialProtectionInput {
  protectionNumber: string;
  scopeType: 'particular' | 'b2b_cuenta';
  b2bScopeDetail?: string;
  clientGroupKey?: string;
  clientName: string;
  clientContact?: string;
  collaboratorId?: string;
  collaboratorName: string;
  leadId?: string;
  leadReference?: string;
  contractId?: string;
  contractNumber?: string;
  presentationDate: string;
  durationMonths?: number;
  zoneOrProperty: string;
  serviceSpecialty: string;
  presentationEvidence: string;
  preexistingDeclared: boolean;
  preexistingNote?: string;
  commissionSnapshotText: string;
  notes?: string;
  createdBy: string;
}

export async function createAdminCommercialProtection(
  input: CreateCommercialProtectionInput,
): Promise<string> {
  const path = 'commercialProtections';
  const durationMonths = Math.min(Math.max(Math.round(input.durationMonths || 12), 1), 60);
  const presentationDate = /^\d{4}-\d{2}-\d{2}$/.test(input.presentationDate)
    ? input.presentationDate
    : getTodayMadridIso();
  const endDate = addMonthsToIsoDate(presentationDate, durationMonths);
  const status: CommercialProtectionStatus = input.preexistingDeclared
    ? 'excluida_preexistente'
    : 'activa';

  const payload: Record<string, unknown> = {
    protectionNumber: input.protectionNumber.trim(),
    status,
    scopeType: input.scopeType,
    clientName: input.clientName.trim().slice(0, 160),
    collaboratorName: input.collaboratorName.trim().slice(0, 160),
    presentationDate,
    endDate,
    durationMonths,
    zoneOrProperty: input.zoneOrProperty.trim().slice(0, 240),
    serviceSpecialty: input.serviceSpecialty.trim().slice(0, 240),
    presentationEvidence: input.presentationEvidence.trim().slice(0, 1000),
    preexistingDeclared: Boolean(input.preexistingDeclared),
    commissionSnapshotText: input.commissionSnapshotText.trim().slice(0, 600),
    linkedProjectsJson: '[]',
    createdBy: input.createdBy.trim().slice(0, 160) || 'admin',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const opt = (k: string, v: string | undefined, max: number) => {
    const clean = (v || '').trim().slice(0, max);
    if (clean) payload[k] = clean;
  };
  opt('b2bScopeDetail', input.b2bScopeDetail, 600);
  opt('clientGroupKey', input.clientGroupKey, 200);
  opt('clientContact', input.clientContact, 200);
  opt('collaboratorId', input.collaboratorId, 120);
  opt('leadId', input.leadId, 120);
  opt('leadReference', input.leadReference, 30);
  opt('contractId', input.contractId, 120);
  opt('contractNumber', input.contractNumber, 30);
  opt('preexistingNote', input.preexistingNote, 800);
  opt('notes', input.notes, 3000);

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminCommercialProtection(
  protectionId: string,
  patch: {
    status?: CommercialProtectionStatus;
    presentationEvidence?: string;
    preexistingDeclared?: boolean;
    preexistingNote?: string;
    b2bScopeDetail?: string;
    linkedProjectsJson?: string;
    notes?: string;
  },
): Promise<void> {
  const path = `commercialProtections/${protectionId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.presentationEvidence !== undefined) {
    payload.presentationEvidence = patch.presentationEvidence.trim().slice(0, 1000);
  }
  if (patch.preexistingDeclared !== undefined) {
    payload.preexistingDeclared = Boolean(patch.preexistingDeclared);
  }
  if (patch.preexistingNote !== undefined) {
    payload.preexistingNote = patch.preexistingNote.trim().slice(0, 800);
  }
  if (patch.b2bScopeDetail !== undefined) {
    payload.b2bScopeDetail = patch.b2bScopeDetail.trim().slice(0, 600);
  }
  if (patch.linkedProjectsJson !== undefined) {
    payload.linkedProjectsJson = patch.linkedProjectsJson.slice(0, 12000);
  }
  if (patch.notes !== undefined) {
    payload.notes = patch.notes.trim().slice(0, 3000);
  }

  try {
    await updateDoc(doc(db, 'commercialProtections', protectionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addLinkedProjectToProtection(
  record: CommercialProtectionRecord,
  item: LinkedSubsequentProject,
): Promise<string> {
  const current = parseLinkedSubsequentProjects(record.linkedProjectsJson);
  const next = [...current, item];
  const json = serializeJsonWithLimit(next, 12000, 'Proyectos posteriores vinculados');
  await updateAdminCommercialProtection(record.id, { linkedProjectsJson: json });
  return json;
}

export async function deleteAdminCommercialProtection(protectionId: string): Promise<void> {
  const path = `commercialProtections/${protectionId}`;
  try {
    await deleteDoc(doc(db, 'commercialProtections', protectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
