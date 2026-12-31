import {
  AlertTriangle,
  Download,
  FileText,
  Loader2,
  Save,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  createAdminContract,
  generateNextContractNumber,
} from '../../services/contractsStore';
import { getTodayMadridIso, type LeadRecord } from '../../services/leadsStore';
import { resolveSuggestedTerms } from '../../utils/commissions';
import { downloadContractPdf } from '../../utils/contractPdf';
import {
  addMonthsToIsoDate,
  buildTemplateVariables,
  CONTRACT_LOGO_URL,
  CONTRACT_TYPE_LABELS,
  CONTRACT_TYPE_OPTIONS,
  type ContractCommercialSnapshot,
  type ContractRecord,
  type ContractTemplateRecord,
  type ContractType,
  DEFAULT_TEMPLATES_SEED,
  formatCommissionScheduleText,
  renderContractText,
} from '../../utils/contractTemplates';
import { useSiteConfig } from '../SiteConfigProvider';
import { getClientGroupKey } from './adminUtils';

interface ContractGeneratorModalProps {
  existingContracts: ContractRecord[];
  templates: ContractTemplateRecord[];
  collaborators: CollaboratorRecord[];
  leads: LeadRecord[];
  adminEmail: string;
  initialType?: ContractType;
  initialCollaboratorId?: string;
  initialLeadId?: string;
  onCreated: (contractId: string, contractNumber: string) => void;
  onClose: () => void;
}

