import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  type DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  type QueryDocumentSnapshot,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export type PropertyType =
  | 'vivienda'
  | 'apartamento'
  | 'local'
  | 'oficina'
  | 'nave'
  | 'edificio'
  | 'comunidad'
  | 'otro';

export const PROPERTY_TYPE_OPTIONS: PropertyType[] = [
  'vivienda',
  'apartamento',
  'local',
  'oficina',
  'nave',
  'edificio',
  'comunidad',
  'otro',
];

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  vivienda: 'Vivienda / Chalet',
  apartamento: 'Piso / Apartamento',
  local: 'Local comercial',
  oficina: 'Oficina',
  nave: 'Nave industrial',
  edificio: 'Edificio completo',
  comunidad: 'Comunidad de propietarios',
  otro: 'Otro inmueble',
};

export type PropertyStatus = 'activo' | 'vendido' | 'archivado';

export const PROPERTY_STATUS_OPTIONS: PropertyStatus[] = ['activo', 'vendido', 'archivado'];

export const PROPERTY_STATUS_LABELS: Record<PropertyStatus, string> = {
  activo: 'Activo',
  vendido: 'Vendido / Transmitido',
  archivado: 'Archivado',
};

export const PROPERTY_STATUS_STYLES: Record<PropertyStatus, string> = {
  activo: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  vendido: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  archivado: 'border-[#14263D]/20 bg-[#f3f4f6] text-[#4b5563]',
};

