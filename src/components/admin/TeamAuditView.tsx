import { Download, History, Loader2, Plus, Shield, Trash2, UserCheck } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  AUDIT_ENTITY_LABELS,
  type AuditEntityType,
  type AuditLogRecord,
  fetchAuditLogs,
  recordAuditLog,
} from '../../services/auditLogsStore';
import {
  ADMIN_ROLE_DESCRIPTIONS,
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_OPTIONS,
  ADMIN_ROLE_STYLES,
  type AdminRole,
  deleteTeamMember,
  fetchTeamMembers,
  type RolePermissions,
  type TeamMemberRecord,
  upsertTeamMember,
} from '../../services/teamStore';
import { downloadCsv } from '../../utils/csv';

interface TeamAuditViewProps {
  currentEmail: string;
  currentRole: AdminRole;
  permissions: RolePermissions;
  onNotify: (msg: string) => void;
}

export function TeamAuditView({
  currentEmail,
  currentRole,
  permissions,
  onNotify,
}: TeamAuditViewProps) {
  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState<'todos' | AuditEntityType>('todos');

  // New team member form
  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('gestor');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, l] = await Promise.all([fetchTeamMembers(), fetchAuditLogs(250)]);
      setMembers(m);
      setLogs(l);
    } catch {
      setError('No se pudo cargar el equipo o la auditoría.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await upsertTeamMember({
        uid: newUid,
        email: newEmail,
        displayName: newName,
        role: newRole,
        active: true,
        isNew: true,
      });
      await recordAuditLog({
        actorEmail: currentEmail,
        actorRole: currentRole,
        action: 'equipo_alta',
        entityType: 'team',
        entityId: newUid.trim(),
        entityRef: newEmail.trim().toLowerCase(),
        summary: `Alta de usuario ${newEmail.trim()} con rol ${ADMIN_ROLE_LABELS[newRole]}`,
      });
      setNewUid('');
      setNewEmail('');
      setNewName('');
      onNotify('Usuario añadido al equipo correctamente.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (member: TeamMemberRecord, role: AdminRole) => {
    if (member.email.toLowerCase() === currentEmail.toLowerCase() && role !== member.role) {
      setError('No puedes cambiar tu propio rol desde tu sesión activa para evitar bloquearte el acceso.');
      return;
    }
    try {
      await upsertTeamMember({
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        role,
        active: member.active,
        isNew: false,
      });
      await recordAuditLog({
        actorEmail: currentEmail,
        actorRole: currentRole,
        action: 'equipo_cambio_rol',
        entityType: 'team',
        entityId: member.uid,
        entityRef: member.email,
        summary: `Rol actualizado de ${member.role} a ${role} para ${member.email}`,
      });
      onNotify(`Rol actualizado para ${member.email}.`);
      await loadAll();
    } catch {
      setError('No tienes permiso para asignar este rol.');
    }
  };

  const handleToggleActive = async (member: TeamMemberRecord) => {
    if (member.email.toLowerCase() === currentEmail.toLowerCase() && member.active) {
      setError('No puedes suspender tu propia cuenta mientras tienes la sesión abierta.');
      return;
    }
    try {
      await upsertTeamMember({
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        role: member.role,
        active: !member.active,
        isNew: false,
      });
      await recordAuditLog({
        actorEmail: currentEmail,
        actorRole: currentRole,
        action: member.active ? 'equipo_desactivar' : 'equipo_activar',
        entityType: 'team',
        entityId: member.uid,
        entityRef: member.email,
        summary: `${member.active ? 'Desactivado' : 'Reactivado'} acceso para ${member.email}`,
      });
      await loadAll();
    } catch {
      setError('No se pudo actualizar el estado del usuario.');
    }
  };

  const handleDelete = async (member: TeamMemberRecord) => {
    if (member.email.toLowerCase() === currentEmail.toLowerCase()) {
      setError('No puedes eliminar tu propio usuario administrador.');
      setConfirmDeleteUid(null);
      return;
    }
    try {
      await deleteTeamMember(member.uid);
      await recordAuditLog({
        actorEmail: currentEmail,
        actorRole: currentRole,
        action: 'equipo_baja',
        entityType: 'team',
        entityId: member.uid,
        entityRef: member.email,
        summary: `Eliminado usuario ${member.email} del equipo`,
      });
      setConfirmDeleteUid(null);
      onNotify(`Usuario ${member.email} eliminado.`);
      await loadAll();
    } catch {
      setError('No se pudo eliminar el usuario.');
    }
  };

  const filteredLogs = logs.filter((l) => entityFilter === 'todos' || l.entityType === entityFilter);

  const handleExportLogs = () => {
    downloadCsv(
      'auditoria_reformatec.csv',
      ['Fecha', 'Usuario', 'Rol', 'Entidad', 'Accion', 'Ref', 'Resumen', 'Motivo'],
      filteredLogs.map((l) => [
        l.createdAt ? l.createdAt.toISOString() : '',
        l.actorEmail,
        l.actorRole,
        AUDIT_ENTITY_LABELS[l.entityType],
        l.action,
        l.entityRef || '',
        l.summary,
        l.reason || '',
      ]),
    );
    onNotify('Registro de auditoría exportado en CSV.');
  };

  return (
    <div className="space-y-6">
      {/* Team RBAC card */}
      <div className="border border-[#14263D]/15 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#14263D]">
              <Shield className="h-5 w-5 text-[#005AA7]" />
              Equipo y roles de acceso (RBAC)
            </h2>
            <p className="text-xs text-[#5a6470]">
              Control granular por rol en Firestore y en el panel. Tu rol actual:{' '}
              <strong className="text-[#14263D]">{ADMIN_ROLE_LABELS[currentRole]}</strong>.
            </p>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {ADMIN_ROLE_OPTIONS.map((r) => (
            <div key={r} className="border border-[#14263D]/10 bg-[#F5F6F7] p-2.5 text-[11px]">
              <span className={`inline-block border px-1.5 py-0.5 font-bold ${ADMIN_ROLE_STYLES[r]}`}>
                {ADMIN_ROLE_LABELS[r]}
              </span>
              <p className="mt-1 leading-snug text-[#5a6470]">{ADMIN_ROLE_DESCRIPTIONS[r]}</p>
            </div>
          ))}
        </div>

        {permissions.canManageUsers && (
          <form
            onSubmit={(e) => void handleAddMember(e)}
            className="mb-5 grid grid-cols-1 gap-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3 sm:grid-cols-5"
          >
            <input
              type="text"
              required
              placeholder="UID Firebase Auth *"
              value={newUid}
              onChange={(e) => setNewUid(e.target.value)}
              className="border border-[#14263D]/20 bg-white px-2.5 py-2 font-mono text-xs"
            />
            <input
              type="email"
              required
              placeholder="Email Google *"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Nombre (opcional)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs"
            />
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as AdminRole)}
              className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs"
            >
              {ADMIN_ROLE_OPTIONS.filter((r) => permissions.isSuperAdmin || r !== 'superadmin').map(
                (r) => (
                  <option key={r} value={r}>
                    {ADMIN_ROLE_LABELS[r]}
                  </option>
                ),
              )}
            </select>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Añadir
            </button>
            <p className="sm:col-span-5 text-[11px] text-[#5a6470]">
              ¿Dónde obtener el UID? Pide a la persona que intente iniciar sesión una vez con Google en el panel y copia su UID en{' '}
              <strong>Firebase Console → Authentication → Usuarios</strong>.
            </p>
          </form>
        )}

        {error && (
          <p className="mb-3 border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
            {error}
          </p>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#5a6470]">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando equipo…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#14263D]/15 text-[11px] uppercase text-[#5a6470]">
                <tr>
                  <th className="py-2 pr-3">Usuario</th>
                  <th className="py-2 pr-3">UID</th>
                  <th className="py-2 pr-3">Rol</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/8">
                {members.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#5a6470]">
                      Solo el superadmin principal está activo actualmente.
                    </td>
                  </tr>
                ) : (
                  members.map((m) => (
                    <tr key={m.uid}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#14263D]">{m.displayName || m.email}</p>
                        {m.displayName && <p className="text-[11px] text-[#5a6470]">{m.email}</p>}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#5a6470]">{m.uid}</td>
                      <td className="py-2.5 pr-3">
                        {permissions.canManageUsers &&
                        (permissions.isSuperAdmin || m.role !== 'superadmin') ? (
                          <select
                            value={m.role}
                            onChange={(e) => void handleRoleChange(m, e.target.value as AdminRole)}
                            className="border border-[#14263D]/20 bg-white px-2 py-1 text-xs"
                          >
                            {ADMIN_ROLE_OPTIONS.filter(
                              (r) => permissions.isSuperAdmin || r !== 'superadmin',
                            ).map((r) => (
                              <option key={r} value={r}>
                                {ADMIN_ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`border px-2 py-0.5 font-semibold ${ADMIN_ROLE_STYLES[m.role]}`}>
                            {ADMIN_ROLE_LABELS[m.role]}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                            m.active ? 'text-[#15803d]' : 'text-[#9b1c1c]'
                          }`}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          {m.active ? 'Activo' : 'Suspendido'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {permissions.canManageUsers &&
                          (permissions.isSuperAdmin || m.role !== 'superadmin') &&
                          m.email.toLowerCase() !== currentEmail.toLowerCase() && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleActive(m)}
                                className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#14263D]"
                              >
                                {m.active ? 'Suspender' : 'Activar'}
                              </button>
                              {confirmDeleteUid === m.uid ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleDelete(m)}
                                    className="cursor-pointer bg-[#9b1c1c] px-2 py-1 text-[11px] font-semibold text-white"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUid(null)}
                                    className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#14263D]"
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUid(m.uid)}
                                  title="Eliminar usuario del equipo"
                                  className="cursor-pointer border border-[#9b1c1c]/25 bg-white p-1 text-[#9b1c1c]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Global immutable audit log */}
      <div className="border border-[#14263D]/15 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#14263D]">
              <History className="h-5 w-5 text-[#C69A57]" />
              Registro global de auditoría (inmutable)
            </h2>
            <p className="text-xs text-[#5a6470]">
              Historial solo-lectura de cambios económicos, facturación, contratos, permisos y
              configuración.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value as 'todos' | AuditEntityType)}
              className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="todos">Todas las áreas</option>
              {(Object.keys(AUDIT_ENTITY_LABELS) as AuditEntityType[]).map((k) => (
                <option key={k} value={k}>
                  {AUDIT_ENTITY_LABELS[k]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportLogs}
              disabled={filteredLogs.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#5a6470]">
            Sin eventos registrados para este filtro.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#14263D]/15 text-[11px] uppercase text-[#5a6470]">
                <tr>
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Usuario / Rol</th>
                  <th className="py-2 pr-3">Área</th>
                  <th className="py-2 pr-3">Acción / Resumen</th>
                  <th className="py-2">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/8">
                {filteredLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-[11px] tabular-nums text-[#5a6470]">
                      {l.createdAt
                        ? l.createdAt.toLocaleString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            year: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}
                    </td>
                    <td className="py-2 pr-3">
                      <span className="font-semibold text-[#14263D]">{l.actorEmail}</span>
                      <span className="ml-1 text-[10px] uppercase text-[#5a6470]">
                        ({l.actorRole})
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-[11px] font-semibold text-[#005AA7]">
                      {AUDIT_ENTITY_LABELS[l.entityType]}
                    </td>
                    <td className="py-2 pr-3 text-[#14263D]">
                      {l.entityRef && (
                        <span className="mr-1.5 font-mono text-[11px] font-bold text-[#005AA7]">
                          {l.entityRef}
                        </span>
                      )}
                      {l.summary}
                    </td>
                    <td className="py-2 text-[11px] italic text-[#5a6470]">{l.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
