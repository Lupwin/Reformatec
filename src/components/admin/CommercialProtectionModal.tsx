import { Loader2, Plus, Save, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  addLinkedProjectToProtection,
  createAdminCommercialProtection,
  deleteAdminCommercialProtection,
  generateNextProtectionNumber,
  updateAdminCommercialProtection,
} from '../../services/commercialProtectionsStore';
import { getTodayMadridIso, type LeadRecord } from '../../services/leadsStore';
import { resolveSuggestedTerms } from '../../utils/commissions';
import {
  addMonthsToIsoDate,
  type CommercialProtectionRecord,
  type CommercialProtectionStatus,
  type ContractRecord,
  daysUntilIso,
  formatDateEsShort,
  getEffectiveProtectionStatus,
  parseLinkedSubsequentProjects,
  PROTECTION_STATUS_LABELS,
  PROTECTION_STATUS_OPTIONS,
  PROTECTION_STATUS_STYLES,
} from '../../utils/contractTemplates';
import { useSiteConfig } from '../SiteConfigProvider';
import { formatEur, getClientGroupKey } from './adminUtils';

interface CommercialProtectionModalProps {
  existingProtections: CommercialProtectionRecord[];
  protection?: CommercialProtectionRecord | null;
  collaborators: CollaboratorRecord[];
  leads: LeadRecord[];
  contracts: ContractRecord[];
  adminEmail: string;
  initialLeadId?: string;
  initialCollaboratorId?: string;
  onSaved: () => void;
  onClose: () => void;
}

