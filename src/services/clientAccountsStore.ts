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
import { serializeJsonWithLimit } from '../utils/safeJson';

export type ClientAccountType =
  | 'particular'
  | 'inmobiliaria'
  | 'administrador_fincas'
  | 'comunidad_propietarios'
  | 'empresa'
  | 'inversor';

export const CLIENT_ACCOUNT_TYPE_OPTIONS: ClientAccountType[] = [
  'particular',
  'inmobiliaria',
  'administrador_fincas',
  'comunidad_propietarios',
  'empresa',
  'inversor',
];

export const CLIENT_ACCOUNT_TYPE_LABELS: Record<ClientAccountType, string> = {
  particular: 'Particular',
  inmobiliaria: 'Inmobiliaria',
  administrador_fincas: 'Administrador de fincas',
  comunidad_propietarios: 'Comunidad de propietarios',
  empresa: 'Empresa',
  inversor: 'Inversor inmobiliario',
};

export const CLIENT_ACCOUNT_TYPE_STYLES: Record<ClientAccountType, string> = {
  particular: 'border-[#14263D]/20 bg-[#F5F6F7] text-[#14263D]',
  inmobiliaria: 'border-[#005AA7]/30 bg-[#e6f0fa] text-[#005AA7]',
  administrador_fincas: 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]',
  comunidad_propietarios: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  empresa: 'border-[#14263D]/35 bg-[#eef2f6] text-[#14263D]',
  inversor: 'border-[#6b21a8]/25 bg-[#faf5ff] text-[#6b21a8]',
};

export type ClientAccountStatus = 'activa' | 'potencial' | 'inactiva';

export const CLIENT_ACCOUNT_STATUS_OPTIONS: ClientAccountStatus[] = [
  'activa',
  'potencial',
  'inactiva',
];

export const CLIENT_ACCOUNT_STATUS_LABELS: Record<ClientAccountStatus, string> = {
  activa: 'Activa',
  potencial: 'Potencial',
  inactiva: 'Inactiva',
};

export function isB2BAccountType(t: ClientAccountType): boolean {
  return t !== 'particular';
}

export interface AccountContact {
  id: string;
  name: string;
  role: string;
  phone?: string;
  email?: string;
  notes?: string;
}

