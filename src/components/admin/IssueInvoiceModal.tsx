import { CheckCircle2, FileText, Loader2, Plus, Receipt, Save, Search, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  type InvoiceLineItem,
  type InvoiceRecord,
  type InvoiceSeries,
  issueInvoiceAtomic,
  type RectificationType,
  saveDraftInvoice,
} from '../../services/invoicesStore';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import { getTodayMadridIso, type LeadRecord } from '../../services/leadsStore';
import {
  COMMISSION_PAYMENT_METHOD_OPTIONS,
  type CommissionPaymentMethod,
} from '../../utils/commissions';
import { parseWorkMilestones } from '../../utils/compliance';
import { useSiteConfig } from '../SiteConfigProvider';
import { formatEur } from './adminUtils';

interface IssueInvoiceModalProps {
  series: InvoiceSeries;
  prefillLead?: LeadRecord;
  prefillCollab?: CollaboratorRecord;
  prefillAmount?: number;
  prefillConcept?: string;
  rectifyInvoice?: InvoiceRecord;
  draftInvoice?: InvoiceRecord;
  collaborators?: CollaboratorRecord[];
  leads?: LeadRecord[];
  defaultVatRate: number;
  defaultIrpfRate?: number;
  defaultDueDays: number;
  adminEmail: string;
  onIssued: (invoice: InvoiceRecord) => void;
  onClose: () => void;
}

