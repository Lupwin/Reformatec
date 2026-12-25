import {
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  COLLABORATOR_STATUS_LABELS,
  COLLABORATOR_STATUS_OPTIONS,
  type CollaboratorEntityType,
  type CollaboratorRecord,
  type CollaboratorStatus,
  deleteAdminCollaborator,
  ENTITY_TYPE_LABELS,
  ENTITY_TYPE_OPTIONS,
  updateAdminCollaborator,
} from '../../services/collaboratorsStore';
import { LEAD_STATUS_LABELS, type LeadRecord } from '../../services/leadsStore';
import {
  applyWaTemplate,
  computeCollaboratorStats,
  formatEur,
  formatPhoneForWa,
  formatShortDate,
  getInsuranceStatus,
  type WaTemplatesConfig,
} from './adminUtils';

interface CollabDetailDrawerProps {
  collab: CollaboratorRecord;
  leads: LeadRecord[];
  waTemplates: WaTemplatesConfig;
  onUpdated: (next: CollaboratorRecord) => void;
  onDeleted: (collabId: string) => void;
  onOpenLead: (lead: LeadRecord) => void;
  onClose: () => void;
}

export function CollabDetailDrawer({
  collab,
  leads,
  waTemplates,
  onUpdated,
  onDeleted,
  onOpenLead,
  onClose,
}: CollabDetailDrawerProps) {
  const [status, setStatus] = useState<CollaboratorStatus>(collab.status);
  const [provinces, setProvinces] = useState(collab.provinces);
  const [specialties, setSpecialties] = useState(collab.specialties);
  const [entityType, setEntityType] = useState<CollaboratorEntityType | ''>(collab.entityType || '');
  const [monthlyCapacity, setMonthlyCapacity] = useState(collab.monthlyCapacity || '');
  const [website, setWebsite] = useState(collab.website || '');
  const [hasInsurance, setHasInsurance] = useState<boolean>(Boolean(collab.hasInsurance));
  const [insuranceExpiryDate, setInsuranceExpiryDate] = useState<string>(
    collab.insuranceExpiryDate || '',
  );
  const [defaultCommissionPercent, setDefaultCommissionPercent] = useState(
    collab.defaultCommissionPercent !== undefined ? String(collab.defaultCommissionPercent) : '',
  );
  const [nextFollowUpDate, setNextFollowUpDate] = useState(collab.nextFollowUpDate || '');
  const [internalNotes, setInternalNotes] = useState(collab.internalNotes || '');

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const stats = useMemo(() => computeCollaboratorStats(collab, leads), [collab, leads]);
  const insuranceStatus = useMemo(
    () => getInsuranceStatus({ hasInsurance, insuranceExpiryDate: insuranceExpiryDate || undefined }),
    [hasInsurance, insuranceExpiryDate],
  );

  const hasUnsavedChanges = useMemo(() => {
    return (
      status !== collab.status ||
      provinces !== collab.provinces ||
      specialties !== collab.specialties ||
      entityType !== (collab.entityType || '') ||
      monthlyCapacity !== (collab.monthlyCapacity || '') ||
      website !== (collab.website || '') ||
      hasInsurance !== Boolean(collab.hasInsurance) ||
      insuranceExpiryDate !== (collab.insuranceExpiryDate || '') ||
      defaultCommissionPercent !==
        (collab.defaultCommissionPercent !== undefined
          ? String(collab.defaultCommissionPercent)
          : '') ||
      nextFollowUpDate !== (collab.nextFollowUpDate || '') ||
      internalNotes !== (collab.internalNotes || '')
    );
  }, [
    status,
    provinces,
    specialties,
    entityType,
    monthlyCapacity,
    website,
    hasInsurance,
    insuranceExpiryDate,
    defaultCommissionPercent,
    nextFollowUpDate,
    internalNotes,
    collab,
  ]);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [hasUnsavedChanges, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg(null);
    setSaveError(null);
    const parsedPct = defaultCommissionPercent.trim()
      ? Number(defaultCommissionPercent.replace(',', '.'))
      : null;
    if (parsedPct !== null && (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100)) {
      setSaveError('La comisión habitual debe estar entre 0 y 100%.');
      setSaving(false);
      return;
    }

    try {
      await updateAdminCollaborator(collab.id, {
        status,
        provinces,
        specialties,
        entityType: entityType || null,
        monthlyCapacity: monthlyCapacity.trim() || null,
        website: website.trim() || null,
        hasInsurance,
        insuranceExpiryDate: insuranceExpiryDate || null,
        defaultCommissionPercent: parsedPct,
        nextFollowUpDate: nextFollowUpDate || null,
        internalNotes,
      });
      onUpdated({
        ...collab,
        status,
        provinces: provinces.trim(),
        specialties: specialties.trim(),
        entityType: entityType || undefined,
        monthlyCapacity: monthlyCapacity.trim() || undefined,
        website: website.trim() || undefined,
        hasInsurance,
        insuranceExpiryDate: insuranceExpiryDate || undefined,
        defaultCommissionPercent: parsedPct !== null ? parsedPct : undefined,
        nextFollowUpDate: nextFollowUpDate || undefined,
        internalNotes,
        updatedAt: new Date(),
      });
      setSaveMsg('Cambios guardados.');
      setConfirmDiscard(false);
    } catch {
      setSaveError('No se pudieron guardar los cambios del colaborador.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteAdminCollaborator(collab.id);
      onDeleted(collab.id);
    } catch {
      setSaveError('No se pudo eliminar el colaborador.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const waPitch = `https://wa.me/${formatPhoneForWa(collab.phone)}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.collabPitch, {
      contacto: collab.contactName.split(' ')[0] || collab.companyName,
      remitente: waTemplates.senderName,
      servicio: specialties.split(',')[0]?.trim() || 'reforma',
      zona: provinces.split(',')[0]?.trim() || 'tu zona',
      ref: 'nueva oportunidad',
    }),
  )}`;

  const safeWebsiteUrl = useMemo(() => {
    const raw = website.trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.startsWith('@')) return `https://instagram.com/${raw.slice(1)}`;
    return `https://${raw}`;
  }, [website]);

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de colaborador ${collab.companyName}`}
      onClick={requestClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-bold text-[#14263D]">{collab.companyName}</h2>
              {hasUnsavedChanges && (
                <span className="border border-[#C69A57]/50 bg-[#faf7f1] px-2 py-0.5 text-[10px] font-semibold text-[#8a6328]">
                  Cambios sin guardar
                </span>
              )}
              {(hasInsurance || insuranceStatus.state !== 'none') && (
                <span
                  className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-semibold ${
                    insuranceStatus.state === 'expired'
                      ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                      : insuranceStatus.state === 'expiring'
                        ? 'border-[#C69A57]/50 bg-[#faf7f1] text-[#8a6328]'
                        : 'border-[#15803d]/25 bg-[#f4fbf6] text-[#15803d]'
                  }`}
                >
                  {insuranceStatus.state === 'expired' || insuranceStatus.state === 'expiring' ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    <ShieldCheck className="h-3 w-3" />
                  )}
                  {insuranceStatus.label}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              Contacto: {collab.contactName} · Alta: {formatShortDate(collab.createdAt)}
              {collab.source ? ` · Origen: ${collab.source}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Cerrar detalle colaborador"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmDiscard && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C69A57]/40 bg-[#faf7f1] px-6 py-3 text-xs text-[#14263D]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#8a6328]" />
              Tienes cambios sin guardar. ¿Cerrar igualmente?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 font-semibold text-[#14263D]"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer bg-[#9b1c1c] px-3 py-1.5 font-semibold text-white"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick contact */}
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${collab.phone}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Phone className="h-3.5 w-3.5" />
              {collab.phone}
            </a>
            <a
              href={`mailto:${collab.email}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Mail className="h-3.5 w-3.5" />
              {collab.email}
            </a>
            <a
              href={waPitch}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#e6f7eb]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA proponer oportunidad
            </a>
            {safeWebsiteUrl && (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 border border-[#005AA7]/25 bg-[#e6f0fa] px-3 py-1.5 text-xs font-semibold text-[#005AA7]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Web / IG
              </a>
            )}
          </div>

          {/* Performance stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">Enviadas</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">{stats.sentCount}</p>
            </div>
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">Asignadas</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
                {stats.assignedCount}
              </p>
            </div>
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">Ganadas</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#15803d]">
                {stats.wonCount}
                {stats.closeRatePercent !== null && (
                  <span className="ml-1 text-xs font-normal text-[#5a6470]">
                    ({stats.closeRatePercent}%)
                  </span>
                )}
              </p>
            </div>
            <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#8a6328]">Comisión</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
                {formatEur(stats.totalCommission)}
              </p>
            </div>
          </div>

          {collab.message && (
            <div className="border border-[#14263D]/10 bg-[#F5F6F7] p-3 text-xs text-[#333333]">
              <p className="mb-1 text-[10px] font-bold uppercase text-[#5a6470]">Mensaje inicial</p>
              <p className="whitespace-pre-wrap leading-relaxed">{collab.message}</p>
            </div>
          )}

          {/* Editable fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CollaboratorStatus)}
                className={inputClass}
              >
                {COLLABORATOR_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {COLLABORATOR_STATUS_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Tipo de perfil
              </label>
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value as CollaboratorEntityType | '')}
                className={inputClass}
              >
                <option value="">Sin especificar</option>
                {ENTITY_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {ENTITY_TYPE_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Zonas / provincias
              </label>
              <input
                type="text"
                value={provinces}
                onChange={(e) => setProvinces(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Especialidades
              </label>
              <input
                type="text"
                value={specialties}
                onChange={(e) => setSpecialties(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Capacidad mensual aprox.
              </label>
              <input
                type="text"
                value={monthlyCapacity}
                onChange={(e) => setMonthlyCapacity(e.target.value)}
                placeholder="Ej. 2-3 obras/mes"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Web / Instagram
              </label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://... o @usuario"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Comisión habitual (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={defaultCommissionPercent}
                onChange={(e) => setDefaultCommissionPercent(e.target.value)}
                placeholder="Ej. 8"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Próximo seguimiento
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2 grid grid-cols-1 gap-3 border border-[#14263D]/12 bg-[#F5F6F7] p-3 sm:grid-cols-2 sm:items-center">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14263D]">
                <input
                  type="checkbox"
                  checked={hasInsurance}
                  onChange={(e) => setHasInsurance(e.target.checked)}
                  className="h-4 w-4 accent-[#14263D]"
                />
                Seguro RC verificado / confirmado
              </label>
              <div>
                <label className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#14263D]">
                  <span>Vencimiento seguro RC</span>
                  {insuranceStatus.state !== 'none' && (
                    <span
                      className={`text-[10px] font-bold ${
                        insuranceStatus.state === 'expired'
                          ? 'text-[#9b1c1c]'
                          : insuranceStatus.state === 'expiring'
                            ? 'text-[#8a6328]'
                            : 'text-[#15803d]'
                      }`}
                    >
                      {insuranceStatus.label}
                    </span>
                  )}
                </label>
                <input
                  type="date"
                  value={insuranceExpiryDate}
                  onChange={(e) => setInsuranceExpiryDate(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Notas internas
              </label>
              <textarea
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Fiabilidad, tiempos de respuesta, condiciones pactadas..."
                className={`${inputClass} resize-y`}
              />
            </div>
          </div>

          {/* Linked leads */}
          <section className="border border-[#14263D]/12">
            <div className="border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5 text-xs font-bold text-[#14263D]">
              Solicitudes vinculadas ({stats.linkedLeads.length})
            </div>
            {stats.linkedLeads.length === 0 ? (
              <p className="px-4 py-4 text-xs text-[#5a6470]">
                Todavía no hay solicitudes enviadas ni asignadas a este colaborador.
              </p>
            ) : (
              <ul className="divide-y divide-[#14263D]/10">
                {stats.linkedLeads.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => onOpenLead(l)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left text-xs hover:bg-[#F5F6F7]"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-[#005AA7]">{l.referenceId}</span>
                        <span className="ml-2 font-semibold text-[#14263D]">{l.serviceType}</span>
                        <span className="ml-2 text-[#5a6470]">
                          · {l.location} · {LEAD_STATUS_LABELS[l.status]}
                        </span>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#5a6470]" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Delete */}
          <div className="border-t border-[#14263D]/10 pt-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#9b1c1c] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar colaborador
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#9b1c1c]/25 bg-[#fef2f2] p-3 text-xs">
                <span className="font-semibold text-[#9b1c1c]">
                  ¿Eliminar definitivamente a {collab.companyName}?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1 font-semibold text-[#14263D]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#9b1c1c] px-3 py-1 font-semibold text-white disabled:opacity-60"
                  >
                    {deleting && <Loader2 className="h-3 w-3 animate-spin" />}
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <div className="min-h-[1rem] text-xs">
            {saveError && <span className="font-semibold text-[#9b1c1c]">{saveError}</span>}
            {!saveError && saveMsg && (
              <span className="font-semibold text-[#15803d]">{saveMsg}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Guardar cambios
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
