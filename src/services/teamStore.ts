import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export const ADMIN_ROLE_OPTIONS = [
  'superadmin',
  'admin',
  'gestor',
  'facturacion',
  'lectura',
] as const;

export type AdminRole = (typeof ADMIN_ROLE_OPTIONS)[number];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  superadmin: 'Superadmin',
  admin: 'Administrador',
  gestor: 'Gestor / Comercial',
  facturacion: 'Facturación',
  lectura: 'Solo lectura',
};

export const ADMIN_ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  superadmin: 'Control total, borrado de facturas, equipo y marca blanca.',
  admin: 'Gestión completa de operaciones, facturación, equipo no-superadmin y configuración.',
  gestor: 'Solicitudes, clientes, inmuebles, colaboradores, contratos y portal.',
  facturacion: 'Consulta general y emisión/cobro de facturas y comisiones.',
  lectura: 'Visualización e informes sin permisos de edición.',
};

export const ADMIN_ROLE_STYLES: Record<AdminRole, string> = {
  superadmin: 'border-[#C69A57]/60 bg-[#faf4e8] text-[#8a6328]',
  admin: 'border-[#14263D]/30 bg-[#eef2f6] text-[#14263D]',
  gestor: 'border-[#005AA7]/30 bg-[#eef5fb] text-[#005AA7]',
  facturacion: 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]',
  lectura: 'border-[#14263D]/20 bg-[#f3f4f6] text-[#4b5563]',
};

export interface RolePermissions {
  canRead: boolean;
  canEditOps: boolean;
  canManageBilling: boolean;
  canManageConfig: boolean;
  canManageUsers: boolean;
  isSuperAdmin: boolean;
}

export function getRolePermissions(role: AdminRole | null): RolePermissions {
  if (!role) {
    return {
      canRead: false,
      canEditOps: false,
      canManageBilling: false,
      canManageConfig: false,
      canManageUsers: false,
      isSuperAdmin: false,
    };
  }
  return {
    canRead: true,
    canEditOps: role === 'superadmin' || role === 'admin' || role === 'gestor',
    canManageBilling: role === 'superadmin' || role === 'admin' || role === 'facturacion',
    canManageConfig: role === 'superadmin' || role === 'admin',
    canManageUsers: role === 'superadmin' || role === 'admin',
    isSuperAdmin: role === 'superadmin',
  };
}

export interface TeamMemberRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  active: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export function isValidAdminRole(raw: unknown): raw is AdminRole {
  return (
    raw === 'superadmin' ||
    raw === 'admin' ||
    raw === 'gestor' ||
    raw === 'facturacion' ||
    raw === 'lectura'
  );
}

export async function fetchTeamMembers(): Promise<TeamMemberRecord[]> {
  try {
    const q = query(collection(db, 'admins'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((s) => {
      const d = s.data();
      const role: AdminRole = isValidAdminRole(d.role) ? d.role : 'admin';
      return {
        uid: s.id,
        email: String(d.email || ''),
        displayName: typeof d.displayName === 'string' ? d.displayName : undefined,
        role,
        active: d.active !== false,
        createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null,
        updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate() : null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function upsertTeamMember(input: {
  uid: string;
  email: string;
  displayName?: string;
  role: AdminRole;
  active: boolean;
  isNew: boolean;
}): Promise<void> {
  const cleanUid = input.uid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('El UID de Firebase Auth solo puede contener letras, números, guiones y guion bajo.');
  }
  const cleanEmail = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Introduce un correo electrónico válido.');
  }
  try {
    if (input.isNew) {
      await setDoc(doc(db, 'admins', cleanUid), {
        email: cleanEmail,
        displayName: (input.displayName || '').trim().slice(0, 120),
        role: input.role,
        active: input.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'admins', cleanUid), {
        email: cleanEmail,
        displayName: (input.displayName || '').trim().slice(0, 120),
        role: input.role,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, input.isNew ? OperationType.CREATE : OperationType.UPDATE, `admins/${cleanUid}`);
  }
}

export async function deleteTeamMember(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}