export function IssueInvoiceModal({
  series,
  prefillLead,
  prefillCollab,
  prefillAmount,
  prefillConcept,
  rectifyInvoice,
  draftInvoice,
  collaborators = [],
  leads = [],
  defaultVatRate,
  defaultIrpfRate = 0,
  defaultDueDays,
  adminEmail,
  onIssued,
  onClose,
}: IssueInvoiceModalProps) {
  const { config } = useSiteConfig();
  const isRect = series === 'rectificativa';
  const today = getTodayMadridIso();
  const defaultDue = new Date(Date.now() + defaultDueDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const [issueDate, setIssueDate] = useState(draftInvoice?.issueDate || today);
  const [operationDate, setOperationDate] = useState(
    draftInvoice?.operationDate || rectifyInvoice?.operationDate || prefillLead?.acceptedQuoteDate || today,
  );
  const [dueDate, setDueDate] = useState(draftInvoice?.dueDate || defaultDue);
  const [paymentMethod, setPaymentMethod] = useState<CommissionPaymentMethod>(
    draftInvoice?.paymentMethod ||
      rectifyInvoice?.paymentMethod ||
      prefillLead?.commissionPaymentMethod ||
      'transferencia',
  );
  const [vatRate, setVatRate] = useState(
    draftInvoice?.vatRate ?? rectifyInvoice?.vatRate ?? defaultVatRate,
  );
  const initialIrpf = draftInvoice?.irpfRate ?? rectifyInvoice?.irpfRate ?? defaultIrpfRate ?? 0;
  const [irpfRate, setIrpfRate] = useState(initialIrpf);
  const [irpfPreset, setIrpfPreset] = useState<'0' | '7' | '15' | 'custom'>(() => {
    if (initialIrpf === 0) return '0';
    if (initialIrpf === 7) return '7';
    if (initialIrpf === 15) return '15';
    return 'custom';
  });

  const [selectedCollabId, setSelectedCollabId] = useState(
    draftInvoice?.collaboratorId || rectifyInvoice?.collaboratorId || prefillCollab?.id || '',
  );
  const [selectedCollabName, setSelectedCollabName] = useState(
    draftInvoice?.collaboratorName ||
      rectifyInvoice?.collaboratorName ||
      prefillCollab?.companyName ||
      '',
  );
  const [collabQuery, setCollabQuery] = useState('');
  const [collabDropdownOpen, setCollabDropdownOpen] = useState(false);

  const [selectedLeadId, setSelectedLeadId] = useState(
    draftInvoice?.leadId || rectifyInvoice?.leadId || prefillLead?.id || '',
  );
  const [showAllLeads, setShowAllLeads] = useState(false);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState('');

  const [recipientName, setRecipientName] = useState(
    draftInvoice?.recipient.name ||
      rectifyInvoice?.recipient.name ||
      prefillCollab?.companyName ||
      prefillLead?.collaboratorName ||
      '',
  );
  const [recipientTaxId, setRecipientTaxId] = useState(
    draftInvoice?.recipient.taxId || rectifyInvoice?.recipient.taxId || prefillCollab?.taxId || '',
  );
  const [recipientAddress, setRecipientAddress] = useState(
    draftInvoice?.recipient.address ||
      rectifyInvoice?.recipient.address ||
      prefillCollab?.fiscalAddress ||
      '',
  );
  const [recipientEmail, setRecipientEmail] = useState(
    draftInvoice?.recipient.email || rectifyInvoice?.recipient.email || prefillCollab?.email || '',
  );
  const [rectificationType, setRectificationType] = useState<RectificationType>(
    draftInvoice?.rectificationType || 'total',
  );
  const [rectificationReason, setRectificationReason] = useState(
    draftInvoice?.rectificationReason || '',
  );
  const [notes, setNotes] = useState(draftInvoice?.notes || '');

  const filteredCollaborators = useMemo(() => {
    const q = collabQuery.trim().toLowerCase();
    const list = collaborators.filter((c) => {
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        (c.taxId || '').toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 8);
  }, [collaborators, collabQuery]);

  const selectedLead = useMemo(
    () =>
      (prefillLead && prefillLead.id === selectedLeadId ? prefillLead : undefined) ||
      leads.find((l) => l.id === selectedLeadId),
    [leads, prefillLead, selectedLeadId],
  );

  const availableLeads = useMemo(() => {
    const base = showAllLeads || !selectedCollabId
      ? leads
      : leads.filter(
          (l) =>
            l.collaboratorId === selectedCollabId ||
            (selectedCollabName &&
              (l.collaboratorName || '').trim().toLowerCase() ===
                selectedCollabName.trim().toLowerCase()),
        );
    const list = base.length > 0 ? base : leads;
    if (prefillLead && !list.some((l) => l.id === prefillLead.id)) {
      return [prefillLead, ...list];
    }
    return list;
  }, [leads, showAllLeads, selectedCollabId, selectedCollabName, prefillLead]);

  const leadMilestones = useMemo(
    () => parseWorkMilestones(selectedLead?.milestonesJson),
    [selectedLead?.milestonesJson],
  );

  const selectedMilestone = useMemo(
    () => leadMilestones.find((m) => m.id === selectedMilestoneId),
    [leadMilestones, selectedMilestoneId],
  );

  const handlePickCollaborator = (c: CollaboratorRecord) => {
    setSelectedCollabId(c.id);
    setSelectedCollabName(c.companyName);
    setRecipientName(c.companyName);
    setRecipientTaxId(c.taxId || '');
    setRecipientAddress(c.fiscalAddress || '');
    setRecipientEmail(c.email || '');
    setCollabQuery('');
    setCollabDropdownOpen(false);
    setShowAllLeads(false);
  };

  const handleUseMilestoneInConcept = () => {
    if (!selectedMilestone || !selectedLead) return;
    const msText = `Comisión · ${selectedLead.referenceId} · Hito: ${selectedMilestone.phase} — ${selectedMilestone.title}`;
    setItems((prev) =>
      prev.length > 0
        ? prev.map((it, idx) => (idx === 0 ? { ...it, concept: msText } : it))
        : [{ concept: msText, qty: 1, unitPrice: 0, total: 0 }],
    );
  };

  const [items, setItems] = useState<InvoiceLineItem[]>(() => {
    if (draftInvoice && draftInvoice.items.length > 0) {
      return draftInvoice.items.map((it) => ({
        concept: it.concept,
        qty: it.qty,
        unitPrice: Math.abs(it.unitPrice),
        total: Math.abs(it.total),
      }));
    }
    if (rectifyInvoice) {
      return rectifyInvoice.items.map((it) => ({
        concept: `Rectificación: ${it.concept}`,
        qty: it.qty,
        unitPrice: Math.abs(it.unitPrice),
        total: Math.abs(it.total),
      }));
    }
    const amt = typeof prefillAmount === 'number' && prefillAmount > 0 ? prefillAmount : 0;
    return [
      {
        concept:
          prefillConcept ||
          `Comisión de intermediación comercial${
            prefillLead ? ` · Exp. ${prefillLead.referenceId} (${prefillLead.serviceType})` : ''
          }`,
        qty: 1,
        unitPrice: amt,
        total: amt,
      },
    ];
  });

  const [saving, setSaving] = useState(false);
  const [savingMode, setSavingMode] = useState<'issue' | 'draft' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rawBase = Math.round(items.reduce((s, it) => s + (Number(it.total) || 0), 0) * 100) / 100;
  const signedBase = isRect ? -Math.abs(rawBase) : rawBase;
  const vatAmount = Math.round(signedBase * (vatRate / 100) * 100) / 100;
  const irpfAmount = Math.round(signedBase * (irpfRate / 100) * 100) / 100;
  const totalAmount = Math.round((signedBase + vatAmount - irpfAmount) * 100) / 100;

  const updateItem = (idx: number, patch: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.total = Math.round((Number(next.qty) || 0) * (Number(next.unitPrice) || 0) * 100) / 100;
        return next;
      }),
    );
  };

  const validateAndBuildInput = () => {
    if (!recipientName.trim()) {
      setError('Indica el nombre o razón social del destinatario.');
      return null;
    }
    if (items.length === 0 || items.every((i) => !i.concept.trim() || i.unitPrice <= 0)) {
      setError('Añade al menos un concepto con importe positivo.');
      return null;
    }
    if (isRect && rectificationReason.trim().length < 5) {
      setError('Indica el motivo legal de la factura rectificativa.');
      return null;
    }
    const milestoneNote = selectedMilestone
      ? `Hito asociado: ${selectedMilestone.phase} · ${selectedMilestone.title}${
          selectedMilestone.date ? ` (${selectedMilestone.date})` : ''
        }`
      : '';
    const mergedNotes = [notes.trim(), milestoneNote]
      .filter((p, i, arr) => Boolean(p) && (i === 0 || !arr[0].includes(p)))
      .join('\n')
      .slice(0, 2000);

    return {
      series,
      issueDate,
      operationDate,
      dueDate: dueDate || undefined,
      leadId:
        selectedLead?.id ||
        selectedLeadId ||
        draftInvoice?.leadId ||
        rectifyInvoice?.leadId ||
        prefillLead?.id,
      leadReference:
        selectedLead?.referenceId ||
        draftInvoice?.leadReference ||
        rectifyInvoice?.leadReference ||
        prefillLead?.referenceId,
      collaboratorId:
        selectedCollabId ||
        draftInvoice?.collaboratorId ||
        rectifyInvoice?.collaboratorId ||
        prefillCollab?.id,
      collaboratorName:
        selectedCollabName ||
        draftInvoice?.collaboratorName ||
        rectifyInvoice?.collaboratorName ||
        prefillCollab?.companyName ||
        recipientName.trim(),
      paymentMethod,
      issuer: {
        name: config.legalOwnerName || config.brandName,
        taxId: config.legalOwnerId || undefined,
        address: config.legalFiscalAddress || config.legalOwnerAddress || undefined,
        city: config.legalOwnerCity || undefined,
        email: config.legalBillingEmail || config.contactEmail || undefined,
        registryData: config.legalRegistryData || undefined,
      },
      recipient: {
        name: recipientName.trim(),
        taxId: recipientTaxId.trim() || undefined,
        address: recipientAddress.trim() || undefined,
        email: recipientEmail.trim() || undefined,
      },
      items: items.filter((i) => i.concept.trim().length > 0),
      vatRate,
      irpfRate,
      rectifiedInvoiceId: draftInvoice?.rectifiedInvoiceId || rectifyInvoice?.id,
      rectifiedInvoiceNumber:
        draftInvoice?.rectifiedInvoiceNumber || rectifyInvoice?.invoiceNumber,
      rectificationReason: isRect ? rectificationReason.trim() : undefined,
      rectificationType: isRect ? rectificationType : undefined,
      notes: mergedNotes || undefined,
      createdBy: adminEmail || 'admin',
      draftInvoiceId: draftInvoice?.id,
    };
  };

  const handleSave = async (mode: 'issue' | 'draft') => {
    setError(null);
    const input = validateAndBuildInput();
    if (!input) return;

    setSaving(true);
    setSavingMode(mode);
    try {
      const saved =
        mode === 'draft' ? await saveDraftInvoice(input) : await issueInvoiceAtomic(input);
      onIssued(saved);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? `No se pudo ${mode === 'draft' ? 'guardar el borrador' : 'emitir la factura'}: ${err.message}`
          : 'No se pudo completar la operación. Verifica permisos de facturación y conexión.',
      );
    } finally {
      setSaving(false);
      setSavingMode(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSave('issue');
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isRect ? 'Emitir factura rectificativa' : 'Emitir factura oficial'}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            {isRect ? (
              <FileText className="h-5 w-5 text-[#9b1c1c]" />
            ) : (
              <Receipt className="h-5 w-5 text-[#005AA7]" />
            )}
            <div>
              <h2 className="text-base font-bold text-[#14263D]">
                {draftInvoice
                  ? `Editar / emitir borrador (${draftInvoice.invoiceNumber})`
                  : isRect
                    ? `Emitir factura rectificativa (${rectifyInvoice?.invoiceNumber || ''})`
                    : 'Emitir factura oficial de comisión'}
              </h2>
              <p className="text-[11px] text-[#5a6470]">
                En borrador no consume número. Al emitir se asigna correlativo único + huella SHA-256 inmutable.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/15 p-1.5 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {isRect && (
            <div className="space-y-3 border border-[#9b1c1c]/25 bg-[#fef2f2] p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#9b1c1c]">
                    Tipo de rectificación
                  </label>
                  <select
                    value={rectificationType}
                    onChange={(e) => setRectificationType(e.target.value as RectificationType)}
                    className={inputClass}
                  >
                    <option value="total">Total (anula factura original)</option>
                    <option value="parcial">Parcial (ajuste sin anular original)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-[#9b1c1c]">
                    Motivo de la rectificación *
                  </label>
                  <input
                    type="text"
                    required
                    value={rectificationReason}
                    onChange={(e) => setRectificationReason(e.target.value)}
                    placeholder="Ej. Cancelación de obra, devolución parcial o error en base imponible"
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Fecha emisión</label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Fecha operación
              </label>
              <input
                type="date"
                required
                value={operationDate}
                onChange={(e) => setOperationDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Vencimiento</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border border-[#14263D]/12 bg-[#F5F6F7] p-3 sm:grid-cols-2">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
                Datos fiscales del destinatario
              </p>
              {selectedCollabId && (
                <div className="inline-flex items-center gap-1.5 border border-[#005AA7]/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#005AA7]">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Colaborador: {selectedCollabName || recipientName}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCollabId('');
                      setSelectedCollabName('');
                    }}
                    className="ml-1 cursor-pointer text-[#5a6470] hover:text-[#9b1c1c]"
                    title="Desvincular colaborador"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {collaborators.length > 0 && (
              <div className="relative sm:col-span-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5a6470]" />
                  <input
                    type="text"
                    value={collabQuery}
                    onFocus={() => setCollabDropdownOpen(true)}
                    onBlur={() => window.setTimeout(() => setCollabDropdownOpen(false), 150)}
                    onChange={(e) => {
                      setCollabQuery(e.target.value);
                      setCollabDropdownOpen(true);
                    }}
                    placeholder="Buscar colaborador cargado (nombre, NIF/CIF, email o teléfono)..."
                    className={`${inputClass} pl-8`}
                  />
                </div>
                {collabDropdownOpen && (
                  <div className="absolute right-0 left-0 z-20 mt-1 max-h-52 overflow-y-auto border border-[#14263D]/20 bg-white shadow-lg">
                    {filteredCollaborators.length === 0 ? (
                      <p className="px-3 py-2 text-[11px] text-[#5a6470]">
                        No hay colaboradores que coincidan con «{collabQuery}».
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#14263D]/10">
                        {filteredCollaborators.map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handlePickCollaborator(c);
                              }}
                              className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#eef5fb]"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-[#14263D]">
                                  {c.companyName}
                                </p>
                                <p className="truncate text-[10px] text-[#5a6470]">
                                  {c.contactName}
                                  {c.taxId ? ` · ${c.taxId}` : ''}
                                  {c.email ? ` · ${c.email}` : ''}
                                </p>
                              </div>
                              <span className="shrink-0 text-[10px] font-semibold text-[#005AA7]">
                                Rellenar
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Razón social / Nombre *
              </label>
              <input
                type="text"
                required
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">NIF / CIF</label>
              <input
                type="text"
                value={recipientTaxId}
                onChange={(e) => setRecipientTaxId(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Dirección fiscal
              </label>
              <input
                type="text"
                value={recipientAddress}
                onChange={(e) => setRecipientAddress(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Email para envío
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {(leads.length > 0 || prefillLead) && (
            <div className="space-y-3 border border-[#005AA7]/20 bg-[#f4f8fc] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#005AA7]">
                  Asociar a expediente e hitos de obra (opcional)
                </p>
                {selectedCollabId && (
                  <label className="flex cursor-pointer items-center gap-1.5 text-[10px] font-semibold text-[#35506d]">
                    <input
                      type="checkbox"
                      checked={showAllLeads}
                      onChange={(e) => setShowAllLeads(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#005AA7]"
                    />
                    Mostrar todas las obras
                  </label>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Expediente / obra
                  </label>
                  <select
                    value={selectedLeadId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedLeadId(nextId);
                      setSelectedMilestoneId('');
                      const found = leads.find((l) => l.id === nextId);
                      if (found && !selectedCollabId && found.collaboratorId) {
                        const c = collaborators.find((col) => col.id === found.collaboratorId);
                        if (c && !recipientName.trim()) {
                          handlePickCollaborator(c);
                        }
                      }
                    }}
                    className={inputClass}
                  >
                    <option value="">Sin vincular a obra</option>
                    {availableLeads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.referenceId} · {l.serviceType} ({l.location}) — {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Hito de la obra
                  </label>
                  {selectedLeadId ? (
                    leadMilestones.length > 0 ? (
                      <div className="flex gap-1.5">
                        <select
                          value={selectedMilestoneId}
                          onChange={(e) => setSelectedMilestoneId(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">Sin hito específico</option>
                          {leadMilestones.map((m) => (
                            <option key={m.id} value={m.id}>
                              [{m.completed ? 'Completado' : 'Pendiente'}] {m.phase} · {m.title}
                              {m.date ? ` (${m.date})` : ''}
                            </option>
                          ))}
                        </select>
                        {selectedMilestone && (
                          <button
                            type="button"
                            onClick={handleUseMilestoneInConcept}
                            className="shrink-0 cursor-pointer border border-[#005AA7]/35 bg-white px-2 text-[10px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                            title="Copiar este hito a la primera línea de concepto"
                          >
                            A concepto
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="border border-[#14263D]/12 bg-white px-2.5 py-2 text-[11px] text-[#5a6470]">
                        Este expediente no tiene hitos creados en su ficha.
                      </p>
                    )
                  ) : (
                    <p className="border border-[#14263D]/12 bg-white px-2.5 py-2 text-[11px] text-[#5a6470]">
                      Selecciona primero un expediente para elegir hito.
                    </p>
                  )}
                </div>
              </div>
              {selectedMilestone && (
                <p className="text-[10px] font-medium text-[#005AA7]">
                  Se guardará en observaciones de la factura: «Hito asociado:{' '}
                  {selectedMilestone.phase} · {selectedMilestone.title}
                  {selectedMilestone.date ? ` (${selectedMilestone.date})` : ''}».
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[#14263D]">Líneas de concepto (sin IVA)</p>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, { concept: '', qty: 1, unitPrice: 0, total: 0 }])
                }
                className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#14263D]"
              >
                <Plus className="h-3 w-3" /> Añadir línea
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  value={item.concept}
                  onChange={(e) => updateItem(idx, { concept: e.target.value })}
                  placeholder="Concepto"
                  className={`${inputClass} col-span-6`}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={item.qty}
                  onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                  className={`${inputClass} col-span-2 text-right tabular-nums`}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={item.unitPrice}
                  onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                  className={`${inputClass} col-span-3 text-right tabular-nums`}
                />
                <button
                  type="button"
                  disabled={items.length === 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 flex cursor-pointer items-center justify-center p-1.5 text-[#9b1c1c] disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Medio de pago</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as CommissionPaymentMethod)}
                className={inputClass}
              >
                {COMMISSION_PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">IVA (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={vatRate}
                onChange={(e) => setVatRate(Number(e.target.value) || 0)}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Retención IRPF (autónomo)
              </label>
              <select
                value={irpfPreset}
                onChange={(e) => {
                  const val = e.target.value as '0' | '7' | '15' | 'custom';
                  setIrpfPreset(val);
                  if (val !== 'custom') setIrpfRate(Number(val));
                }}
                className={inputClass}
              >
                <option value="0">0% (sociedad / sin retención)</option>
                <option value="7">7% (nuevo autónomo)</option>
                <option value="15">15% (autónomo general)</option>
                <option value="custom">Personalizado…</option>
              </select>
              {irpfPreset === 'custom' && (
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={irpfRate}
                  onChange={(e) => setIrpfRate(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                  placeholder="Ej. 19"
                  className={`${inputClass} mt-1.5 tabular-nums`}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/15 bg-[#14263D] px-4 py-3 text-white">
            <div className="text-[11px] text-white/80">
              Base: {formatEur(signedBase)} · IVA ({vatRate}%): {formatEur(vatAmount)} · IRPF ({irpfRate}%): -
              {formatEur(irpfAmount)}
            </div>
            <div className="text-base font-bold tabular-nums">Total: {formatEur(totalAmount)}</div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Observaciones en factura (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
            />
          </div>

          {error && (
            <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave('draft')}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#e9edf2] disabled:opacity-60"
          >
            {saving && savingMode === 'draft' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Guardar borrador
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex cursor-pointer items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                isRect ? 'bg-[#9b1c1c] hover:bg-[#7f1d1d]' : 'bg-[#14263D] hover:bg-[#1e3756]'
              }`}
            >
              {saving && savingMode === 'issue' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isRect ? 'Emitir rectificativa' : 'Emitir factura oficial'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
