import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  type Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { truncateUtf8 } from '../utils/commissions';

export const COLLABORATOR_STATUS_OPTIONS = [
  'nuevo',
  'en_contacto',
  'activo',
  'descartado',
] as const;

export type CollaboratorStatus = (typeof COLLABORATOR_STATUS_OPTIONS)[number];

export const COLLABORATOR_STATUS_LABELS: Record<CollaboratorStatus, string> = {
  nuevo: 'Nuevo',
  en_contacto: 'En contacto',
  activo: 'Activo',
  descartado: 'Descartado',
};

export const ENTITY_TYPE_OPTIONS = ['autonomo', 'empresa'] as const;

export type CollaboratorEntityType = (typeof ENTITY_TYPE_OPTIONS)[number];

export const ENTITY_TYPE_LABELS: Record<CollaboratorEntityType, string> = {
  autonomo: 'Autónomo',
  empresa: 'Empresa / SL',
};

export interface CollaboratorRecord {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  provinces: string;
  specialties: string;
  message: string;
  website?: string;
  entityType?: CollaboratorEntityType;
  monthlyCapacity?: string;
  hasInsurance?: boolean;
  insuranceExpiryDate?: string;
  insuranceInsurer?: string;
  insurancePolicyNumber?: string;
  taxId?: string;
  fiscalAddress?: string;
  legalRepName?: string;
  legalRepRole?: string;
  legalRepId?: string;
  verificationStatus?: 'pendiente' | 'verificado' | 'incompleto' | 'suspendido';
  complianceJson?: string;
  portalEnabled?: boolean;
  avgRating?: number;
  reviewsCount?: number;
  source?: string;
  internalNotes: string;
  defaultCommissionPercent?: number;
  defaultFixedFee?: number;
  customCommissionTiersJson?: string;
  commissionEffectiveDate?: string;
  commissionSpecialties?: string;
  contractAccepted?: boolean;
  contractAcceptedDate?: string;
  nextFollowUpDate?: string;
  privacyAccepted: boolean;
  status: CollaboratorStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CreateCollaboratorInput {
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  provinces: string;
  specialties: string;
  message?: string;
  website?: string;
  entityType?: CollaboratorEntityType;
  monthlyCapacity?: string;
  hasInsurance?: boolean;
  insuranceExpiryDate?: string;
  insuranceInsurer?: string;
  insurancePolicyNumber?: string;
  taxId?: string;
  fiscalAddress?: string;
  legalRepName?: string;
  legalRepRole?: string;
  legalRepId?: string;
  verificationStatus?: 'pendiente' | 'verificado' | 'incompleto' | 'suspendido';
  complianceJson?: string;
  portalEnabled?: boolean;
  source?: string;
  privacyAccepted: true;
  status?: CollaboratorStatus;
  internalNotes?: string;
  defaultCommissionPercent?: number;
  defaultFixedFee?: number;
  customCommissionTiersJson?: string;
  commissionEffectiveDate?: string;
  commissionSpecialties?: string;
  contractAccepted?: boolean;
  contractAcceptedDate?: string;
  nextFollowUpDate?: string;
}

function toDateOrNull(value: unknown): Date | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const fn = (value as Timestamp).toDate;
    if (typeof fn === 'function') return fn.call(value);
  }
  return null;
}