export function CommercialProtectionModal({
  existingProtections,
  protection,
  collaborators,
  leads,
  contracts,
  adminEmail,
  initialLeadId = '',
  initialCollaboratorId = '',
  onSaved,
  onClose,
}: CommercialProtectionModalProps) {
  const { config: siteConfig } = useSiteConfig();
  const isEditing = Boolean(protection);
  const todayIso = useMemo(() => getTodayMadridIso(), []);

  const [scopeType, setScopeType] = useState<'particular' | 'b2b_cuenta'>(
    protection?.scopeType || 'particular',
  );
  const [b2bScopeDetail, setB2bScopeDetail] = useState(protection?.b2bScopeDetail || '');
  const [leadId, setLeadId] = useState(protection?.leadId || initialLeadId);
  const [collaboratorId, setCollaboratorId] = useState(
    protection?.collaboratorId || initialCollaboratorId,
  );
  const [contractId, setContractId] = useState(protection?.contractId || '');
  const [clientName, setClientName] = useState(protection?.clientName || '');
  const [clientContact, setClientContact] = useState(protection?.clientContact || '');
  const [collaboratorName, setCollaboratorName] = useState(protection?.collaboratorName || '');
  const [presentationDate, setPresentationDate] = useState(
    protection?.presentationDate || todayIso,
  );
  const [durationMonths, setDurationMonths] = useState(protection?.durationMonths || 12);
  const [zoneOrProperty, setZoneOrProperty] = useState(protection?.zoneOrProperty || '');
  const [serviceSpecialty, setServiceSpecialty] = useState(protection?.serviceSpecialty || '');
  const [presentationEvidence, setPresentationEvidence] = useState(
    protection?.presentationEvidence || '',
  );
  const [preexistingDeclared, setPreexistingDeclared] = useState(
    protection?.preexistingDeclared || false,
  );
  const [preexistingNote, setPreexistingNote] = useState(protection?.preexistingNote || '');
  const [commissionSnapshotText, setCommissionSnapshotText] = useState(
    protection?.commissionSnapshotText || '',
  );
  const [status, setStatus] = useState<CommercialProtectionStatus>(
    protection?.status || 'activa',
  );
  const [notes, setNotes] = useState(protection?.notes || '');

  // Subsequent linked projects
  const [linkedProjects, setLinkedProjects] = useState(() =>
    parseLinkedSubsequentProjects(protection?.linkedProjectsJson),
  );
  const [newSubRef, setNewSubRef] = useState('');
  const [newSubDate, setNewSubDate] = useState(todayIso);
  const [newSubAmount, setNewSubAmount] = useState('');
  const [newSubNote, setNewSubNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const nextNumber = useMemo(
    () => protection?.protectionNumber || generateNextProtectionNumber(existingProtections),
    [protection, existingProtections],
  );

  // Auto-fill from initial/selected lead when creating
  useEffect(() => {
    if (isEditing || !leadId) return;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    setClientName(lead.name);
    setClientContact(`${lead.phone} · ${lead.email}`);
    setZoneOrProperty(lead.location);
    setServiceSpecialty(lead.serviceType);
    if (lead.collaboratorId && !collaboratorId) setCollaboratorId(lead.collaboratorId);
    if (lead.collaboratorName && !collaboratorName) setCollaboratorName(lead.collaboratorName);
    if (!presentationEvidence) {
      setPresentationEvidence(
        `Presentación comercial vinculada a solicitud ${lead.referenceId} (${todayIso}).`,
      );
    }
    const collab = collaborators.find((c) => c.id === (lead.collaboratorId || collaboratorId));
    const terms = resolveSuggestedTerms(
      lead.quoteAmount ?? 0,
      siteConfig.commissionConfig,
      collab,
    );
    const fixed = lead.commissionFixedAmount ?? terms.fixedFee;
    const pct = lead.commissionPercent ?? terms.variablePercent;
    if (!commissionSnapshotText) {
      setCommissionSnapshotText(
        `Comisión híbrida: ${fixed} € fijo + ${pct}% variable s/ base cobrada (${terms.tierLabel})`,
      );
    }
  }, [leadId, isEditing]);

  useEffect(() => {
    if (isEditing || !collaboratorId) return;
    const collab = collaborators.find((c) => c.id === collaboratorId);
    if (collab) setCollaboratorName(collab.companyName);
  }, [collaboratorId, collaborators, isEditing]);

  const computedEndDate = useMemo(
    () => addMonthsToIsoDate(presentationDate, durationMonths),
    [presentationDate, durationMonths],
  );

  const daysLeft = useMemo(
    () => daysUntilIso(isEditing ? protection!.endDate : computedEndDate, todayIso),
    [isEditing, protection, computedEndDate, todayIso],
  );

  const handleSave = async () => {
    setError(null);
    if (!clientName.trim() || !collaboratorName.trim() || !presentationEvidence.trim()) {
      setError('Cliente, colaborador y evidencia de presentación son obligatorios.');
      return;
    }
    setSaving(true);
    try {
      if (isEditing) {
        await updateAdminCommercialProtection(protection!.id, {
          status,
          presentationEvidence,
          preexistingDeclared,
          preexistingNote,
          b2bScopeDetail,
          notes,
        });
      } else {
        const lead = leads.find((l) => l.id === leadId);
        const contract = contracts.find((c) => c.id === contractId);
        await createAdminCommercialProtection({
          protectionNumber: nextNumber,
          scopeType,
          b2bScopeDetail: b2bScopeDetail || undefined,
          clientGroupKey: lead ? getClientGroupKey(lead) : undefined,
          clientName,
          clientContact: clientContact || undefined,
          collaboratorId: collaboratorId || undefined,
          collaboratorName,
          leadId: lead?.id,
          leadReference: lead?.referenceId,
          contractId: contract?.id,
          contractNumber: contract?.contractNumber,
          presentationDate,
          durationMonths,
          zoneOrProperty: zoneOrProperty || 'Por especificar',
          serviceSpecialty: serviceSpecialty || 'Reforma general',
          presentationEvidence,
          preexistingDeclared,
          preexistingNote: preexistingNote || undefined,
          commissionSnapshotText:
            commissionSnapshotText || 'Comisión híbrida vigente (fijo + % variable)',
          notes: notes || undefined,
          createdBy: adminEmail,
        });
      }
      onSaved();
    } catch {
      setError('No se pudo guardar el expediente de protección comercial.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubsequentProject = async () => {
    if (!protection || !newSubRef.trim() || !newSubNote.trim()) return;
    setSaving(true);
    try {
      const amountNum = newSubAmount.trim() ? Number(newSubAmount.replace(',', '.')) : undefined;
      const item = {
        leadReference: newSubRef.trim().slice(0, 40),
        date: /^\d{4}-\d{2}-\d{2}$/.test(newSubDate) ? newSubDate : todayIso,
        ...(amountNum !== undefined && Number.isFinite(amountNum) && amountNum >= 0
          ? { amount: amountNum }
          : {}),
        note: newSubNote.trim().slice(0, 240),
      };
      await addLinkedProjectToProtection(protection, item);
      setLinkedProjects((prev) => [...prev, item]);
      setNewSubRef('');
      setNewSubAmount('');
      setNewSubNote('');
    } catch {
      setError('No se pudo registrar el proyecto vinculado.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!protection) return;
    setSaving(true);
    try {
      await deleteAdminCommercialProtection(protection.id);
      onSaved();
    } catch {
      setError('No se pudo eliminar el expediente.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  const effectiveStatus = protection ? getEffectiveProtectionStatus(protection, todayIso) : 'activa';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Protección comercial de cliente (12 meses)"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#005AA7]" />
              <h2 className="text-base font-bold text-[#14263D]">
                {isEditing
                  ? 'Expediente de protección comercial'
                  : 'Registrar protección comercial (12 meses)'}
              </h2>
              <span className="border border-[#005AA7]/30 bg-[#e6f0fa] px-2 py-0.5 font-mono text-[11px] font-bold text-[#005AA7]">
                {nextNumber}
              </span>
              {isEditing && (
                <span
                  className={`border px-2 py-0.5 text-[10px] font-semibold ${PROTECTION_STATUS_STYLES[effectiveStatus]}`}
                >
                  {PROTECTION_STATUS_LABELS[effectiveStatus]}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              El plazo de 12 meses comienza desde la fecha de la{' '}
              <strong>primera presentación documentada</strong> (no al finalizar la obra).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {!isEditing && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Vincular solicitud (RF-AAAA-NNNN)
                </label>
                <select
                  value={leadId}
                  onChange={(e) => setLeadId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Manual / sin solicitud</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.referenceId} · {l.name} ({l.location})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Vincular contrato marco / acuerdo
                </label>
                <select
                  value={contractId}
                  onChange={(e) => setContractId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Opcional...</option>
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.contractNumber} · {c.collaboratorName || c.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Ámbito de protección
              </label>
              <select
                value={scopeType}
                disabled={isEditing}
                onChange={(e) => setScopeType(e.target.value as 'particular' | 'b2b_cuenta')}
                className={inputClass}
              >
                <option value="particular">Cliente particular / comunidad / inmueble</option>
                <option value="b2b_cuenta">Cuenta B2B / inmobiliaria / administrador de fincas</option>
              </select>
            </div>
            {isEditing && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CommercialProtectionStatus)}
                  className={inputClass}
                >
                  {PROTECTION_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {PROTECTION_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {scopeType === 'b2b_cuenta' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Alcance B2B concreto (contactos, edificios, fincas o servicios presentados)
              </label>
              <textarea
                rows={2}
                value={b2bScopeDetail}
                onChange={(e) => setB2bScopeDetail(e.target.value)}
                placeholder="Ej. Cartera edificio Calle Mayor 12 y 14, contacto Marta Ruiz (directora de expansión)."
                className={`${inputClass} resize-y`}
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Cliente *</label>
              <input
                type="text"
                disabled={isEditing}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Contacto cliente (tel/email)
              </label>
              <input
                type="text"
                disabled={isEditing}
                value={clientContact}
                onChange={(e) => setClientContact(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Colaborador *
              </label>
              {isEditing ? (
                <input type="text" disabled value={collaboratorName} className={inputClass} />
              ) : (
                <select
                  value={collaboratorId}
                  onChange={(e) => {
                    setCollaboratorId(e.target.value);
                    const found = collaborators.find((c) => c.id === e.target.value);
                    if (found) setCollaboratorName(found.companyName);
                  }}
                  className={inputClass}
                >
                  <option value="">Selecciona colaborador...</option>
                  {collaborators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {!isEditing && !collaboratorId && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  O nombre colaborador manual
                </label>
                <input
                  type="text"
                  value={collaboratorName}
                  onChange={(e) => setCollaboratorName(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Zona / inmueble
              </label>
              <input
                type="text"
                disabled={isEditing}
                value={zoneOrProperty}
                onChange={(e) => setZoneOrProperty(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Servicio / especialidad
              </label>
              <input
                type="text"
                disabled={isEditing}
                value={serviceSpecialty}
                onChange={(e) => setServiceSpecialty(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border border-[#005AA7]/25 bg-[#f4f8fc] p-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Fecha 1.ª presentación
              </label>
              <input
                type="date"
                disabled={isEditing}
                value={presentationDate}
                onChange={(e) => setPresentationDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Duración (meses)
              </label>
              <input
                type="number"
                disabled={isEditing}
                min={1}
                max={60}
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value) || 12)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="flex flex-col justify-center">
              <p className="text-[11px] font-semibold text-[#5a6470]">Fin de protección</p>
              <p className="font-mono text-sm font-bold text-[#14263D]">
                {formatDateEsShort(isEditing ? protection!.endDate : computedEndDate)}
              </p>
              {daysLeft !== null && (
                <p
                  className={`text-[10px] font-semibold ${
                    daysLeft < 0
                      ? 'text-[#9b1c1c]'
                      : daysLeft <= 30
                        ? 'text-[#8a6328]'
                        : 'text-[#15803d]'
                  }`}
                >
                  {daysLeft < 0 ? `Vencida hace ${Math.abs(daysLeft)} días` : `Quedan ${daysLeft} días`}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Evidencia de la presentación comercial *
            </label>
            <textarea
              rows={2}
              value={presentationEvidence}
              onChange={(e) => setPresentationEvidence(e.target.value)}
              placeholder="Ej. Email enviado el 12/01/2027 con ficha RF-2027-0014, WhatsApp confirmado con visita acordada..."
              className={`${inputClass} resize-y`}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Condiciones comerciales aplicables (snapshot)
            </label>
            <input
              type="text"
              disabled={isEditing}
              value={commissionSnapshotText}
              onChange={(e) => setCommissionSnapshotText(e.target.value)}
              placeholder="Ej. 125 € fijo + 6% variable s/ base neta cobrada"
              className={inputClass}
            />
          </div>

          <div className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14263D]">
              <input
                type="checkbox"
                checked={preexistingDeclared}
                onChange={(e) => {
                  setPreexistingDeclared(e.target.checked);
                  if (e.target.checked && isEditing) setStatus('excluida_preexistente');
                }}
                className="h-4 w-4 accent-[#005AA7]"
              />
              Excluir por relación comercial preexistente acreditada (plazo 5 días hábiles)
            </label>
            {preexistingDeclared && (
              <textarea
                rows={2}
                value={preexistingNote}
                onChange={(e) => setPreexistingNote(e.target.value)}
                placeholder="Documentación aportada por el colaborador acreditando contrato o presupuesto previo (últimos 6 meses)..."
                className={`${inputClass} resize-y`}
              />
            )}
          </div>

          {isEditing && (
            <div className="space-y-2 border border-[#C69A57]/40 bg-[#faf7f1] p-3">
              <p className="text-xs font-bold text-[#8a6328]">
                Proyectos, ampliaciones o encargos posteriores vinculados ({linkedProjects.length})
              </p>
              {linkedProjects.length > 0 && (
                <ul className="space-y-1.5 text-xs">
                  {linkedProjects.map((item, idx) => (
                    <li
                      key={`${item.leadReference}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/10 bg-white px-3 py-1.5"
                    >
                      <span>
                        <strong className="font-mono text-[#005AA7]">{item.leadReference}</strong> ·{' '}
                        {formatDateEsShort(item.date)} · {item.note}
                      </span>
                      {typeof item.amount === 'number' && (
                        <span className="font-bold tabular-nums text-[#14263D]">
                          {formatEur(item.amount)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={newSubRef}
                  onChange={(e) => setNewSubRef(e.target.value)}
                  placeholder="Ref. / Directo"
                  className={`${inputClass} sm:col-span-3`}
                />
                <input
                  type="date"
                  value={newSubDate}
                  onChange={(e) => setNewSubDate(e.target.value)}
                  className={`${inputClass} sm:col-span-3`}
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newSubAmount}
                  onChange={(e) => setNewSubAmount(e.target.value)}
                  placeholder="Importe €"
                  className={`${inputClass} sm:col-span-2`}
                />
                <input
                  type="text"
                  value={newSubNote}
                  onChange={(e) => setNewSubNote(e.target.value)}
                  placeholder="Descripción breve"
                  className={`${inputClass} sm:col-span-4`}
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAddSubsequentProject()}
                className="inline-flex cursor-pointer items-center gap-1 border border-[#8a6328]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#8a6328] hover:bg-[#f2e8d4]"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir proyecto / encargo vinculado
              </button>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Notas internas</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputClass} resize-y`}
            />
          </div>

          {isEditing && (
            <div className="border-t border-[#14263D]/10 pt-3">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9b1c1c] hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar expediente
                </button>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[#9b1c1c]/30 bg-[#fef2f2] p-2.5 text-xs">
                  <span className="font-semibold text-[#9b1c1c]">
                    ¿Eliminar {protection!.protectionNumber}?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1 font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      className="cursor-pointer bg-[#9b1c1c] px-2.5 py-1 font-semibold text-white"
                    >
                      Confirmar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && <p className="text-xs font-semibold text-[#9b1c1c]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar expediente
          </button>
        </div>
      </div>
    </div>
  );
}
