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
  source?: string;
  internalNotes: string;
  defaultCommissionPercent?: number;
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
  source?: string;
  privacyAccepted: true;
  status?: CollaboratorStatus;
  internalNotes?: string;
  defaultCommissionPercent?: number;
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
    companyName: input.companyName.trim().slice(0, 160),
    contactName: input.contactName.trim().slice(0, 120),
    phone: input.phone.trim().replace(/[^0-9+() .-]/g, '').slice(0, 30),
    email: input.email.trim().slice(0, 160),
    provinces: input.provinces.trim().slice(0, 200),
    specialties: input.specialties.trim().slice(0, 300),
    privacyAccepted: true,
    status: 'nuevo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedMessage = (input.message || '').trim().slice(0, 2000);
  if (trimmedMessage) payload.message = trimmedMessage;
  const trimmedWebsite = (input.website || '').trim().slice(0, 200);
  if (trimmedWebsite) payload.website = trimmedWebsite;
  if (input.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(input.entityType)) {
    payload.entityType = input.entityType;
  }
  const trimmedCapacity = (input.monthlyCapacity || '').trim().slice(0, 60);
  if (trimmedCapacity) payload.monthlyCapacity = trimmedCapacity;
  if (typeof input.hasInsurance === 'boolean') {
    payload.hasInsurance = input.hasInsurance;
  }
  const trimmedSource = (input.source || '').replace(/\s+/g, ' ').trim().slice(0, 160);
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
    companyName: input.companyName.trim().slice(0, 160),
    contactName: input.contactName.trim().slice(0, 120),
    phone: input.phone.trim().replace(/[^0-9+() .-]/g, '').slice(0, 30),
    email: input.email.trim().slice(0, 160),
    provinces: input.provinces.trim().slice(0, 200),
    specialties: input.specialties.trim().slice(0, 300),
    privacyAccepted: true,
    status: input.status || 'activo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trimmedMessage = (input.message || '').trim().slice(0, 2000);
  if (trimmedMessage) payload.message = trimmedMessage;
  const trimmedWebsite = (input.website || '').trim().slice(0, 200);
  if (trimmedWebsite) payload.website = trimmedWebsite;
  if (input.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(input.entityType)) {
    payload.entityType = input.entityType;
  }
  const trimmedCapacity = (input.monthlyCapacity || '').trim().slice(0, 60);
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
        source: typeof data.source === 'string' ? data.source : undefined,
        internalNotes: typeof data.internalNotes === 'string' ? data.internalNotes : '',
        defaultCommissionPercent:
          typeof data.defaultCommissionPercent === 'number' &&
          Number.isFinite(data.defaultCommissionPercent)
            ? data.defaultCommissionPercent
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
    defaultCommissionPercent?: number | null;
    nextFollowUpDate?: string | null;
  },
): Promise<void> {
  const path = `collaborators/${collabId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.internalNotes !== undefined) {
    payload.internalNotes = patch.internalNotes.slice(0, 4000);
  }
  if (patch.provinces !== undefined) payload.provinces = patch.provinces.trim().slice(0, 200);
  if (patch.specialties !== undefined) payload.specialties = patch.specialties.trim().slice(0, 300);
  if (patch.website !== undefined) {
    const clean = (patch.website || '').trim().slice(0, 200);
    payload.website = clean ? clean : deleteField();
  }
  if (patch.entityType !== undefined) {
    payload.entityType =
      patch.entityType && (ENTITY_TYPE_OPTIONS as readonly string[]).includes(patch.entityType)
        ? patch.entityType
        : deleteField();
  }
  if (patch.monthlyCapacity !== undefined) {
    const clean = (patch.monthlyCapacity || '').trim().slice(0, 60);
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
  if (patch.nextFollowUpDate !== undefined) {
    const cleanDate = (patch.nextFollowUpDate || '').trim();
    if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      payload.nextFollowUpDate = deleteField();
    } else {
      payload.nextFollowUpDate = cleanDate;
    }
  }

  try {
    await updateDoc(doc(db, 'collaborators', collabId), payload);
  } catch (error) {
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