export interface ClientAccountRecord {
  id: string;
  accountNumber: string;
  accountType: ClientAccountType;
  displayName: string;
  legalName?: string;
  taxId?: string;
  billingAddress?: string;
  primaryEmail?: string;
  primaryPhone?: string;
  location?: string;
  clientGroupKey?: string;
  contactsJson?: string;
  preferredCollaboratorsJson?: string;
  notes?: string;
  status: ClientAccountStatus;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function createAccountContactId(): string {
  return `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function parseAccountContacts(raw?: string): AccountContact[] {
  if (!raw?.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: AccountContact[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '';
      if (!name) continue;
      out.push({
        id:
          typeof obj.id === 'string' && obj.id.trim()
            ? obj.id.trim().slice(0, 40)
            : createAccountContactId(),
        name,
        role: typeof obj.role === 'string' ? obj.role.trim().slice(0, 80) : 'Contacto',
        phone:
          typeof obj.phone === 'string' && obj.phone.trim()
            ? obj.phone.trim().slice(0, 30)
            : undefined,
        email:
          typeof obj.email === 'string' && obj.email.trim()
            ? obj.email.trim().slice(0, 160)
            : undefined,
        notes:
          typeof obj.notes === 'string' && obj.notes.trim()
            ? obj.notes.trim().slice(0, 240)
            : undefined,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeAccountContacts(contacts: AccountContact[]): string {
  const clean = contacts
    .map((c) => ({
      id: c.id.trim().slice(0, 40) || createAccountContactId(),
      name: c.name.trim().slice(0, 120),
      role: (c.role || 'Contacto').trim().slice(0, 80),
      ...(c.phone?.trim() ? { phone: c.phone.trim().slice(0, 30) } : {}),
      ...(c.email?.trim() ? { email: c.email.trim().slice(0, 160) } : {}),
      ...(c.notes?.trim() ? { notes: c.notes.trim().slice(0, 240) } : {}),
    }))
    .filter((c) => c.name.length > 0);
  if (clean.length === 0) return '';
  return serializeJsonWithLimit(clean, 12000, 'Contactos de la cuenta');
}

export function generateNextAccountNumber(existing: ClientAccountRecord[]): string {
  const year = new Date().getFullYear();
  const prefix = `CL-${year}-`;
  let maxSeq = 0;
  for (const acc of existing) {
    if (acc.accountNumber.startsWith(prefix)) {
      const n = Number(acc.accountNumber.slice(prefix.length));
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

function mapAccountDoc(snap: QueryDocumentSnapshot<DocumentData>): ClientAccountRecord {
  const d = snap.data();
  const rawType = typeof d.accountType === 'string' ? d.accountType : 'particular';
  const accountType: ClientAccountType = (
    CLIENT_ACCOUNT_TYPE_OPTIONS as readonly string[]
  ).includes(rawType)
    ? (rawType as ClientAccountType)
    : 'particular';

  const rawStatus = typeof d.status === 'string' ? d.status : 'activa';
  const status: ClientAccountStatus = (
    CLIENT_ACCOUNT_STATUS_OPTIONS as readonly string[]
  ).includes(rawStatus)
    ? (rawStatus as ClientAccountStatus)
    : 'activa';

  return {
    id: snap.id,
    accountNumber: typeof d.accountNumber === 'string' ? d.accountNumber : '',
    accountType,
    displayName: typeof d.displayName === 'string' ? d.displayName : '',
    legalName: typeof d.legalName === 'string' ? d.legalName : undefined,
    taxId: typeof d.taxId === 'string' ? d.taxId : undefined,
    billingAddress: typeof d.billingAddress === 'string' ? d.billingAddress : undefined,
    primaryEmail: typeof d.primaryEmail === 'string' ? d.primaryEmail : undefined,
    primaryPhone: typeof d.primaryPhone === 'string' ? d.primaryPhone : undefined,
    location: typeof d.location === 'string' ? d.location : undefined,
    clientGroupKey: typeof d.clientGroupKey === 'string' ? d.clientGroupKey : undefined,
    contactsJson: typeof d.contactsJson === 'string' ? d.contactsJson : '',
    preferredCollaboratorsJson:
      typeof d.preferredCollaboratorsJson === 'string' ? d.preferredCollaboratorsJson : '',
    notes: typeof d.notes === 'string' ? d.notes : undefined,
    status,
    createdBy: typeof d.createdBy === 'string' ? d.createdBy : '',
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export async function fetchAdminClientAccounts(maxItems = 200): Promise<ClientAccountRecord[]> {
  const safeLimit = Math.min(Math.max(maxItems, 1), 300);
  const path = 'clientAccounts';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(safeLimit));
    const snap = await getDocs(q);
    return snap.docs.map(mapAccountDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ClientAccountInput {
  accountNumber: string;
  accountType: ClientAccountType;
  displayName: string;
  legalName?: string;
  taxId?: string;
  billingAddress?: string;
  primaryEmail?: string;
  primaryPhone?: string;
  location?: string;
  clientGroupKey?: string;
  contactsJson?: string;
  preferredCollaboratorsJson?: string;
  notes?: string;
  status: ClientAccountStatus;
  createdBy: string;
}

function isValidEmailOrEmpty(val?: string): string {
  const clean = (val || '').trim().slice(0, 160);
  if (!clean) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : '';
}

export async function createAdminClientAccount(
  input: ClientAccountInput,
): Promise<{ id: string; accountNumber: string }> {
  const path = 'clientAccounts';
  const payload: Record<string, unknown> = {
    accountNumber: input.accountNumber.trim(),
    accountType: input.accountType,
    displayName: input.displayName.trim().slice(0, 160),
    status: input.status,
    createdBy: (input.createdBy || 'admin').trim().slice(0, 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.legalName?.trim()) payload.legalName = input.legalName.trim().slice(0, 200);
  if (input.taxId?.trim()) payload.taxId = input.taxId.trim().slice(0, 40);
  if (input.billingAddress?.trim()) payload.billingAddress = input.billingAddress.trim().slice(0, 280);
  const cleanEmail = isValidEmailOrEmpty(input.primaryEmail);
  if (cleanEmail) payload.primaryEmail = cleanEmail;
  if (input.primaryPhone?.trim()) payload.primaryPhone = input.primaryPhone.trim().slice(0, 30);
  if (input.location?.trim()) payload.location = input.location.trim().slice(0, 160);
  if (input.clientGroupKey?.trim()) payload.clientGroupKey = input.clientGroupKey.trim().slice(0, 200);
  if (input.contactsJson?.trim()) payload.contactsJson = input.contactsJson.trim().slice(0, 12000);
  if (input.preferredCollaboratorsJson?.trim()) {
    payload.preferredCollaboratorsJson = input.preferredCollaboratorsJson.trim().slice(0, 4000);
  }
  if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 4000);

  try {
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, accountNumber: input.accountNumber };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAdminClientAccount(
  accountId: string,
  patch: Partial<Omit<ClientAccountInput, 'accountNumber' | 'createdBy'>>,
): Promise<void> {
  const path = `clientAccounts/${accountId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.accountType !== undefined) payload.accountType = patch.accountType;
  if (patch.displayName !== undefined) payload.displayName = patch.displayName.trim().slice(0, 160);
  if (patch.status !== undefined) payload.status = patch.status;

  const optionalStr = (
    key: keyof typeof patch,
    maxLen: number,
  ) => {
    const raw = patch[key];
    if (raw === undefined) return;
    const clean = typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
    payload[key] = clean ? clean : deleteField();
  };

  optionalStr('legalName', 200);
  optionalStr('taxId', 40);
  optionalStr('billingAddress', 280);
  optionalStr('primaryPhone', 30);
  optionalStr('location', 160);
  optionalStr('clientGroupKey', 200);
  optionalStr('contactsJson', 12000);
  optionalStr('preferredCollaboratorsJson', 4000);
  optionalStr('notes', 4000);

  if (patch.primaryEmail !== undefined) {
    const cleanEmail = isValidEmailOrEmpty(patch.primaryEmail);
    payload.primaryEmail = cleanEmail ? cleanEmail : deleteField();
  }

  try {
    await updateDoc(doc(db, 'clientAccounts', accountId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAdminClientAccount(accountId: string): Promise<void> {
  const path = `clientAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'clientAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