export async function createPublicCollaborator(
  input: Omit<CreateCollaboratorInput, 'status' | 'internalNotes'>,
): Promise<string> {
  const path = 'collaborators';
  const payload: Record<string, unknown> = {
    companyName: truncateUtf8(input.companyName.trim(), 160),
    contactName: truncateUtf8(input.contactName.trim(), 120),
    phone: truncateUtf8(input.phone.trim().replace(/[^0-9+() .-]/g, ''), 30),
    email: truncateUtf8(input.email.trim(), 160),
    provinces: truncateUtf8(input.provinces.trim(), 200),
    specialties: truncateUtf8(input.specialties.trim(), 300),
    privacyAccepted: true,
    status: 'nuevo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedMessage = truncateUtf8((input.message || '').trim(), 2000);
  if (trimmedMessage) payload.message = trimmedMessage;
  const trimmedWebsite = truncateUtf8((input.website || '').trim(), 200);
  if (trimmedWebsite) payload.website = trimmedWebsite;
  if (input.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(input.entityType)) {
    payload.entityType = input.entityType;
  }
  const trimmedCapacity = truncateUtf8((input.monthlyCapacity || '').trim(), 60);
  if (trimmedCapacity) payload.monthlyCapacity = trimmedCapacity;
  if (typeof input.hasInsurance === 'boolean') {
    payload.hasInsurance = input.hasInsurance;
  }
  const trimmedSource = truncateUtf8((input.source || '').replace(/\s+/g, ' ').trim(), 160);
  if (trimmedSource) payload.source = trimmedSource;

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createAdminCollaborator(input: CreateCollaboratorInput): Promise<string> {
  const path = 'collaborators';
  const payload: Record<string, unknown> = {
    companyName: truncateUtf8(input.companyName.trim(), 160),
    contactName: truncateUtf8(input.contactName.trim(), 120),
    phone: truncateUtf8(input.phone.trim().replace(/[^0-9+() .-]/g, ''), 30),
    email: truncateUtf8(input.email.trim(), 160),
    provinces: truncateUtf8(input.provinces.trim(), 200),
    specialties: truncateUtf8(input.specialties.trim(), 300),
    privacyAccepted: true,
    status: input.status || 'activo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedMessage = truncateUtf8((input.message || '').trim(), 2000);
  if (trimmedMessage) payload.message = trimmedMessage;
  const trimmedWebsite = truncateUtf8((input.website || '').trim(), 200);
  if (trimmedWebsite) payload.website = trimmedWebsite;
  if (input.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(input.entityType)) {
    payload.entityType = input.entityType;
  }
  const trimmedCapacity = truncateUtf8((input.monthlyCapacity || '').trim(), 60);
  if (trimmedCapacity) payload.monthlyCapacity = trimmedCapacity;
  if (typeof input.hasInsurance === 'boolean') {
    payload.hasInsurance = input.hasInsurance;
  }
  const cleanInsuranceDate = (input.insuranceExpiryDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanInsuranceDate)) {
    payload.insuranceExpiryDate = cleanInsuranceDate;
  }
  const trimmedSource = (input.source || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (trimmedSource) payload.source = trimmedSource;
  const trimmedNotes = (input.internalNotes || '').trim().slice(0, 4000);
  if (trimmedNotes) payload.internalNotes = trimmedNotes;
  if (
    typeof input.defaultCommissionPercent === 'number' &&
    Number.isFinite(input.defaultCommissionPercent) &&
    input.defaultCommissionPercent >= 0 &&
    input.defaultCommissionPercent <= 100
  ) {
    payload.defaultCommissionPercent = Math.round(input.defaultCommissionPercent * 100) / 100;
  }
  if (
    typeof input.defaultFixedFee === 'number' &&
    Number.isFinite(input.defaultFixedFee) &&
    input.defaultFixedFee >= 0 &&
    input.defaultFixedFee <= 1000000
  ) {
    payload.defaultFixedFee = Math.round(input.defaultFixedFee * 100) / 100;
  }
  const cleanCustomTiers = (input.customCommissionTiersJson || '').trim().slice(0, 6000);
  if (cleanCustomTiers) payload.customCommissionTiersJson = cleanCustomTiers;
  const cleanEffective = (input.commissionEffectiveDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanEffective)) {
    payload.commissionEffectiveDate = cleanEffective;
  }
  const cleanCommSpec = (input.commissionSpecialties || '').trim().slice(0, 300);
  if (cleanCommSpec) payload.commissionSpecialties = cleanCommSpec;
  if (typeof input.contractAccepted === 'boolean') {
    payload.contractAccepted = input.contractAccepted;
  }
  const cleanContractDate = (input.contractAcceptedDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanContractDate)) {
    payload.contractAcceptedDate = cleanContractDate;
  }
  const cleanDate = (input.nextFollowUpDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    payload.nextFollowUpDate = cleanDate;
  }

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminCollaborators(maxItems = 150): Promise<CollaboratorRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 200);
  const path = 'collaborators';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(safeLimit));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const rawStatus = String(data.status || 'nuevo');
      const status: CollaboratorStatus = (
        COLLABORATOR_STATUS_OPTIONS as readonly string[]
      ).includes(rawStatus)
        ? (rawStatus as CollaboratorStatus)
        : 'nuevo';
      const rawEntity = typeof data.entityType === 'string' ? data.entityType : '';
      const entityType: CollaboratorEntityType | undefined = (
        ENTITY_TYPE_OPTIONS as readonly string[]
      ).includes(rawEntity)
        ? (rawEntity as CollaboratorEntityType)
        : undefined;
      return {
        id: docSnap.id,
        companyName: String(data.companyName || ''),
        contactName: String(data.contactName || ''),
        phone: String(data.phone || ''),
        email: String(data.email || ''),
        provinces: String(data.provinces || ''),
        specialties: String(data.specialties || ''),
        message: typeof data.message === 'string' ? data.message : '',
        website: typeof data.website === 'string' ? data.website : undefined,
        entityType,
        monthlyCapacity: typeof data.monthlyCapacity === 'string' ? data.monthlyCapacity : undefined,
        hasInsurance: typeof data.hasInsurance === 'boolean' ? data.hasInsurance : undefined,
        insuranceExpiryDate:
          typeof data.insuranceExpiryDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(data.insuranceExpiryDate)
            ? data.insuranceExpiryDate
            : undefined,
        insuranceInsurer:
          typeof data.insuranceInsurer === 'string' ? data.insuranceInsurer : undefined,
        insurancePolicyNumber:
          typeof data.insurancePolicyNumber === 'string' ? data.insurancePolicyNumber : undefined,
        taxId: typeof data.taxId === 'string' ? data.taxId : undefined,
        fiscalAddress: typeof data.fiscalAddress === 'string' ? data.fiscalAddress : undefined,
        legalRepName: typeof data.legalRepName === 'string' ? data.legalRepName : undefined,
        legalRepRole: typeof data.legalRepRole === 'string' ? data.legalRepRole : undefined,
        legalRepId: typeof data.legalRepId === 'string' ? data.legalRepId : undefined,
        verificationStatus:
          data.verificationStatus === 'pendiente' ||
          data.verificationStatus === 'verificado' ||
          data.verificationStatus === 'incompleto' ||
          data.verificationStatus === 'suspendido'
            ? data.verificationStatus
            : undefined,
        complianceJson:
          typeof data.complianceJson === 'string' ? data.complianceJson : undefined,
        portalEnabled: typeof data.portalEnabled === 'boolean' ? data.portalEnabled : undefined,
        avgRating:
          typeof data.avgRating === 'number' && Number.isFinite(data.avgRating)
            ? data.avgRating
            : undefined,
        reviewsCount:
          typeof data.reviewsCount === 'number' && Number.isInteger(data.reviewsCount)
            ? data.reviewsCount
            : undefined,
        source: typeof data.source === 'string' ? data.source : undefined,
        internalNotes: typeof data.internalNotes === 'string' ? data.internalNotes : '',
        defaultCommissionPercent:
          typeof data.defaultCommissionPercent === 'number' &&
          Number.isFinite(data.defaultCommissionPercent)
            ? data.defaultCommissionPercent
            : undefined,
        defaultFixedFee:
          typeof data.defaultFixedFee === 'number' && Number.isFinite(data.defaultFixedFee)
            ? data.defaultFixedFee
            : undefined,
        customCommissionTiersJson:
          typeof data.customCommissionTiersJson === 'string'
            ? data.customCommissionTiersJson
            : undefined,
        commissionEffectiveDate:
          typeof data.commissionEffectiveDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(data.commissionEffectiveDate)
            ? data.commissionEffectiveDate
            : undefined,
        commissionSpecialties:
          typeof data.commissionSpecialties === 'string' ? data.commissionSpecialties : undefined,
        contractAccepted:
          typeof data.contractAccepted === 'boolean' ? data.contractAccepted : undefined,
        contractAcceptedDate:
          typeof data.contractAcceptedDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(data.contractAcceptedDate)
            ? data.contractAcceptedDate
            : undefined,
        nextFollowUpDate:
          typeof data.nextFollowUpDate === 'string' &&
          /^\d{4}-\d{2}-\d{2}$/.test(data.nextFollowUpDate)
            ? data.nextFollowUpDate
            : undefined,
        privacyAccepted: Boolean(data.privacyAccepted),
        status,
        createdAt: toDateOrNull(data.createdAt),
        updatedAt: toDateOrNull(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateAdminCollaborator(
  collabId: string,
  patch: {
    status?: CollaboratorStatus;
    internalNotes?: string;
    provinces?: string;
    specialties?: string;
    website?: string | null;
    entityType?: CollaboratorEntityType | null;
    monthlyCapacity?: string | null;
    hasInsurance?: boolean | null;
    insuranceExpiryDate?: string | null;
    insuranceInsurer?: string | null;
    insurancePolicyNumber?: string | null;
    taxId?: string | null;
    fiscalAddress?: string | null;
    legalRepName?: string | null;
    legalRepRole?: string | null;
    legalRepId?: string | null;
    verificationStatus?: 'pendiente' | 'verificado' | 'incompleto' | 'suspendido' | null;
    complianceJson?: string | null;
    portalEnabled?: boolean | null;
    avgRating?: number | null;
    reviewsCount?: number | null;
    defaultCommissionPercent?: number | null;
    defaultFixedFee?: number | null;
    customCommissionTiersJson?: string | null;
    commissionEffectiveDate?: string | null;
    commissionSpecialties?: string | null;
    contractAccepted?: boolean | null;
    contractAcceptedDate?: string | null;
    nextFollowUpDate?: string | null;
  },
): Promise<void> {
  const path = `collaborators/${collabId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.internalNotes !== undefined) {
    payload.internalNotes = truncateUtf8(patch.internalNotes, 4000);
  }
  if (patch.provinces !== undefined) payload.provinces = truncateUtf8(patch.provinces.trim(), 200);
  if (patch.specialties !== undefined) payload.specialties = truncateUtf8(patch.specialties.trim(), 300);
  if (patch.website !== undefined) {
    const clean = truncateUtf8((patch.website || '').trim(), 200);
    payload.website = clean ? clean : deleteField();
  }
  if (patch.entityType !== undefined) {
    payload.entityType =
      patch.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(patch.entityType)
        ? patch.entityType
        : deleteField();
  }
  if (patch.monthlyCapacity !== undefined) {
    const clean = truncateUtf8((patch.monthlyCapacity || '').trim(), 60);
    payload.monthlyCapacity = clean ? clean : deleteField();
  }
  if (patch.hasInsurance !== undefined) {
    payload.hasInsurance = typeof patch.hasInsurance === 'boolean' ? patch.hasInsurance : deleteField();
  }
  if (patch.insuranceExpiryDate !== undefined) {
    const cleanExp = (patch.insuranceExpiryDate || '').trim();
    if (!cleanExp || !/^\d{4}-\d{2}-\d{2}$/.test(cleanExp)) {
      payload.insuranceExpiryDate = deleteField();
    } else {
      payload.insuranceExpiryDate = cleanExp;
    }
  }
  const strFieldPatch = (key: string, val: string | null | undefined, max: number) => {
    if (val === undefined) return;
    const clean = truncateUtf8((val || '').trim(), max);
    payload[key] = clean ? clean : deleteField();
  };
  strFieldPatch('insuranceInsurer', patch.insuranceInsurer, 120);
  strFieldPatch('insurancePolicyNumber', patch.insurancePolicyNumber, 80);
  strFieldPatch('taxId', patch.taxId, 40);
  strFieldPatch('fiscalAddress', patch.fiscalAddress, 240);
  strFieldPatch('legalRepName', patch.legalRepName, 120);
  strFieldPatch('legalRepRole', patch.legalRepRole, 80);
  strFieldPatch('legalRepId', patch.legalRepId, 40);
  if (patch.verificationStatus !== undefined) {
    if (
      patch.verificationStatus === 'pendiente' ||
      patch.verificationStatus === 'verificado' ||
      patch.verificationStatus === 'incompleto' ||
      patch.verificationStatus === 'suspendido'
    ) {
      payload.verificationStatus = patch.verificationStatus;
    } else {
      payload.verificationStatus = deleteField();
    }
  }
  strFieldPatch('complianceJson', patch.complianceJson, 6000);
  if (patch.portalEnabled !== undefined) {
    payload.portalEnabled =
      typeof patch.portalEnabled === 'boolean' ? patch.portalEnabled : deleteField();
  }
  if (patch.avgRating !== undefined) {
    if (
      patch.avgRating === null ||
      !Number.isFinite(patch.avgRating) ||
      patch.avgRating < 0 ||
      patch.avgRating > 5
    ) {
      payload.avgRating = deleteField();
    } else {
      payload.avgRating = Math.round(patch.avgRating * 100) / 100;
    }
  }
  if (patch.reviewsCount !== undefined) {
    if (
      patch.reviewsCount === null ||
      !Number.isInteger(patch.reviewsCount) ||
      patch.reviewsCount < 0
    ) {
      payload.reviewsCount = deleteField();
    } else {
      payload.reviewsCount = Math.min(patch.reviewsCount, 10000);
    }
  }
  if (patch.defaultCommissionPercent !== undefined) {
    if (
      patch.defaultCommissionPercent === null ||
      !Number.isFinite(patch.defaultCommissionPercent) ||
      patch.defaultCommissionPercent < 0 ||
      patch.defaultCommissionPercent > 100
    ) {
      payload.defaultCommissionPercent = deleteField();
    } else {
      payload.defaultCommissionPercent = Math.round(patch.defaultCommissionPercent * 100) / 100;
    }
  }
  if (patch.defaultFixedFee !== undefined) {
    if (
      patch.defaultFixedFee === null ||
      !Number.isFinite(patch.defaultFixedFee) ||
      patch.defaultFixedFee < 0 ||
      patch.defaultFixedFee > 1000000
    ) {
      payload.defaultFixedFee = deleteField();
    } else {
      payload.defaultFixedFee = Math.round(patch.defaultFixedFee * 100) / 100;
    }
  }
  if (patch.customCommissionTiersJson !== undefined) {
    const clean = truncateUtf8((patch.customCommissionTiersJson || '').trim(), 6000);
    payload.customCommissionTiersJson = clean ? clean : deleteField();
  }
  if (patch.commissionEffectiveDate !== undefined) {
    const cleanEff = (patch.commissionEffectiveDate || '').trim();
    payload.commissionEffectiveDate =
      cleanEff && /^\d{4}-\d{2}-\d{2}$/.test(cleanEff) ? cleanEff : deleteField();
  }
  if (patch.commissionSpecialties !== undefined) {
    const cleanSpec = truncateUtf8((patch.commissionSpecialties || '').trim(), 300);
    payload.commissionSpecialties = cleanSpec ? cleanSpec : deleteField();
  }
  if (patch.contractAccepted !== undefined) {
    payload.contractAccepted =
      typeof patch.contractAccepted === 'boolean' ? patch.contractAccepted : deleteField();
  }
  if (patch.contractAcceptedDate !== undefined) {
    const cleanCd = (patch.contractAcceptedDate || '').trim();
    payload.contractAcceptedDate =
      cleanCd && /^\d{4}-\d{2}-\d{2}$/.test(cleanCd) ? cleanCd : deleteField();
  }
  if (patch.nextFollowUpDate !== undefined) {
    const cleanDate = (patch.nextFollowUpDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.nextFollowUpDate = deleteField();
    } else {
      payload.nextFollowUpDate = cleanDate;
    }
  }

  const changedPayloadKeys = Object.keys(payload).filter((k) => k !== 'updatedAt');
  if (changedPayloadKeys.length === 0) {
    return;
  }

  try {
    await updateDoc(doc(db, 'collaborators', collabId), payload);
  } catch (error) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    if (rawMsg.includes('Missing or insufficient permissions') || rawMsg.includes('permission-denied')) {
      const reasons: string[] = [];
      const currentUser = auth.currentUser;
      if (!currentUser) {
        reasons.push('No hay sesión activa en Firebase Auth');
      } else if (!currentUser.emailVerified) {
        reasons.push(`Correo no verificado (${currentUser.email || 'sin email'})`);
      } else if ((currentUser.email || '').toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        try {
          const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
          if (!adminSnap.exists()) {
            reasons.push(`Usuario ${currentUser.email} sin documento en /admins/${currentUser.uid}`);
          } else {
            const ad = adminSnap.data() as Record<string, unknown>;
            const role = String(ad.role || '');
            const active = !('active' in ad) || ad.active === true;
            if (!active) {
              reasons.push(`Usuario ${currentUser.email} desactivado en /admins`);
            } else if (!['superadmin', 'admin', 'gestor'].includes(role)) {
              reasons.push(`Rol "${role}" sin permiso de edición en colaboradores (${currentUser.email})`);
            }
          }
        } catch {
          reasons.push(`No se pudo comprobar el rol de ${currentUser.email}`);
        }
      }
      if (reasons.length === 0) {
        reasons.push(
          `Permiso denegado en Firestore (usuario: ${currentUser?.email || 'anon'}, verificada: ${String(currentUser?.emailVerified)}, cambios: ${changedPayloadKeys.join(', ')})`,
        );
      }
      throw new Error(`[collab-rule-check] ${reasons.join(' · ')}`);
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminCollaborator(collabId: string): Promise<void> {
  const path = `collaborators/${collabId}`;
  try {
    await deleteDoc(doc(db, 'collaborators', collabId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