export interface PropertyRecord {
  id: string;
  propertyCode: string;
  label: string;
  propertyType: PropertyType;
  address?: string;
  city: string;
  province?: string;
  postalCode?: string;
  cadastralRef?: string;
  surfaceM2?: number;
  clientAccountId?: string;
  clientGroupKey?: string;
  clientName?: string;
  ownerName?: string;
  ownerContact?: string;
  accessNotes?: string;
  status: PropertyStatus;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function generateNextPropertyCode(existing: PropertyRecord[]): string {
  const year = new Date().getFullYear();
  const prefix = `IN-${year}-`;
  let maxSeq = 0;
  for (const prop of existing) {
    if (prop.propertyCode.startsWith(prefix)) {
      const n = Number(prop.propertyCode.slice(prefix.length));
      if (Number.isInteger(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

function toDateOrNull(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function mapPropertyDoc(snap: QueryDocumentSnapshot<DocumentData>): PropertyRecord {
  const d = snap.data();
  const rawType = typeof d.propertyType === 'string' ? d.propertyType : 'vivienda';
  const propertyType: PropertyType = (PROPERTY_TYPE_OPTIONS as readonly string[]).includes(rawType)
    ? (rawType as PropertyType)
    : 'vivienda';

  const rawStatus = typeof d.status === 'string' ? d.status : 'activo';
  const status: PropertyStatus = (PROPERTY_STATUS_OPTIONS as readonly string[]).includes(rawStatus)
    ? (rawStatus as PropertyStatus)
    : 'activo';

  return {
    id: snap.id,
    propertyCode: typeof d.propertyCode === 'string' ? d.propertyCode : '',
    label: typeof d.label === 'string' ? d.label : '',
    propertyType,
    address: typeof d.address === 'string' ? d.address : undefined,
    city: typeof d.city === 'string' ? d.city : '',
    province: typeof d.province === 'string' ? d.province : undefined,
    postalCode: typeof d.postalCode === 'string' ? d.postalCode : undefined,
    cadastralRef: typeof d.cadastralRef === 'string' ? d.cadastralRef : undefined,
    surfaceM2:
      typeof d.surfaceM2 === 'number' && Number.isFinite(d.surfaceM2) ? d.surfaceM2 : undefined,
    clientAccountId:
      typeof d.clientAccountId === 'string' && d.clientAccountId.trim()
        ? d.clientAccountId.trim()
        : undefined,
    clientGroupKey: typeof d.clientGroupKey === 'string' ? d.clientGroupKey : undefined,
    clientName: typeof d.clientName === 'string' ? d.clientName : undefined,
    ownerName: typeof d.ownerName === 'string' ? d.ownerName : undefined,
    ownerContact: typeof d.ownerContact === 'string' ? d.ownerContact : undefined,
    accessNotes: typeof d.accessNotes === 'string' ? d.accessNotes : undefined,
    status,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export async function fetchAdminProperties(maxItems = 300): Promise<PropertyRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 400);
  const path = 'properties';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map(mapPropertyDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface PropertyInput {
  propertyCode: string;
  label: string;
  propertyType: PropertyType;
  address?: string;
  city: string;
  province?: string;
  postalCode?: string;
  cadastralRef?: string;
  surfaceM2?: number;
  clientAccountId?: string;
  clientGroupKey?: string;
  clientName?: string;
  ownerName?: string;
  ownerContact?: string;
  accessNotes?: string;
  status: PropertyStatus;
  createdBy: string;
}

export async function createAdminProperty(
  input: PropertyInput,
): Promise<{ id: string; propertyCode: string }> {
  const path = 'properties';
  const payload: Record<string, unknown> = {
    propertyCode: input.propertyCode.trim(),
    label: input.label.trim().slice(0, 160),
    propertyType: input.propertyType,
    city: input.city.trim().slice(0, 120),
    status: input.status,
    createdBy: (input.createdBy || 'admin').trim().slice(0, 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.address?.trim()) payload.address = input.address.trim().slice(0, 240);
  if (input.province?.trim()) payload.province = input.province.trim().slice(0, 120);
  if (input.postalCode?.trim()) payload.postalCode = input.postalCode.trim().slice(0, 20);
  if (input.cadastralRef?.trim()) payload.cadastralRef = input.cadastralRef.trim().slice(0, 60);
  if (
    typeof input.surfaceM2 === 'number' &&
    Number.isFinite(input.surfaceM2) &&
    input.surfaceM2 > 0
  ) {
    payload.surfaceM2 = Math.min(Math.round(input.surfaceM2 * 100) / 100, 100000);
  }
  if (input.clientAccountId?.trim() && /^[a-zA-Z0-9_-]{1,128}$/.test(input.clientAccountId.trim())) {
    payload.clientAccountId = input.clientAccountId.trim();
  }
  if (input.clientGroupKey?.trim()) payload.clientGroupKey = input.clientGroupKey.trim().slice(0, 200);
  if (input.clientName?.trim()) payload.clientName = input.clientName.trim().slice(0, 160);
  if (input.ownerName?.trim()) payload.ownerName = input.ownerName.trim().slice(0, 160);
  if (input.ownerContact?.trim()) payload.ownerContact = input.ownerContact.trim().slice(0, 160);
  if (input.accessNotes?.trim()) payload.accessNotes = input.accessNotes.trim().slice(0, 2000);

  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, propertyCode: input.propertyCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminProperty(
  propertyId: string,
  patch: Partial<
    Omit<PropertyInput, 'propertyCode' | 'createdBy' | 'surfaceM2' | 'clientAccountId'>
  > & {
    surfaceM2?: number | null;
    clientAccountId?: string | null;
  },
): Promise<void> {
  const path = `properties/${propertyId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.label !== undefined) payload.label = patch.label.trim().slice(0, 160);
  if (patch.propertyType !== undefined) payload.propertyType = patch.propertyType;
  if (patch.city !== undefined) payload.city = patch.city.trim().slice(0, 120);
  if (patch.status !== undefined) payload.status = patch.status;

  const optionalStr = (key: keyof typeof patch, maxLen: number) => {
    const raw = patch[key];
    if (raw === undefined) return;
    const clean = typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
    payload[key] = clean ? clean : deleteField();
  };

  optionalStr('address', 240);
  optionalStr('province', 120);
  optionalStr('postalCode', 20);
  optionalStr('cadastralRef', 60);
  optionalStr('clientGroupKey', 200);
  optionalStr('clientName', 160);
  optionalStr('ownerName', 160);
  optionalStr('ownerContact', 160);
  optionalStr('accessNotes', 2000);

  if (patch.surfaceM2 !== undefined) {
    if (patch.surfaceM2 === null || !Number.isFinite(patch.surfaceM2) || patch.surfaceM2 <= 0) {
      payload.surfaceM2 = deleteField();
    } else {
      payload.surfaceM2 = Math.min(Math.round(patch.surfaceM2 * 100) / 100, 100000);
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

  try {
    await updateDoc(doc(db, 'properties', propertyId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminProperty(propertyId: string): Promise<void> {
  const path = `properties/${propertyId}`;
  try {
    await deleteDoc(doc(db, 'properties', propertyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
