import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Star,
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
  type CommissionTierRule,
  createTierId,
  parseCustomTiersJson,
  serializeCustomTiers,
} from '../../utils/commissions';
import { buildCollaboratorDiffPatch } from '../../utils/collabPatch';
import {
  applyWaTemplate,
  computeCollaboratorStats,
  formatEur,
  formatPhoneForWa,
  formatShortDate,
  getInsuranceStatus,
  type WaTemplatesConfig,
} from './adminUtils';

import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_STYLES,
  CONTRACT_TYPE_SHORT_LABELS,
  type ContractRecord,
  formatDateEsShort,
  getEffectiveContractExpiryState,
} from '../../utils/contractTemplates';
import {
  COMPLIANCE_DOC_LABELS,
  type ComplianceDocItem,
  type ComplianceDocStatus,
  computeComplianceSummary,
  parseComplianceDocs,
  serializeComplianceDocs,
  TRAFFIC_LIGHT_STYLES,
} from '../../utils/compliance';
import { syncCollaboratorPortalAccess } from '../../services/portalStore';
import { resolvePublicBaseUrl } from '../../services/adminSettingsStore';

interface CollabDetailDrawerProps {
  collab: CollaboratorRecord;
  leads: LeadRecord[];
  waTemplates: WaTemplatesConfig;
  contracts?: ContractRecord[];
  onUpdated: (next: CollaboratorRecord) => void;
  onDeleted: (collabId: string) => void;
  onOpenLead: (lead: LeadRecord) => void;
  onOpenContract?: (contract: ContractRecord) => void;
  onGenerateContract?: (collab: CollaboratorRecord) => void;
  onNotify?: (msg: string) => void;
  publicBaseUrl?: string;
  onClose: () => void;
}

