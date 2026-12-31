import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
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
import { serializeJsonWithLimit } from '../utils/safeJson';
import {
  addMonthsToIsoDate,
  ALLOWED_STATUS_TRANSITIONS,
  appendContractAudit,
  computeSha256Hex,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_OPTIONS,
  CONTRACT_TYPE_OPTIONS,
  type ContractOptionalClause,
  type ContractRecord,
  type ContractSignatureEntry,
  type ContractStatus,
  type ContractTemplateRecord,
  type ContractType,
  DEFAULT_TEMPLATES_SEED,
  IMMUTABLE_CONTRACT_STATUSES,
  parseContractSignatures,
} from '../utils/contractTemplates';
import { getTodayMadridIso } from './leadsStore';

function toDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as Timestamp).toDate;
    if (typeof fn === 'function') return fn.call(value);
  }
  return null;
}

function parseOptionalClauses(raw: unknown): ContractOptionalClause[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContractOptionalClause[]) : [];
  } catch {
    return [];
  }
}

function parseStringArrayJson(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function generateNextContractNumber(
  existing: ContractRecord[],
  year = new Date().getFullYear(),
): string {
  const prefix = `CT-${year}-`;
  let maxSeq = 0;
  for (const c of existing) {
    if (c.contractNumber.startsWith(prefix)) {
      const n = Number(c.contractNumber.slice(prefix.length));
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function fetchAdminContractTemplates(
  maxItems = 50,
): Promise<ContractTemplateRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 100);
  const path = 'contractTemplates';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawType = String(data.type || 'contrato_marco');
      const type: ContractType = (CONTRACT_TYPE_OPTIONS as readonly string[]).includes(rawType)
        ? (rawType as ContractType)
        : 'contrato_marco';
      return {
        id: d.id,
        code: String(data.code || ''),
        name: String(data.name || ''),
        type,
        version: String(data.version || '1.0'),
        active: Boolean(data.active),
        requiresLegalReview: data.requiresLegalReview !== false,
        legalWarning: typeof data.legalWarning === 'string' ? data.legalWarning : '',
        body: String(data.body || ''),
        optionalClauses: parseOptionalClauses(data.optionalClausesJson),
        changeLog: typeof data.changeLog === 'string' ? data.changeLog : '',
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAdminContractTemplate(
  input: Omit<ContractTemplateRecord, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const path = existingId ? `contractTemplates/${existingId}` : 'contractTemplates';
  const payload: Record<string, unknown> = {
    code: input.code.trim().toUpperCase().slice(0, 40),
    name: input.name.trim().slice(0, 160),
    type: input.type,
    version: input.version.trim().slice(0, 24) || '1.0',
    active: Boolean(input.active),
    requiresLegalReview: Boolean(input.requiresLegalReview),
    legalWarning: (input.legalWarning || '').trim().slice(0, 600),
    body: input.body.trim().slice(0, 45000),
    optionalClausesJson: serializeJsonWithLimit(
      input.optionalClauses || [],
      12000,
      'Cláusulas opcionales',
    ),
    changeLog: (input.changeLog || '').trim().slice(0, 1200),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'contractTemplates', existingId), payload);
      return existingId;
    }
    const ref = await addDoc(collection(db, 'contractTemplates'), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteAdminContractTemplate(templateId: string): Promise<void> {
  const path = `contractTemplates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'contractTemplates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultContractTemplates(): Promise<number> {
  const existing = await fetchAdminContractTemplates(50);
  const existingCodes = new Set(existing.map((t) => t.code.toUpperCase()));
  let created = 0;
  for (const tpl of DEFAULT_TEMPLATES_SEED) {
    if (existingCodes.has(tpl.code.toUpperCase())) continue;
    await saveAdminContractTemplate(tpl);
    created += 1;
  }
  return created;
}

export async function fetchAdminContracts(maxItems = 150): Promise<ContractRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 250);
  const path = 'contracts';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const rawType = String(data.type || 'contrato_marco');
      const type: ContractType = (CONTRACT_TYPE_OPTIONS as readonly string[]).includes(rawType)
        ? (rawType as ContractType)
        : 'contrato_marco';
      const rawStatus = String(data.status || 'borrador');
      const status: ContractStatus = (CONTRACT_STATUS_OPTIONS as readonly string[]).includes(
        rawStatus,
      )
        ? (rawStatus as ContractStatus)
        : 'borrador';
      return {
        id: d.id,
        contractNumber: String(data.contractNumber || ''),
        title: String(data.title || ''),
        type,
        status,
        templateId: typeof data.templateId === 'string' ? data.templateId : undefined,
        templateCode: String(data.templateCode || ''),
        templateVersion: String(data.templateVersion || '1.0'),
        requiresLegalReview: data.requiresLegalReview !== false,
        collaboratorId: typeof data.collaboratorId === 'string' ? data.collaboratorId : undefined,
        collaboratorName:
          typeof data.collaboratorName === 'string' ? data.collaboratorName : undefined,
        leadId: typeof data.leadId === 'string' ? data.leadId : undefined,
        leadReference: typeof data.leadReference === 'string' ? data.leadReference : undefined,
        clientGroupKey: typeof data.clientGroupKey === 'string' ? data.clientGroupKey : undefined,
        clientName: typeof data.clientName === 'string' ? data.clientName : undefined,
        clientEmail: typeof data.clientEmail === 'string' ? data.clientEmail : undefined,
        clientPhone: typeof data.clientPhone === 'string' ? data.clientPhone : undefined,
        issueDate: String(data.issueDate || ''),
        validFrom: typeof data.validFrom === 'string' ? data.validFrom : undefined,
        validUntil: typeof data.validUntil === 'string' ? data.validUntil : undefined,
        autoRenew: Boolean(data.autoRenew),
        sentAt: typeof data.sentAt === 'string' ? data.sentAt : undefined,
        sentChannel:
          data.sentChannel === 'email' ||
          data.sentChannel === 'whatsapp' ||
          data.sentChannel === 'manual'
            ? data.sentChannel
            : undefined,
        renderedContent: String(data.renderedContent || ''),
        particularClauses:
          typeof data.particularClauses === 'string' ? data.particularClauses : undefined,
        selectedOptionalClauseIds: parseStringArrayJson(data.selectedOptionalClauseIdsJson),
        contentHash: String(data.contentHash || ''),
        commercialSnapshotJson:
          typeof data.commercialSnapshotJson === 'string' ? data.commercialSnapshotJson : '',
        signaturesJson: typeof data.signaturesJson === 'string' ? data.signaturesJson : '[]',
        externalSignedDocRef:
          typeof data.externalSignedDocRef === 'string' ? data.externalSignedDocRef : undefined,
        externalSignedDocNote:
          typeof data.externalSignedDocNote === 'string' ? data.externalSignedDocNote : undefined,
        auditLogJson: typeof data.auditLogJson === 'string' ? data.auditLogJson : '[]',
        notes: typeof data.notes === 'string' ? data.notes : undefined,
        renewedFromContractId:
          typeof data.renewedFromContractId === 'string' ? data.renewedFromContractId : undefined,
        createdBy: String(data.createdBy || 'admin'),
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateContractInput {
  contractNumber: string;
  title: string;
  type: ContractType;
  status?: 'borrador' | 'pendiente_revision';
  templateId?: string;
  templateCode: string;
  templateVersion: string;
  requiresLegalReview: boolean;
  collaboratorId?: string;
  collaboratorName?: string;
  leadId?: string;
  leadReference?: string;
  clientGroupKey?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  autoRenew?: boolean;
  renderedContent: string;
  particularClauses?: string;
  selectedOptionalClauseIds?: string[];
  commercialSnapshotJson: string;
  notes?: string;
  renewedFromContractId?: string;
  createdBy: string;
}

export async function createAdminContract(input: CreateContractInput): Promise<{
  id: string;
  contentHash: string;
}> {
  const path = 'contracts';
  const renderedContent = input.renderedContent.trim().slice(0, 60000);
  const contentHash = await computeSha256Hex(renderedContent);
  const initialStatus = input.status === 'pendiente_revision' ? 'pendiente_revision' : 'borrador';
  const auditLogJson = appendContractAudit(
    '[]',
    input.createdBy,
    'Documento creado',
    `${input.contractNumber} (${CONTRACT_STATUS_LABELS[initialStatus]}) · v${input.templateVersion}`,
  );

  const payload: Record<string, unknown> = {
    contractNumber: input.contractNumber.trim(),
    title: input.title.trim().slice(0, 200),
    type: input.type,
    status: initialStatus,
    templateCode: input.templateCode.trim().slice(0, 40) || 'MANUAL',
    templateVersion: input.templateVersion.trim().slice(0, 24) || '1.0',
    requiresLegalReview: Boolean(input.requiresLegalReview),
    issueDate: /^\d{4}-\d{2}-\d{2}$/.test(input.issueDate)
      ? input.issueDate
      : getTodayMadridIso(),
    autoRenew: Boolean(input.autoRenew),
    renderedContent,
    selectedOptionalClauseIdsJson: serializeJsonWithLimit(
      input.selectedOptionalClauseIds || [],
      1000,
      'Cláusulas seleccionadas',
    ),
    contentHash,
    commercialSnapshotJson: input.commercialSnapshotJson.slice(0, 8000),
    signaturesJson: '[]',
    auditLogJson,
    createdBy: input.createdBy.trim().slice(0, 160) || 'admin',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const optStr = (k: string, v: string | undefined, max: number) => {
    const clean = (v || '').trim().slice(0, max);
    if (clean) payload[k] = clean;
  };
  optStr('templateId', input.templateId, 120);
  optStr('collaboratorId', input.collaboratorId, 120);
  optStr('collaboratorName', input.collaboratorName, 160);
  optStr('leadId', input.leadId, 120);
  optStr('leadReference', input.leadReference, 30);
  optStr('clientGroupKey', input.clientGroupKey, 200);
  optStr('clientName', input.clientName, 160);
  if (input.clientEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.clientEmail.trim())) {
    payload.clientEmail = input.clientEmail.trim().slice(0, 160);
  }
  optStr('clientPhone', input.clientPhone, 40);
  if (input.validFrom && /^\d{4}-\d{2}-\d{2}$/.test(input.validFrom)) {
    payload.validFrom = input.validFrom;
  }
  if (input.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(input.validUntil)) {
    payload.validUntil = input.validUntil;
  }
  optStr('particularClauses', input.particularClauses, 6000);
  optStr('notes', input.notes, 4000);
  optStr('renewedFromContractId', input.renewedFromContractId, 120);

  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, contentHash };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminContract(
  contract: ContractRecord,
  patch: {
    title?: string;
    status?: ContractStatus;
    validFrom?: string | null;
    validUntil?: string | null;
    autoRenew?: boolean;
    sentAt?: string;
    sentChannel?: 'email' | 'whatsapp' | 'manual';
    renderedContent?: string;
    particularClauses?: string | null;
    externalSignedDocRef?: string | null;
    externalSignedDocNote?: string | null;
    notes?: string | null;
  },
  actorEmail: string,
  auditAction?: string,
  auditDetail?: string,
): Promise<{ contentHash: string; auditLogJson: string }> {
  const path = `contracts/${contract.id}`;

  // Enforce strict transition rule
  if (patch.status && patch.status !== contract.status) {
    const allowed = ALLOWED_STATUS_TRANSITIONS[contract.status] || [];
    if (!allowed.includes(patch.status)) {
      throw new Error(
        `Transición no permitida: ${CONTRACT_STATUS_LABELS[contract.status]} → ${CONTRACT_STATUS_LABELS[patch.status]}`,
      );
    }
    if (
      (patch.status === 'firmado_parcial' ||
        patch.status === 'firmado_total' ||
        patch.status === 'activo') &&
      parseContractSignatures(contract.signaturesJson).length === 0
    ) {
      throw new Error(
        'No se puede marcar como firmado o activo sin al menos una firma o evidencia documental registrada.',
      );
    }
  }

  let nextHash = contract.contentHash;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) payload.title = patch.title.trim().slice(0, 200);
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.autoRenew !== undefined) payload.autoRenew = Boolean(patch.autoRenew);
  if (patch.sentAt !== undefined) payload.sentAt = patch.sentAt.slice(0, 40);
  if (patch.sentChannel !== undefined) payload.sentChannel = patch.sentChannel;

  if (patch.validFrom !== undefined) {
    const v = (patch.validFrom || '').trim();
    payload.validFrom = v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : deleteField();
  }
  if (patch.validUntil !== undefined) {
    const v = (patch.validUntil || '').trim();
    payload.validUntil = v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : deleteField();
  }
  if (patch.externalSignedDocRef !== undefined) {
    const v = (patch.externalSignedDocRef || '').trim().slice(0, 240);
    payload.externalSignedDocRef = v ? v : deleteField();
  }
  if (patch.externalSignedDocNote !== undefined) {
    const v = (patch.externalSignedDocNote || '').trim().slice(0, 600);
    payload.externalSignedDocNote = v ? v : deleteField();
  }
  if (patch.notes !== undefined) {
    const v = (patch.notes || '').trim().slice(0, 4000);
    payload.notes = v ? v : deleteField();
  }

  // Prevent mutating body of signed/active contracts
  if (patch.renderedContent !== undefined) {
    if (IMMUTABLE_CONTRACT_STATUSES.has(contract.status)) {
      throw new Error('Este documento ya está firmado o activo y su contenido es inalterable.');
    }
    const cleanBody = patch.renderedContent.trim().slice(0, 60000);
    nextHash = await computeSha256Hex(cleanBody);
    payload.renderedContent = cleanBody;
    payload.contentHash = nextHash;
  }
  if (patch.particularClauses !== undefined && !IMMUTABLE_CONTRACT_STATUSES.has(contract.status)) {
    const v = (patch.particularClauses || '').trim().slice(0, 6000);
    payload.particularClauses = v ? v : deleteField();
  }

  const nextAudit = appendContractAudit(
    contract.auditLogJson,
    actorEmail,
    auditAction ||
      (patch.status && patch.status !== contract.status
        ? `Estado: ${CONTRACT_STATUS_LABELS[contract.status]} → ${CONTRACT_STATUS_LABELS[patch.status]}`
        : 'Expediente actualizado'),
    auditDetail,
  );
  payload.auditLogJson = nextAudit;

  try {
    await updateDoc(doc(db, 'contracts', contract.id), payload);
    return { contentHash: nextHash, auditLogJson: nextAudit };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerContractSignature(
  contract: ContractRecord,
  entry: Omit<ContractSignatureEntry, 'id' | 'documentVersion' | 'contentHash' | 'recordedBy'>,
  options: {
    targetStatus?: 'firmado_parcial' | 'firmado_total' | 'activo';
    externalSignedDocRef?: string;
    externalSignedDocNote?: string;
  },
  actorEmail: string,
): Promise<{
  signaturesJson: string;
  status: ContractStatus;
  auditLogJson: string;
}> {
  const path = `contracts/${contract.id}`;
  const current = parseContractSignatures(contract.signaturesJson);
  const newSig: ContractSignatureEntry = {
    id: `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    signerRole: entry.signerRole,
    signerName: entry.signerName.trim().slice(0, 140),
    ...(entry.declaredId?.trim() ? { declaredId: entry.declaredId.trim().slice(0, 60) } : {}),
    signedAt: entry.signedAt || new Date().toISOString(),
    method: entry.method,
    documentVersion: contract.templateVersion,
    contentHash: contract.contentHash,
    ...(entry.consentNote?.trim() ? { consentNote: entry.consentNote.trim().slice(0, 400) } : {}),
    validationStatus: entry.validationStatus,
    ...(entry.externalReference?.trim()
      ? { externalReference: entry.externalReference.trim().slice(0, 240) }
      : {}),
    ...(entry.signedPdfSha256?.trim()
      ? { signedPdfSha256: entry.signedPdfSha256.trim().slice(0, 80) }
      : {}),
    ...(entry.confirmationChannel ? { confirmationChannel: entry.confirmationChannel } : {}),
    ...(entry.confirmationRef?.trim()
      ? { confirmationRef: entry.confirmationRef.trim().slice(0, 240) }
      : {}),
    recordedBy: actorEmail.slice(0, 120),
  };

  const nextSigs = [...current, newSig];
  const signaturesJson = serializeJsonWithLimit(nextSigs, 16000, 'Firmas del contrato');

  let nextStatus: ContractStatus = contract.status;
  if (options.targetStatus) {
    nextStatus = options.targetStatus;
  } else if (
    contract.status === 'enviado' ||
    contract.status === 'pendiente_firma' ||
    contract.status === 'aprobado_internamente'
  ) {
    nextStatus = nextSigs.length >= 2 ? 'firmado_total' : 'firmado_parcial';
  } else if (contract.status === 'firmado_parcial' && nextSigs.length >= 2) {
    nextStatus = 'firmado_total';
  }

  const auditLogJson = appendContractAudit(
    contract.auditLogJson,
    actorEmail,
    `Firma / evidencia registrada (${entry.signerRole})`,
    `${entry.signerName} · ${entry.method} · ${CONTRACT_STATUS_LABELS[nextStatus]}`,
  );

  const payload: Record<string, unknown> = {
    signaturesJson,
    status: nextStatus,
    auditLogJson,
    updatedAt: serverTimestamp(),
  };
  if (options.externalSignedDocRef?.trim()) {
    payload.externalSignedDocRef = options.externalSignedDocRef.trim().slice(0, 240);
  }
  if (options.externalSignedDocNote?.trim()) {
    payload.externalSignedDocNote = options.externalSignedDocNote.trim().slice(0, 600);
  }

  try {
    await updateDoc(doc(db, 'contracts', contract.id), payload);
    return { signaturesJson, status: nextStatus, auditLogJson };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renewAdminContract(
  previous: ContractRecord,
  allContracts: ContractRecord[],
  actorEmail: string,
  months = 12,
): Promise<{ newId: string; newNumber: string }> {
  const newStart = previous.validUntil && /^\d{4}-\d{2}-\d{2}$/.test(previous.validUntil)
    ? previous.validUntil
    : getTodayMadridIso();
  const newEnd = addMonthsToIsoDate(newStart, months);
  const newNumber = generateNextContractNumber(allContracts);

  const created = await createAdminContract({
    contractNumber: newNumber,
    title: `${previous.title} (Renovación)`,
    type: previous.type,
    status: 'pendiente_revision',
    templateId: previous.templateId,
    templateCode: previous.templateCode,
    templateVersion: previous.templateVersion,
    requiresLegalReview: previous.requiresLegalReview,
    collaboratorId: previous.collaboratorId,
    collaboratorName: previous.collaboratorName,
    leadId: previous.leadId,
    leadReference: previous.leadReference,
    clientGroupKey: previous.clientGroupKey,
    clientName: previous.clientName,
    clientEmail: previous.clientEmail,
    clientPhone: previous.clientPhone,
    issueDate: getTodayMadridIso(),
    validFrom: newStart,
    validUntil: newEnd,
    autoRenew: previous.autoRenew,
    renderedContent: `${previous.renderedContent}\n\nNOTA DE RENOVACIÓN: Documento generado como renovación de ${previous.contractNumber} para el periodo ${newStart} a ${newEnd}.`,
    particularClauses: previous.particularClauses,
    selectedOptionalClauseIds: previous.selectedOptionalClauseIds,
    commercialSnapshotJson: previous.commercialSnapshotJson,
    notes: `Renovado desde ${previous.contractNumber}`,
    renewedFromContractId: previous.id,
    createdBy: actorEmail,
  });

  // Mark previous contract as renovado if allowed
  const allowed = ALLOWED_STATUS_TRANSITIONS[previous.status] || [];
  if (allowed.includes('renovado')) {
    await updateAdminContract(
      previous,
      { status: 'renovado' },
      actorEmail,
      'Contrato renovado',
      `Generado nuevo expediente ${newNumber}`,
    );
  }

  return { newId: created.id, newNumber };
}

export async function deleteAdminContract(contractId: string): Promise<void> {
  const path = `contracts/${contractId}`;
  try {
    await deleteDoc(doc(db, 'contracts', contractId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
