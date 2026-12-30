import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { serializeAuditDetailsSafe } from '../utils/safeJson';

export type AuditEntityType =
  | 'lead'
  | 'invoice'
  | 'contract'
  | 'collaborator'
  | 'client_account'
  | 'property'
  | 'approval'
  | 'team'
  | 'config'
  | 'portal'
  | 'rgpd'
  | 'backup';

export const AUDIT_ENTITY_LABELS: Record<AuditEntityType, string> = {
  lead: 'Solicitud / Proyecto',
  invoice: 'Factura',
  contract: 'Contrato',
  collaborator: 'Colaborador',
  client_account: 'Cuenta / Cliente',
  property: 'Inmueble',
  approval: 'Aprobación online',
  team: 'Equipo / RBAC',
  config: 'Configuración',
  portal: 'Portal colaborador',
  rgpd: 'RGPD / Privacidad',
  backup: 'Copia de seguridad',
};

export interface AuditLogRecord {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  entityRef?: string;
  summary: string;
  reason?: string;
  detailsJson?: string;
  createdAt: Date | null;
}

export async function recordAuditLog(input: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  entityRef?: string;
  summary: string;
  reason?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      actorEmail: (input.actorEmail || 'admin').slice(0, 160),
      actorRole: (input.actorRole || 'admin').slice(0, 40),
      action: input.action.slice(0, 80),
      entityType: input.entityType,
      summary: input.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    };
    if (input.entityId) payload.entityId = input.entityId.slice(0, 128);
    if (input.entityRef) payload.entityRef = input.entityRef.slice(0, 80);
    if (input.reason?.trim()) payload.reason = input.reason.trim().slice(0, 400);
    if (input.details) payload.detailsJson = serializeAuditDetailsSafe(input.details, 4000);
    await addDoc(collection(db, 'auditLogs'), payload);
  } catch {
    // Non-blocking: never interrupt the primary business mutation if audit logging fails
    console.warn('No se pudo registrar evento de auditoría:', input.action);
  }
}

export async function fetchAuditLogs(maxItems = 250): Promise<AuditLogRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 400);
  try {
    const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const rawType = typeof d.entityType === 'string' ? d.entityType : 'lead';
      const entityType: AuditEntityType =
        rawType in AUDIT_ENTITY_LABELS ? (rawType as AuditEntityType) : 'lead';
      return {
        id: docSnap.id,
        actorEmail: String(d.actorEmail || ''),
        actorRole: String(d.actorRole || ''),
        action: String(d.action || ''),
        entityType,
        entityId: typeof d.entityId === 'string' ? d.entityId : undefined,
        entityRef: typeof d.entityRef === 'string' ? d.entityRef : undefined,
        summary: String(d.summary || ''),
        reason: typeof d.reason === 'string' ? d.reason : undefined,
        detailsJson: typeof d.detailsJson === 'string' ? d.detailsJson : undefined,
        createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}