export function CollabDetailDrawer({
  collab,
  leads,
  waTemplates,
  publicBaseUrl,
  contracts = [],
  onUpdated,
  onDeleted,
  onOpenLead,
  onOpenContract,
  onGenerateContract,
  onNotify,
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
  const [insuranceInsurer, setInsuranceInsurer] = useState<string>(collab.insuranceInsurer || '');
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState<string>(
    collab.insurancePolicyNumber || '',
  );
  const [taxId, setTaxId] = useState<string>(collab.taxId || '');
  const [fiscalAddress, setFiscalAddress] = useState<string>(collab.fiscalAddress || '');
  const [legalRepName, setLegalRepName] = useState<string>(collab.legalRepName || '');
  const [legalRepRole, setLegalRepRole] = useState<string>(collab.legalRepRole || '');
  const [legalRepId, setLegalRepId] = useState<string>(collab.legalRepId || '');
  const [verificationStatus, setVerificationStatus] = useState<
    'pendiente' | 'verificado' | 'incompleto' | 'suspendido'
  >(collab.verificationStatus || 'pendiente');
  const [defaultCommissionPercent, setDefaultCommissionPercent] = useState(
    collab.defaultCommissionPercent !== undefined ? String(collab.defaultCommissionPercent) : '',
  );
  const [defaultFixedFee, setDefaultFixedFee] = useState(
    collab.defaultFixedFee !== undefined ? String(collab.defaultFixedFee) : '',
  );
  const [commissionEffectiveDate, setCommissionEffectiveDate] = useState(
    collab.commissionEffectiveDate || '',
  );
  const [commissionSpecialties, setCommissionSpecialties] = useState(
    collab.commissionSpecialties || '',
  );
  const [contractAccepted, setContractAccepted] = useState<boolean>(
    Boolean(collab.contractAccepted),
  );
  const [contractAcceptedDate, setContractAcceptedDate] = useState(
    collab.contractAcceptedDate || '',
  );
  const [customTiers, setCustomTiers] = useState<CommissionTierRule[]>(() =>
    parseCustomTiersJson(collab.customCommissionTiersJson),
  );
  const [showCustomTiers, setShowCustomTiers] = useState<boolean>(
    () => parseCustomTiersJson(collab.customCommissionTiersJson).length > 0,
  );
  const [nextFollowUpDate, setNextFollowUpDate] = useState(collab.nextFollowUpDate || '');
  const [internalNotes, setInternalNotes] = useState(collab.internalNotes || '');
  const [complianceDocs, setComplianceDocs] = useState<ComplianceDocItem[]>(() =>
    parseComplianceDocs(collab.complianceJson),
  );
  const [portalEnabled, setPortalEnabled] = useState<boolean>(Boolean(collab.portalEnabled));
  const [syncingPortal, setSyncingPortal] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const complianceSummary = useMemo(
    () =>
      computeComplianceSummary({
        complianceJson: serializeComplianceDocs(complianceDocs),
        hasInsurance,
        insuranceExpiryDate: insuranceExpiryDate || undefined,
      }),
    [complianceDocs, hasInsurance, insuranceExpiryDate],
  );
  const portalUrl = `${resolvePublicBaseUrl(publicBaseUrl)}/portal`;

  const stats = useMemo(() => computeCollaboratorStats(collab, leads), [collab, leads]);
  const insuranceStatus = useMemo(
    () => getInsuranceStatus({ hasInsurance, insuranceExpiryDate: insuranceExpiryDate || undefined }),
    [hasInsurance, insuranceExpiryDate],
  );

  const initialCustomTiersSerialized = useMemo(
    () => serializeCustomTiers(parseCustomTiersJson(collab.customCommissionTiersJson)),
    [collab.customCommissionTiersJson],
  );
  const currentCustomTiersSerialized = useMemo(
    () => serializeCustomTiers(customTiers),
    [customTiers],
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
      insuranceInsurer !== (collab.insuranceInsurer || '') ||
      insurancePolicyNumber !== (collab.insurancePolicyNumber || '') ||
      taxId !== (collab.taxId || '') ||
      fiscalAddress !== (collab.fiscalAddress || '') ||
      legalRepName !== (collab.legalRepName || '') ||
      legalRepRole !== (collab.legalRepRole || '') ||
      legalRepId !== (collab.legalRepId || '') ||
      verificationStatus !== (collab.verificationStatus || 'pendiente') ||
      defaultCommissionPercent !==
        (collab.defaultCommissionPercent !== undefined
          ? String(collab.defaultCommissionPercent)
          : '') ||
      defaultFixedFee !==
        (collab.defaultFixedFee !== undefined ? String(collab.defaultFixedFee) : '') ||
      commissionEffectiveDate !== (collab.commissionEffectiveDate || '') ||
      commissionSpecialties !== (collab.commissionSpecialties || '') ||
      contractAccepted !== Boolean(collab.contractAccepted) ||
      contractAcceptedDate !== (collab.contractAcceptedDate || '') ||
      currentCustomTiersSerialized !== initialCustomTiersSerialized ||
      nextFollowUpDate !== (collab.nextFollowUpDate || '') ||
      internalNotes !== (collab.internalNotes || '') ||
      portalEnabled !== Boolean(collab.portalEnabled) ||
      serializeComplianceDocs(complianceDocs) !==
        serializeComplianceDocs(parseComplianceDocs(collab.complianceJson))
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
    insuranceInsurer,
    insurancePolicyNumber,
    taxId,
    fiscalAddress,
    legalRepName,
    legalRepRole,
    legalRepId,
    verificationStatus,
    defaultCommissionPercent,
    defaultFixedFee,
    commissionEffectiveDate,
    commissionSpecialties,
    contractAccepted,
    contractAcceptedDate,
    currentCustomTiersSerialized,
    initialCustomTiersSerialized,
    nextFollowUpDate,
    internalNotes,
    portalEnabled,
    complianceDocs,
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
      setSaveError('La comisión variable debe estar entre 0 y 100%.');
      setSaving(false);
      return;
    }
    const parsedFixed = defaultFixedFee.trim()
      ? Number(defaultFixedFee.replace(',', '.'))
      : null;
    if (parsedFixed !== null && (!Number.isFinite(parsedFixed) || parsedFixed < 0)) {
      setSaveError('El importe fijo por proyecto debe ser un número positivo o cero.');
      setSaving(false);
      return;
    }
    const nextCustomTiersRaw = serializeCustomTiers(customTiers);

    const complianceJson = serializeComplianceDocs(complianceDocs);
    const diffPatch = buildCollaboratorDiffPatch(collab, {
      status,
      provinces,
      specialties,
      entityType,
      monthlyCapacity,
      website,
      hasInsurance,
      insuranceExpiryDate,
      insuranceInsurer,
      insurancePolicyNumber,
      taxId,
      fiscalAddress,
      legalRepName,
      legalRepRole,
      legalRepId,
      verificationStatus,
      defaultCommissionPercent: parsedPct,
      defaultFixedFee: parsedFixed,
      customCommissionTiersJson: nextCustomTiersRaw,
      commissionEffectiveDate,
      commissionSpecialties,
      contractAccepted,
      contractAcceptedDate,
      nextFollowUpDate,
      internalNotes,
      complianceJson,
      portalEnabled,
    });

    if (Object.keys(diffPatch).length === 0) {
      setSaveMsg('Sin cambios pendientes.');
      setSaving(false);
      return;
    }

    try {
      await updateAdminCollaborator(collab.id, diffPatch);
      const updatedCollab: CollaboratorRecord = {
        ...collab,
        status,
        provinces: provinces.trim(),
        specialties: specialties.trim(),
        entityType: entityType || undefined,
        monthlyCapacity: monthlyCapacity.trim() || undefined,
        website: website.trim() || undefined,
        hasInsurance,
        insuranceExpiryDate: insuranceExpiryDate || undefined,
        insuranceInsurer: insuranceInsurer.trim() || undefined,
        insurancePolicyNumber: insurancePolicyNumber.trim() || undefined,
        taxId: taxId.trim() || undefined,
        fiscalAddress: fiscalAddress.trim() || undefined,
        legalRepName: legalRepName.trim() || undefined,
        legalRepRole: legalRepRole.trim() || undefined,
        legalRepId: legalRepId.trim() || undefined,
        verificationStatus,
        defaultCommissionPercent: parsedPct !== null ? parsedPct : undefined,
        defaultFixedFee: parsedFixed !== null ? parsedFixed : undefined,
        customCommissionTiersJson: nextCustomTiersRaw || undefined,
        commissionEffectiveDate: commissionEffectiveDate || undefined,
        commissionSpecialties: commissionSpecialties.trim() || undefined,
        contractAccepted,
        contractAcceptedDate: contractAcceptedDate || undefined,
        nextFollowUpDate: nextFollowUpDate || undefined,
        internalNotes,
        complianceJson: serializeComplianceDocs(complianceDocs),
        portalEnabled,
        updatedAt: new Date(),
      };
      onUpdated(updatedCollab);
      setSaveMsg('Cambios guardados.');
      setConfirmDiscard(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('[collab-rule-check]')) {
        setSaveError(`No se pudo guardar (${msg.replace('[collab-rule-check]', '').trim()}).`);
      } else {
        setSaveError('No se pudieron guardar los cambios del colaborador.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSyncPortalAccess = async () => {
    setSyncingPortal(true);
    setSaveError(null);
    setSaveMsg(null);
    try {
      const activeMarco = contracts.find(
        (c) =>
          (c.collaboratorId === collab.id ||
            (c.collaboratorName || '').trim().toLowerCase() ===
              collab.companyName.trim().toLowerCase()) &&
          c.type === 'contrato_marco' &&
          (c.status === 'activo' || c.status === 'firmado_total' || c.status === 'renovado') &&
          getEffectiveContractExpiryState(c) !== 'expired',
      );
      await syncCollaboratorPortalAccess(
        {
          ...collab,
          hasInsurance,
          insuranceExpiryDate: insuranceExpiryDate || undefined,
          verificationStatus,
          complianceJson: serializeComplianceDocs(complianceDocs),
          portalEnabled,
        },
        portalEnabled,
        activeMarco?.status,
      );
      const msg = portalEnabled
        ? 'Acceso al portal del colaborador activado y sincronizado.'
        : 'Acceso al portal desactivado.';
      setSaveMsg(msg);
      onNotify?.(msg);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'No se pudo sincronizar el portal.');
    } finally {
      setSyncingPortal(false);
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
              <span
                className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold ${TRAFFIC_LIGHT_STYLES[complianceSummary.light]}`}
              >
                {complianceSummary.label}
              </span>
              {typeof collab.avgRating === 'number' && collab.avgRating > 0 && (
                <span className="inline-flex items-center gap-1 border border-[#C69A57]/40 bg-[#faf7f1] px-2 py-0.5 text-[10px] font-bold text-[#8a6328]">
                  <Star className="h-3 w-3 fill-[#C69A57] text-[#C69A57]" />
                  {collab.avgRating.toFixed(1)} ({collab.reviewsCount || 1})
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
                Próximo seguimiento
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className={inputClass}
              />
            </div>

            {/* Commercial conditions (hybrid commission) */}
            <div className="sm:col-span-2 space-y-3 border border-[#C69A57]/45 bg-[#faf7f1] p-4">
              <div>
                <p className="text-xs font-bold text-[#14263D]">
                  Condiciones comerciales (comisión híbrida)
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a4218]">
                  Los cambios solo aplican a <strong>nuevas asignaciones</strong>. Las obras ya
                  asignadas conservan sus condiciones históricas congeladas.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Comisión fija habitual (€ / proyecto)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={defaultFixedFee}
                    onChange={(e) => setDefaultFixedFee(e.target.value)}
                    placeholder="Vacío = usar tramo global"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Comisión variable habitual (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={defaultCommissionPercent}
                    onChange={(e) => setDefaultCommissionPercent(e.target.value)}
                    placeholder="Vacío = usar tramo global"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Fecha de vigencia
                  </label>
                  <input
                    type="date"
                    value={commissionEffectiveDate}
                    onChange={(e) => setCommissionEffectiveDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Especialidad aplicable
                  </label>
                  <input
                    type="text"
                    value={commissionSpecialties}
                    onChange={(e) => setCommissionSpecialties(e.target.value)}
                    placeholder="Ej. Todas, o solo integrales y cocinas"
                    maxLength={300}
                    className={inputClass}
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14263D]">
                  <input
                    type="checkbox"
                    checked={contractAccepted}
                    onChange={(e) => setContractAccepted(e.target.checked)}
                    className="h-4 w-4 accent-[#14263D]"
                  />
                  Contrato de condiciones aceptado/firmado
                </label>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Fecha de aceptación del contrato
                  </label>
                  <input
                    type="date"
                    value={contractAcceptedDate}
                    onChange={(e) => setContractAcceptedDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="border-t border-[#C69A57]/30 pt-2.5">
                <button
                  type="button"
                  onClick={() => setShowCustomTiers((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-[#8a6328] hover:underline"
                >
                  {showCustomTiers ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Tramos personalizados para este colaborador ({customTiers.length})
                </button>
                {showCustomTiers && (
                  <div className="mt-2.5 space-y-2">
                    {customTiers.map((tier) => (
                      <div
                        key={tier.id}
                        className="grid grid-cols-12 items-center gap-1.5 bg-white p-2 text-[11px]"
                      >
                        <input
                          type="text"
                          value={tier.label}
                          placeholder="Etiqueta"
                          onChange={(e) =>
                            setCustomTiers((prev) =>
                              prev.map((t) =>
                                t.id === tier.id ? { ...t, label: e.target.value } : t,
                              ),
                            )
                          }
                          className="col-span-3 border border-[#14263D]/20 px-2 py-1 text-[11px]"
                        />
                        <input
                          type="number"
                          min={0}
                          value={tier.minAmount}
                          placeholder="Desde €"
                          onChange={(e) =>
                            setCustomTiers((prev) =>
                              prev.map((t) =>
                                t.id === tier.id
                                  ? { ...t, minAmount: Math.max(0, Number(e.target.value) || 0) }
                                  : t,
                              ),
                            )
                          }
                          className="col-span-2 border border-[#14263D]/20 px-2 py-1 text-[11px] tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          value={tier.maxAmount === null ? '' : tier.maxAmount}
                          placeholder="Hasta €"
                          onChange={(e) =>
                            setCustomTiers((prev) =>
                              prev.map((t) =>
                                t.id === tier.id
                                  ? {
                                      ...t,
                                      maxAmount:
                                        e.target.value.trim() === ''
                                          ? null
                                          : Math.max(0, Number(e.target.value) || 0),
                                    }
                                  : t,
                              ),
                            )
                          }
                          className="col-span-2 border border-[#14263D]/20 px-2 py-1 text-[11px] tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          value={tier.fixedFee}
                          placeholder="Fijo €"
                          onChange={(e) =>
                            setCustomTiers((prev) =>
                              prev.map((t) =>
                                t.id === tier.id
                                  ? { ...t, fixedFee: Math.max(0, Number(e.target.value) || 0) }
                                  : t,
                              ),
                            )
                          }
                          className="col-span-2 border border-[#14263D]/20 px-2 py-1 text-[11px] tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={tier.variablePercent}
                          placeholder="%"
                          onChange={(e) =>
                            setCustomTiers((prev) =>
                              prev.map((t) =>
                                t.id === tier.id
                                  ? {
                                      ...t,
                                      variablePercent: Math.min(
                                        100,
                                        Math.max(0, Number(e.target.value) || 0),
                                      ),
                                    }
                                  : t,
                              ),
                            )
                          }
                          className="col-span-2 border border-[#14263D]/20 px-2 py-1 text-[11px] tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCustomTiers((prev) => prev.filter((t) => t.id !== tier.id))
                          }
                          className="col-span-1 flex h-7 cursor-pointer items-center justify-center border border-[#9b1c1c]/25 text-[#9b1c1c] hover:bg-[#fef2f2]"
                          aria-label={`Eliminar tramo ${tier.label}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setCustomTiers((prev) => [
                          ...prev,
                          {
                            id: createTierId(),
                            label: `Tramo ${prev.length + 1}`,
                            minAmount: 0,
                            maxAmount: null,
                            fixedFee: 125,
                            variablePercent: 6,
                          },
                        ])
                      }
                      className="inline-flex cursor-pointer items-center gap-1 border border-[#8a6328]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8a6328] hover:bg-[#f7eedc]"
                    >
                      <Plus className="h-3 w-3" />
                      Añadir tramo personalizado
                    </button>
                  </div>
                )}
              </div>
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
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Aseguradora RC
                </label>
                <input
                  type="text"
                  value={insuranceInsurer}
                  onChange={(e) => setInsuranceInsurer(e.target.value)}
                  placeholder="Ej. Mapfre, AXA, Allianz..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Nº póliza RC
                </label>
                <input
                  type="text"
                  value={insurancePolicyNumber}
                  onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {/* Datos fiscales y de representación legal */}
            <div className="sm:col-span-2 grid grid-cols-1 gap-3 border border-[#005AA7]/20 bg-[#f4f8fc] p-3 sm:grid-cols-2">
              <p className="sm:col-span-2 text-[11px] font-bold uppercase tracking-wide text-[#005AA7]">
                Datos fiscales y legales (para contratos)
              </p>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  CIF / NIF colaborador
                </label>
                <input
                  type="text"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Estado de verificación
                </label>
                <select
                  value={verificationStatus}
                  onChange={(e) =>
                    setVerificationStatus(
                      e.target.value as 'pendiente' | 'verificado' | 'incompleto' | 'suspendido',
                    )
                  }
                  className={inputClass}
                >
                  <option value="pendiente">Pendiente de revisar</option>
                  <option value="verificado">Verificado</option>
                  <option value="incompleto">Documentación incompleta</option>
                  <option value="suspendido">Suspendido</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Domicilio fiscal
                </label>
                <input
                  type="text"
                  value={fiscalAddress}
                  onChange={(e) => setFiscalAddress(e.target.value)}
                  placeholder="Calle, nº, CP, municipio"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Representante legal
                </label>
                <input
                  type="text"
                  value={legalRepName}
                  onChange={(e) => setLegalRepName(e.target.value)}
                  placeholder={collab.contactName}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Cargo
                </label>
                <input
                  type="text"
                  value={legalRepRole}
                  onChange={(e) => setLegalRepRole(e.target.value)}
                  placeholder="Ej. Administrador / Autónomo"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  DNI/NIE representante (opcional — solo si resulta necesario para el contrato)
                </label>
                <input
                  type="text"
                  value={legalRepId}
                  onChange={(e) => setLegalRepId(e.target.value)}
                  className={`${inputClass} font-mono`}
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

            {/* Mandatory compliance checklist (4 docs + traffic light) */}
            <div className="sm:col-span-2 space-y-3 border border-[#14263D]/15 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
                  Documentación obligatoria (semáforo)
                </p>
                <span
                  className={`border px-2 py-0.5 text-[10px] font-bold ${TRAFFIC_LIGHT_STYLES[complianceSummary.light]}`}
                >
                  {complianceSummary.validCount}/{complianceSummary.requiredCount} ·{' '}
                  {complianceSummary.label}
                </span>
              </div>
              <div className="space-y-2">
                {complianceDocs.map((docItem) => (
                  <div
                    key={docItem.key}
                    className="grid grid-cols-1 gap-2 border border-[#14263D]/10 bg-[#F5F6F7] p-2.5 sm:grid-cols-12 sm:items-center"
                  >
                    <span className="text-[11px] font-semibold text-[#14263D] sm:col-span-4">
                      {COMPLIANCE_DOC_LABELS[docItem.key]}
                    </span>
                    <select
                      value={docItem.status}
                      onChange={(e) =>
                        setComplianceDocs((prev) =>
                          prev.map((d) =>
                            d.key === docItem.key
                              ? { ...d, status: e.target.value as ComplianceDocStatus }
                              : d,
                          ),
                        )
                      }
                      className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-2"
                    >
                      <option value="pendiente">Pendiente</option>
                      <option value="vigente">Vigente</option>
                      <option value="caducado">Caducado</option>
                      <option value="no_aplica">No aplica</option>
                    </select>
                    <input
                      type="date"
                      value={docItem.expiryDate || ''}
                      onChange={(e) =>
                        setComplianceDocs((prev) =>
                          prev.map((d) =>
                            d.key === docItem.key
                              ? { ...d, expiryDate: e.target.value || undefined }
                              : d,
                          ),
                        )
                      }
                      aria-label={`Caducidad ${COMPLIANCE_DOC_LABELS[docItem.key]}`}
                      className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-3"
                    />
                    <input
                      type="text"
                      value={docItem.reference || ''}
                      onChange={(e) =>
                        setComplianceDocs((prev) =>
                          prev.map((d) =>
                            d.key === docItem.key
                              ? { ...d, reference: e.target.value || undefined }
                              : d,
                          ),
                        )
                      }
                      placeholder="Ref. / póliza / enlace"
                      className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-3"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Private Collaborator Portal Access */}
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 border border-[#005AA7]/25 bg-[#f4f8fc] p-3.5 text-xs">
              <div className="space-y-1">
                <label className="flex cursor-pointer items-center gap-2 font-bold text-[#14263D]">
                  <input
                    type="checkbox"
                    checked={portalEnabled}
                    onChange={(e) => setPortalEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[#005AA7]"
                  />
                  Habilitar acceso al Portal de Colaboradores (/portal)
                </label>
                <p className="text-[11px] text-[#5a6470]">
                  Entrará con Google usando el correo <strong>{collab.email}</strong> (solo verá sus
                  obras asignadas sin datos privados del cliente).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(portalUrl);
                      onNotify?.('Enlace del portal copiado.');
                    } catch {
                      setSaveError('No se pudo copiar el enlace.');
                    }
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                >
                  <Copy className="h-3 w-3" />
                  Copiar URL
                </button>
                <button
                  type="button"
                  disabled={syncingPortal}
                  onClick={() => void handleSyncPortalAccess()}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#005AA7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#004885] disabled:opacity-60"
                >
                  {syncingPortal ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  Sincronizar acceso portal
                </button>
              </div>
            </div>
          </div>

          {/* Contractual documentation block */}
          {(() => {
            const linkedContracts = contracts.filter(
              (c) =>
                c.collaboratorId === collab.id ||
                (c.collaboratorName || '').trim().toLowerCase() ===
                  collab.companyName.trim().toLowerCase(),
            );
            const activeMarco = linkedContracts.find(
              (c) =>
                c.type === 'contrato_marco' &&
                (c.status === 'activo' || c.status === 'firmado_total' || c.status === 'renovado') &&
                getEffectiveContractExpiryState(c) !== 'expired',
            );
            return (
              <section className="border border-[#14263D]/12">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#14263D]">
                    <span>Documentación contractual ({linkedContracts.length})</span>
                    {activeMarco ? (
                      <span className="border border-[#15803d]/35 bg-[#e9f8ee] px-1.5 py-0.5 text-[10px] font-semibold text-[#15803d]">
                        Marco vigente
                      </span>
                    ) : (
                      <span className="border border-[#9b1c1c]/30 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                        Sin contrato marco vigente
                      </span>
                    )}
                  </div>
                  {onGenerateContract && (
                    <button
                      type="button"
                      onClick={() => onGenerateContract(collab)}
                      className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                    >
                      <Plus className="h-3 w-3" />
                      Generar contrato marco
                    </button>
                  )}
                </div>
                {linkedContracts.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-[#5a6470]">
                    No hay contratos marco ni acuerdos por proyecto registrados para este
                    colaborador.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#14263D]/10">
                    {linkedContracts.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => onOpenContract?.(c)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-xs hover:bg-[#F5F6F7]"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-[#005AA7]">
                              {c.contractNumber}
                            </span>{' '}
                            <span className="font-semibold text-[#14263D]">
                              {CONTRACT_TYPE_SHORT_LABELS[c.type]}
                            </span>
                            {c.validUntil && (
                              <span className="ml-2 text-[10px] text-[#5a6470]">
                                Hasta {formatDateEsShort(c.validUntil)}
                              </span>
                            )}
                          </div>
                          <span
                            className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-semibold ${CONTRACT_STATUS_STYLES[c.status]}`}
                          >
                            {CONTRACT_STATUS_LABELS[c.status]}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })()}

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