export function ContractGeneratorModal({
  existingContracts,
  templates,
  collaborators,
  leads,
  adminEmail,
  initialType = 'contrato_marco',
  initialCollaboratorId = '',
  initialLeadId = '',
  onCreated,
  onClose,
}: ContractGeneratorModalProps) {
  const { config: siteConfig } = useSiteConfig();
  const todayIso = useMemo(() => getTodayMadridIso(), []);

  const [docType, setDocType] = useState<ContractType>(initialType);
  const [collaboratorId, setCollaboratorId] = useState(initialCollaboratorId);
  const [leadId, setLeadId] = useState(initialLeadId);
  const [issueDate, setIssueDate] = useState(todayIso);
  const [validFrom, setValidFrom] = useState(todayIso);
  const [validUntil, setValidUntil] = useState(() => addMonthsToIsoDate(todayIso, 12));
  const [autoRenew, setAutoRenew] = useState(true);
  const [particularClauses, setParticularClauses] = useState('');
  const [notes, setNotes] = useState('');
  const [titleValue, setTitleValue] = useState('');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [saveAsStatus, setSaveAsStatus] = useState<'borrador' | 'pendiente_revision'>(
    'pendiente_revision',
  );
  const [downloadAfterSave, setDownloadAfterSave] = useState(false);

  // Manual fallbacks when collab/lead data is missing
  const [overrideCollabTaxId, setOverrideCollabTaxId] = useState('');
  const [overrideCollabAddress, setOverrideCollabAddress] = useState('');
  const [overrideStartDate, setOverrideStartDate] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Combine saved templates with seed fallback so generator always works immediately
  const availableTemplates = useMemo(() => {
    const matching = templates.filter((t) => t.type === docType && t.active);
    if (matching.length > 0) return matching;
    const seeds = DEFAULT_TEMPLATES_SEED.filter((s) => s.type === docType).map((s, idx) => ({
      ...s,
      id: `seed-${s.type}-${idx}`,
      createdAt: null,
      updatedAt: null,
    }));
    return seeds;
  }, [templates, docType]);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [useUpdatedMarcoSchedule, setUseUpdatedMarcoSchedule] = useState(false);
  const activeTemplate = useMemo(() => {
    return (
      availableTemplates.find((t) => t.id === selectedTemplateId) || availableTemplates[0] || null
    );
  }, [availableTemplates, selectedTemplateId]);

  const isOutdatedMarcoTemplate = useMemo(() => {
    if (docType !== 'contrato_marco' || !activeTemplate) return false;
    return (
      !activeTemplate.body.includes('{{tabla_comisiones}}') &&
      (activeTemplate.body.includes('{{comision_fija}}') ||
        activeTemplate.body.includes('{{comision_variable}}'))
    );
  }, [docType, activeTemplate]);

  const latestMarcoSeedBody = useMemo(
    () => DEFAULT_TEMPLATES_SEED.find((s) => s.type === 'contrato_marco')?.body || '',
    [],
  );

  const [selectedOptionalIds, setSelectedOptionalIds] = useState<string[]>([]);
  useEffect(() => {
    if (!activeTemplate) {
      setSelectedOptionalIds([]);
      return;
    }
    setSelectedOptionalIds(
      activeTemplate.optionalClauses.filter((c) => c.defaultEnabled).map((c) => c.id),
    );
  }, [activeTemplate?.id]);

  // When selecting a lead, auto-link its collaborator if empty
  const selectedLead = useMemo(() => leads.find((l) => l.id === leadId), [leads, leadId]);
  useEffect(() => {
    if (selectedLead?.collaboratorId && !collaboratorId) {
      setCollaboratorId(selectedLead.collaboratorId);
    }
  }, [selectedLead, collaboratorId]);

  const selectedCollab = useMemo(
    () => collaborators.find((c) => c.id === collaboratorId),
    [collaborators, collaboratorId],
  );

  const nextContractNumber = useMemo(
    () => generateNextContractNumber(existingContracts),
    [existingContracts],
  );

  const autoTitle = useMemo(() => {
    const contractName = activeTemplate?.name?.trim() || CONTRACT_TYPE_LABELS[docType];
    const isClientDoc = docType === 'condiciones_cliente' || docType === 'plantilla_ejecucion';
    const partyName = isClientDoc
      ? (selectedLead?.name?.trim() || selectedCollab?.companyName?.trim() || '')
      : (selectedCollab?.companyName?.trim() ||
          selectedLead?.collaboratorName?.trim() ||
          selectedLead?.name?.trim() ||
          '');
    return partyName ? `${contractName} - ${partyName}` : contractName;
  }, [activeTemplate?.name, docType, selectedLead, selectedCollab]);

  useEffect(() => {
    if (!titleManuallyEdited) {
      setTitleValue(autoTitle);
    }
  }, [autoTitle, titleManuallyEdited]);

  const effectiveTitle = (titleValue.trim() || autoTitle).slice(0, 200);

  const vars = useMemo(() => {
    const overrides: Partial<Record<string, string>> = {};
    if (overrideCollabTaxId.trim()) overrides.colab_cif = overrideCollabTaxId.trim();
    if (overrideCollabAddress.trim()) overrides.colab_domicilio = overrideCollabAddress.trim();
    if (overrideStartDate.trim()) overrides.fecha_inicio_obra = overrideStartDate.trim();
    if (particularClauses.trim()) {
      overrides.clausulas_particulares = particularClauses.trim();
    }
    return buildTemplateVariables({
      siteConfig,
      contractNumber: nextContractNumber,
      issueDate,
      validFrom,
      validUntil,
      collab: selectedCollab,
      lead: selectedLead,
      overrides,
    });
  }, [
    siteConfig,
    nextContractNumber,
    issueDate,
    validFrom,
    validUntil,
    selectedCollab,
    selectedLead,
    overrideCollabTaxId,
    overrideCollabAddress,
    overrideStartDate,
    particularClauses,
  ]);

  const effectiveTemplateBody = useMemo(() => {
    if (!activeTemplate) return '';
    if (isOutdatedMarcoTemplate && useUpdatedMarcoSchedule && latestMarcoSeedBody) {
      return latestMarcoSeedBody;
    }
    return activeTemplate.body;
  }, [activeTemplate, isOutdatedMarcoTemplate, useUpdatedMarcoSchedule, latestMarcoSeedBody]);

  const renderedPreview = useMemo(() => {
    if (!activeTemplate) return '';
    return renderContractText(
      effectiveTemplateBody,
      vars,
      activeTemplate.optionalClauses,
      selectedOptionalIds,
    )
      .split(/\n/)
      .filter((l) => !/^AVISO(\s+IMPORTANTE)?:\s*Borrador de trabajo/i.test(l.trim()))
      .join('\n');
  }, [activeTemplate, effectiveTemplateBody, vars, selectedOptionalIds]);

  const toggleOptionalClause = (clauseId: string) => {
    setSelectedOptionalIds((prev) =>
      prev.includes(clauseId) ? prev.filter((id) => id !== clauseId) : [...prev, clauseId],
    );
  };

  const handleCreate = async () => {
    setError(null);
    if (!activeTemplate) {
      setError('Selecciona una plantilla válida.');
      return;
    }
    if (
      (docType === 'contrato_marco' || docType === 'acuerdo_proyecto') &&
      !selectedCollab &&
      !selectedLead?.collaboratorName
    ) {
      setError('Selecciona un colaborador para generar este documento.');
      return;
    }
    if (
      (docType === 'acuerdo_proyecto' || docType === 'condiciones_cliente') &&
      !selectedLead
    ) {
      setError('Selecciona la solicitud/proyecto RF-AAAA-NNNN vinculado.');
      return;
    }

    setSaving(true);
    try {
      const isFrameworkWithoutLead = docType === 'contrato_marco' && !selectedLead;
      const suggested = resolveSuggestedTerms(
        selectedLead?.quoteAmount ?? 0,
        siteConfig.commissionConfig,
        selectedCollab,
      );
      const snapshot: ContractCommercialSnapshot = {
        contractType: docType,
        templateCode: activeTemplate.code,
        templateVersion: activeTemplate.version,
        brandName: siteConfig.brandName,
        legalOwnerName: siteConfig.legalOwnerName,
        legalOwnerId: siteConfig.legalOwnerId,
        collaboratorName: selectedCollab?.companyName || selectedLead?.collaboratorName,
        collaboratorTaxId: overrideCollabTaxId.trim() || selectedCollab?.taxId,
        clientName: selectedLead?.name,
        leadReference: selectedLead?.referenceId,
        projectService: selectedLead?.serviceType,
        projectLocation: selectedLead?.location,
        initialQuote: selectedLead?.quoteAmount,
        acceptedQuote: selectedLead?.quoteAmount,
        acceptedQuoteDate: selectedLead?.acceptedQuoteDate,
        ...(isFrameworkWithoutLead
          ? {
              commissionTierLabel: 'Tabla de tramos vigente (se cierra por proyecto)',
              commissionScheduleText: formatCommissionScheduleText(
                siteConfig.commissionConfig,
                selectedCollab,
              ).slice(0, 900),
            }
          : {
              fixedFee: selectedLead?.commissionFixedAmount ?? suggested.fixedFee,
              variablePercent: selectedLead?.commissionPercent ?? suggested.variablePercent,
              commissionTierLabel: selectedLead?.commissionTierLabel || suggested.tierLabel,
            }),
        taxableBaseRule:
          'Base imponible neta (sin IVA de la reforma) efectivamente cobrada por el colaborador',
        protectionMonths: 12,
        capturedAt: new Date().toISOString(),
      };

      const res = await createAdminContract({
        contractNumber: nextContractNumber,
        title: effectiveTitle,
        type: docType,
        status: saveAsStatus,
        templateId: activeTemplate.id.startsWith('seed-') ? undefined : activeTemplate.id,
        templateCode: activeTemplate.code,
        templateVersion: activeTemplate.version,
        requiresLegalReview: activeTemplate.requiresLegalReview,
        collaboratorId: selectedCollab?.id,
        collaboratorName: selectedCollab?.companyName || selectedLead?.collaboratorName,
        leadId: selectedLead?.id,
        leadReference: selectedLead?.referenceId,
        clientGroupKey: selectedLead ? getClientGroupKey(selectedLead) : undefined,
        clientName: selectedLead?.name,
        clientEmail: selectedLead?.email,
        clientPhone: selectedLead?.phone,
        issueDate,
        validFrom: docType === 'contrato_marco' ? validFrom : undefined,
        validUntil: docType === 'contrato_marco' ? validUntil : undefined,
        autoRenew: docType === 'contrato_marco' ? autoRenew : false,
        renderedContent: renderedPreview,
        particularClauses: particularClauses.trim() || undefined,
        selectedOptionalClauseIds: selectedOptionalIds,
        commercialSnapshotJson: JSON.stringify(snapshot),
        notes: notes.trim() || undefined,
        createdBy: adminEmail,
      });

      if (downloadAfterSave) {
        await downloadContractPdf(
          {
            id: res.id,
            contractNumber: nextContractNumber,
            title: effectiveTitle,
            type: docType,
            status: saveAsStatus,
            templateCode: activeTemplate.code,
            templateVersion: activeTemplate.version,
            requiresLegalReview: activeTemplate.requiresLegalReview,
            collaboratorId: selectedCollab?.id,
            collaboratorName: selectedCollab?.companyName || selectedLead?.collaboratorName,
            leadId: selectedLead?.id,
            leadReference: selectedLead?.referenceId,
            clientName: selectedLead?.name,
            issueDate,
            validFrom: docType === 'contrato_marco' ? validFrom : undefined,
            validUntil: docType === 'contrato_marco' ? validUntil : undefined,
            autoRenew: docType === 'contrato_marco' ? autoRenew : false,
            renderedContent: renderedPreview,
            selectedOptionalClauseIds: selectedOptionalIds,
            contentHash: res.contentHash,
            commercialSnapshotJson: JSON.stringify(snapshot),
            signaturesJson: '[]',
            auditLogJson: '[]',
            createdBy: adminEmail,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          siteConfig.brandName,
          CONTRACT_LOGO_URL,
        );
      }

      onCreated(res.id, nextContractNumber);
    } catch {
      setError('No se pudo guardar el contrato. Revisa los datos e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Generador de contratos y documentos"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-6xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="h-4 w-4 text-[#005AA7]" />
              <h2 className="text-base font-bold text-[#14263D]">
                Generador de documentos contractuales
              </h2>
              <span className="border border-[#005AA7]/30 bg-[#e6f0fa] px-2 py-0.5 font-mono text-[11px] font-bold text-[#005AA7]">
                {nextContractNumber}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              Autorrelleno desde la configuración legal de {siteConfig.brandName}, el colaborador y
              la solicitud seleccionada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar generador"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-0 overflow-hidden lg:grid-cols-12">
          {/* Left form */}
          <div className="space-y-4 overflow-y-auto border-b border-[#14263D]/10 p-5 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                1. Tipo de documento *
              </label>
              <select
                value={docType}
                onChange={(e) => {
                  setDocType(e.target.value as ContractType);
                  setSelectedTemplateId('');
                }}
                className={inputClass}
              >
                {CONTRACT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {CONTRACT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                2. Plantilla y versión
              </label>
              <select
                value={activeTemplate?.id || ''}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className={inputClass}
              >
                {availableTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (v{t.version})
                  </option>
                ))}
              </select>
              {isOutdatedMarcoTemplate && (
                <div className="mt-2 space-y-1.5 border border-[#005AA7]/35 bg-[#eef5fb] p-2.5 text-[11px] text-[#14263D]">
                  <p>
                    Tu plantilla guardada en Firestore todavía muestra un único fijo/porcentaje en
                    vez de la tabla completa de tramos.
                  </p>
                  <button
                    type="button"
                    onClick={() => setUseUpdatedMarcoSchedule((v) => !v)}
                    className="cursor-pointer bg-[#005AA7] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#00488a]"
                  >
                    {useUpdatedMarcoSchedule
                      ? 'Volver a plantilla guardada'
                      : 'Usar texto con tabla de tramos'}
                  </button>
                </div>
              )}
              {activeTemplate?.requiresLegalReview && (
                <div className="mt-2 flex items-start gap-2 border border-[#C69A57]/50 bg-[#faf7f1] p-2.5 text-[11px] text-[#5a4218]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a6328]" />
                  <span>
                    {(activeTemplate.legalWarning || '').replace(
                      /^BORRADOR SUJETO A REVISIÓN JURÍDICA\.?\s*/i,
                      '',
                    ) || 'Verifica las cláusulas e identificaciones antes de enviar el contrato.'}
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  3. Colaborador {docType === 'contrato_marco' || docType === 'acuerdo_proyecto' ? '*' : '(opcional)'}
                </label>
                <select
                  value={collaboratorId}
                  onChange={(e) => setCollaboratorId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Selecciona colaborador...</option>
                  {collaborators.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} ({c.contactName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  4. Solicitud / proyecto vinculado{' '}
                  {docType === 'acuerdo_proyecto' || docType === 'condiciones_cliente'
                    ? '*'
                    : '(opcional)'}
                </label>
                <select
                  value={leadId}
                  onChange={(e) => setLeadId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Sin proyecto específico</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.referenceId} · {l.name} ({l.serviceType})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#14263D]">
                  Título del expediente
                </label>
                {titleManuallyEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleManuallyEdited(false);
                      setTitleValue(autoTitle);
                    }}
                    className="cursor-pointer text-[10px] font-semibold text-[#005AA7] hover:underline"
                  >
                    Restablecer automático
                  </button>
                )}
              </div>
              <input
                type="text"
                value={titleValue}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitleValue(next);
                  setTitleManuallyEdited(next.trim().length > 0 && next !== autoTitle);
                }}
                placeholder={autoTitle}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Fecha emisión
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              {docType === 'contrato_marco' && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Vigencia desde
                    </label>
                    <input
                      type="date"
                      value={validFrom}
                      onChange={(e) => setValidFrom(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Vigencia hasta
                    </label>
                    <input
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </>
              )}
            </div>

            {docType === 'contrato_marco' && (
              <label className="flex cursor-pointer items-center gap-2 border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-xs font-semibold text-[#14263D]">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="h-4 w-4 accent-[#14263D]"
                />
                Recordar renovación anual antes del vencimiento
              </label>
            )}

            {/* Quick missing-field overrides */}
            <div className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6470]">
                Completar datos pendientes (solo para este documento)
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={overrideCollabTaxId}
                  onChange={(e) => setOverrideCollabTaxId(e.target.value)}
                  placeholder={selectedCollab?.taxId || 'CIF/NIF colaborador'}
                  className={inputClass}
                />
                <input
                  type="text"
                  value={overrideStartDate}
                  onChange={(e) => setOverrideStartDate(e.target.value)}
                  placeholder="Inicio obra est. (ej. 15/02/2027)"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={overrideCollabAddress}
                  onChange={(e) => setOverrideCollabAddress(e.target.value)}
                  placeholder={selectedCollab?.fiscalAddress || 'Domicilio fiscal colaborador'}
                  className={`${inputClass} sm:col-span-2`}
                />
              </div>
            </div>

            {/* Optional clauses */}
            {activeTemplate && activeTemplate.optionalClauses.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#14263D]">Cláusulas opcionales</p>
                {activeTemplate.optionalClauses.map((clause) => (
                  <label
                    key={clause.id}
                    className="flex cursor-pointer items-start gap-2 border border-[#14263D]/12 bg-white p-2.5 text-xs hover:bg-[#F5F6F7]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedOptionalIds.includes(clause.id)}
                      onChange={() => toggleOptionalClause(clause.id)}
                      className="mt-0.5 h-4 w-4 accent-[#005AA7]"
                    />
                    <div>
                      <p className="font-semibold text-[#14263D]">{clause.title}</p>
                      <p className="mt-0.5 text-[11px] text-[#5a6470]">{clause.text}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Condiciones particulares / modificaciones autorizadas
              </label>
              <textarea
                rows={3}
                value={particularClauses}
                onChange={(e) => setParticularClauses(e.target.value)}
                placeholder="Añade acuerdos específicos, excepciones o hitos pactados..."
                className={`${inputClass} resize-y`}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Notas internas (no aparecen en el PDF)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${inputClass} resize-y`}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Estado inicial al guardar
                </label>
                <select
                  value={saveAsStatus}
                  onChange={(e) =>
                    setSaveAsStatus(e.target.value as 'borrador' | 'pendiente_revision')
                  }
                  className={inputClass}
                >
                  <option value="borrador">En preparación</option>
                  <option value="pendiente_revision">Pendiente de revisión</option>
                </select>
              </div>
              <label className="flex cursor-pointer items-center gap-2 self-end border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-xs font-semibold text-[#14263D]">
                <input
                  type="checkbox"
                  checked={downloadAfterSave}
                  onChange={(e) => setDownloadAfterSave(e.target.checked)}
                  className="h-4 w-4 accent-[#005AA7]"
                />
                Descargar PDF al guardar
              </label>
            </div>

            {error && <p className="text-xs font-semibold text-[#9b1c1c]">{error}</p>}
          </div>

          {/* Right live preview */}
          <div className="flex flex-col overflow-hidden bg-[#F5F6F7] lg:col-span-7">
            <div className="flex items-center justify-between border-b border-[#14263D]/10 bg-white px-5 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                Vista previa del documento
              </span>
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="cursor-pointer text-xs font-semibold text-[#005AA7] hover:underline"
              >
                {showPreview ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {showPreview && (
              <div className="flex-1 overflow-y-auto p-5">
                <div className="mx-auto max-w-2xl overflow-hidden border border-[#14263D]/15 bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-4 border-b-2 border-[#C69A57] bg-[#14263D] px-6 py-4 text-white">
                    <div className="flex items-center gap-3.5">
                      <img
                        src={CONTRACT_LOGO_URL}
                        alt={siteConfig.brandName}
                        className="h-11 w-auto shrink-0 object-contain"
                      />
                      <div>
                        <p className="text-sm font-bold tracking-wide">{siteConfig.brandName.toUpperCase()}</p>
                        <p className="text-[11px] uppercase tracking-wide text-white/75">
                          {CONTRACT_TYPE_LABELS[docType]}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono text-[11px] text-white/80">
                      <p className="font-bold text-white">{nextContractNumber}</p>
                      <p>v{activeTemplate?.version || '1.0'}</p>
                    </div>
                  </div>
                  <div className="p-6">
                    <p className="mb-3 border-b border-[#14263D]/10 pb-2 text-xs font-bold text-[#14263D]">
                      {effectiveTitle}
                    </p>
                    <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[#222222]">
                      {renderedPreview}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <p className="text-[11px] text-[#5a6470]">
            Al guardar se genera una copia inalterable inicial y su huella SHA-256. No se marca
            como firmado ni activo hasta registrar evidencia documental.
          </p>
          <div className="flex items-center gap-2">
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
              onClick={() => void handleCreate()}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : downloadAfterSave ? (
                <Download className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Guardar documento
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
