import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  Paperclip,
  Phone,
  Plus,
  Printer,
  Repeat,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BUDGET_OPTIONS, SERVICE_OPTIONS, TIMELINE_OPTIONS } from '../../config/site';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  buildCollaboratorSummary,
  CLOSURE_REASON_LABELS,
  CLOSURE_REASON_OPTIONS,
  type ClosureReason,
  COMMISSION_BILLING_TYPE_LABELS,
  COMMISSION_BILLING_TYPE_OPTIONS,
  type CommissionBillingType,
  type CommissionPayment,
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_OPTIONS,
  type CommissionStatus,
  computeGrossCommission,
  createClientItemId,
  deleteAdminLead,
  deriveOverallCommissionStatus,
  getTodayMadridIso,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_OPTIONS,
  type LeadRecord,
  type LeadStatus,
  parseCommissionPayments,
  parseQuoteAddons,
  parseSentCollaborators,
  type QuoteAddon,
  SENT_STATUS_LABELS,
  SENT_STATUS_OPTIONS,
  type SentCollaboratorEntry,
  type SentCollaboratorStatus,
  serializeCommissionPayments,
  serializeQuoteAddons,
  serializeSentCollaborators,
  sumQuoteAddons,
  updateAdminLead,
} from '../../services/leadsStore';
import {
  applyWaTemplate,
  formatDate,
  formatEur,
  formatPhoneForWa,
  getInsuranceStatus,
  SENT_STATUS_STYLES,
  type WaTemplatesConfig,
} from './adminUtils';

interface LeadDetailDrawerProps {
  lead: LeadRecord;
  collaborators: CollaboratorRecord[];
  waTemplates: WaTemplatesConfig;
  onUpdated: (next: LeadRecord) => void;
  onDeleted: (leadId: string) => void;
  onOpenPrint: (lead: LeadRecord) => void;
  onOpenRepeat: (lead: LeadRecord) => void;
  onOpenQuickClose?: (lead: LeadRecord) => void;
  onClose: () => void;
}

export function LeadDetailDrawer({
  lead,
  collaborators,
  waTemplates,
  onUpdated,
  onDeleted,
  onOpenPrint,
  onOpenRepeat,
  onOpenQuickClose,
  onClose,
}: LeadDetailDrawerProps) {
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [closureReason, setClosureReason] = useState<ClosureReason | ''>(lead.closureReason || '');
  const [collaboratorId, setCollaboratorId] = useState<string>(lead.collaboratorId || '');
  const [collaboratorName, setCollaboratorName] = useState<string>(lead.collaboratorName || '');
  const [quoteAmount, setQuoteAmount] = useState<string>(
    lead.quoteAmount !== undefined ? String(lead.quoteAmount) : '',
  );
  const [commissionPercent, setCommissionPercent] = useState<string>(
    lead.commissionPercent !== undefined ? String(lead.commissionPercent) : '',
  );
  const [commissionStatus, setCommissionStatus] = useState<CommissionStatus>(
    lead.commissionStatus || 'pendiente',
  );
  const [commissionBillingType, setCommissionBillingType] = useState<CommissionBillingType>(
    lead.commissionBillingType || 'facturable',
  );
  const [overrideExpiredInsurance, setOverrideExpiredInsurance] = useState(false);
  const [commissionPaidDate, setCommissionPaidDate] = useState<string>(
    lead.commissionPaidDate || '',
  );
  const [invoiceNumber, setInvoiceNumber] = useState<string>(lead.invoiceNumber || '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>(lead.nextFollowUpDate || '');
  const [notes, setNotes] = useState<string>(lead.notes || '');

  // Quote add-ons (extras) & partial commission payments
  const [quoteAddons, setQuoteAddons] = useState<QuoteAddon[]>(() =>
    parseQuoteAddons(lead.quoteAddonsJson),
  );
  const [newAddonConcept, setNewAddonConcept] = useState('');
  const [newAddonAmount, setNewAddonAmount] = useState('');
  const [newAddonDate, setNewAddonDate] = useState(() => getTodayMadridIso());

  const [commissionPayments, setCommissionPayments] = useState<CommissionPayment[]>(() =>
    parseCommissionPayments(lead.commissionPaymentsJson),
  );

  // Core editable fields (collapsible)
  const [showCoreEdit, setShowCoreEdit] = useState(false);
  const [serviceType, setServiceType] = useState(lead.serviceType);
  const [location, setLocation] = useState(lead.location);
  const [surfaceM2, setSurfaceM2] = useState(
    lead.surfaceM2 !== undefined ? String(lead.surfaceM2) : '',
  );
  const [timeline, setTimeline] = useState(lead.timeline);
  const [budget, setBudget] = useState(lead.budget);
  const [description, setDescription] = useState(lead.description);
  const [name, setName] = useState(lead.name);
  const [phone, setPhone] = useState(lead.phone);
  const [email, setEmail] = useState(lead.email);

  // Multi-collaborator outreach log
  const [sentEntries, setSentEntries] = useState<SentCollaboratorEntry[]>(() =>
    parseSentCollaborators(lead.sentCollaborators),
  );
  const [newSentCollab, setNewSentCollab] = useState('');
  const [newSentNote, setNewSentNote] = useState('');

  // UI state
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const initialSentSerialized = useMemo(
    () => serializeSentCollaborators(parseSentCollaborators(lead.sentCollaborators)),
    [lead.sentCollaborators],
  );
  const currentSentSerialized = useMemo(
    () => serializeSentCollaborators(sentEntries),
    [sentEntries],
  );

  const initialAddonsSerialized = useMemo(
    () => serializeQuoteAddons(parseQuoteAddons(lead.quoteAddonsJson)),
    [lead.quoteAddonsJson],
  );
  const currentAddonsSerialized = useMemo(
    () => serializeQuoteAddons(quoteAddons),
    [quoteAddons],
  );

  const initialPaymentsSerialized = useMemo(
    () => serializeCommissionPayments(parseCommissionPayments(lead.commissionPaymentsJson)),
    [lead.commissionPaymentsJson],
  );
  const currentPaymentsSerialized = useMemo(
    () => serializeCommissionPayments(commissionPayments),
    [commissionPayments],
  );

  const hasUnsavedChanges = useMemo(() => {
    return (
      status !== lead.status ||
      closureReason !== (lead.closureReason || '') ||
      collaboratorId !== (lead.collaboratorId || '') ||
      collaboratorName !== (lead.collaboratorName || '') ||
      quoteAmount !== (lead.quoteAmount !== undefined ? String(lead.quoteAmount) : '') ||
      commissionPercent !==
        (lead.commissionPercent !== undefined ? String(lead.commissionPercent) : '') ||
      commissionStatus !== (lead.commissionStatus || 'pendiente') ||
      commissionBillingType !== (lead.commissionBillingType || 'facturable') ||
      commissionPaidDate !== (lead.commissionPaidDate || '') ||
      invoiceNumber !== (lead.invoiceNumber || '') ||
      nextFollowUpDate !== (lead.nextFollowUpDate || '') ||
      notes !== (lead.notes || '') ||
      serviceType !== lead.serviceType ||
      location !== lead.location ||
      surfaceM2 !== (lead.surfaceM2 !== undefined ? String(lead.surfaceM2) : '') ||
      timeline !== lead.timeline ||
      budget !== lead.budget ||
      description !== lead.description ||
      name !== lead.name ||
      phone !== lead.phone ||
      email !== lead.email ||
      currentSentSerialized !== initialSentSerialized ||
      currentAddonsSerialized !== initialAddonsSerialized ||
      currentPaymentsSerialized !== initialPaymentsSerialized
    );
  }, [
    status,
    closureReason,
    collaboratorId,
    collaboratorName,
    quoteAmount,
    commissionPercent,
    commissionStatus,
    commissionBillingType,
    commissionPaidDate,
    invoiceNumber,
    nextFollowUpDate,
    notes,
    serviceType,
    location,
    surfaceM2,
    timeline,
    budget,
    description,
    name,
    phone,
    email,
    currentSentSerialized,
    initialSentSerialized,
    currentAddonsSerialized,
    initialAddonsSerialized,
    currentPaymentsSerialized,
    initialPaymentsSerialized,
    lead,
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

  const parsedQuote = useMemo(() => {
    const v = Number(quoteAmount.replace(',', '.'));
    return quoteAmount.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [quoteAmount]);

  const addonsTotal = useMemo(() => sumQuoteAddons(quoteAddons), [quoteAddons]);

  const totalQuoteWithAddons = useMemo(() => {
    if (parsedQuote === undefined && quoteAddons.length === 0) return undefined;
    return Math.round(((parsedQuote || 0) + addonsTotal) * 100) / 100;
  }, [parsedQuote, quoteAddons.length, addonsTotal]);

  const parsedPct = useMemo(() => {
    const v = Number(commissionPercent.replace(',', '.'));
    return commissionPercent.trim() && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined;
  }, [commissionPercent]);

  const computedCommission = useMemo(
    () => computeGrossCommission(totalQuoteWithAddons, parsedPct),
    [totalQuoteWithAddons, parsedPct],
  );

  const paymentsSummary = useMemo(() => {
    const registered =
      Math.round(commissionPayments.reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100) /
      100;
    const collected =
      Math.round(
        commissionPayments
          .filter((p) => p.status === 'cobrada')
          .reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
      ) / 100;
    const invoicedPending =
      Math.round(
        commissionPayments
          .filter((p) => p.status === 'facturada')
          .reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
      ) / 100;
    const target = computedCommission ?? 0;
    const remainingToAllocate = Math.max(0, Math.round((target - registered) * 100) / 100);
    const remainingToCollect = Math.max(0, Math.round((target - collected) * 100) / 100);
    return { registered, collected, invoicedPending, remainingToAllocate, remainingToCollect };
  }, [commissionPayments, computedCommission]);

  const handleAddAddon = () => {
    const concept = newAddonConcept.trim();
    const amount = Number(newAddonAmount.replace(',', '.'));
    if (!concept || !Number.isFinite(amount) || amount === 0) return;
    setQuoteAddons((prev) => [
      ...prev,
      {
        id: createClientItemId('ext'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(newAddonDate) ? newAddonDate : getTodayMadridIso(),
        concept,
        amount: Math.round(amount * 100) / 100,
      },
    ]);
    setNewAddonConcept('');
    setNewAddonAmount('');
  };

  const handleRemoveAddon = (id: string) => {
    setQuoteAddons((prev) => prev.filter((a) => a.id !== id));
  };

  const handleAddPayment = () => {
    const defaultAmount =
      paymentsSummary.remainingToAllocate > 0 ? paymentsSummary.remainingToAllocate : 0;
    setCommissionPayments((prev) => [
      ...prev,
      {
        id: createClientItemId('pag'),
        date: getTodayMadridIso(),
        amount: defaultAmount,
        billingType: commissionBillingType,
        status: 'facturada',
        invoiceNumber: '',
        note: `Pago ${prev.length + 1}`,
      },
    ]);
  };

  const handleUpdatePayment = (id: string, patch: Partial<CommissionPayment>) => {
    setCommissionPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  };

  const handleRemovePayment = (id: string) => {
    setCommissionPayments((prev) => prev.filter((p) => p.id !== id));
  };

  const selectedCollabObj = useMemo(() => {
    if (collaboratorId) {
      const byId = collaborators.find((c) => c.id === collaboratorId);
      if (byId) return byId;
    }
    if (collaboratorName.trim()) {
      const low = collaboratorName.trim().toLowerCase();
      return collaborators.find((c) => c.companyName.trim().toLowerCase() === low);
    }
    return undefined;
  }, [collaboratorId, collaboratorName, collaborators]);

  const selectedInsurance = useMemo(
    () => (selectedCollabObj ? getInsuranceStatus(selectedCollabObj) : null),
    [selectedCollabObj],
  );

  const handleSelectCollaborator = (nextId: string) => {
    setCollaboratorId(nextId);
    setOverrideExpiredInsurance(false);
    if (!nextId) return;
    const found = collaborators.find((c) => c.id === nextId);
    if (!found) return;
    setCollaboratorName(found.companyName);
    if (!commissionPercent.trim() && found.defaultCommissionPercent !== undefined) {
      setCommissionPercent(String(found.defaultCommissionPercent));
    }
  };

  const handleAddSentEntry = () => {
    const cleanName = newSentCollab.trim();
    if (!cleanName) return;
    setSentEntries((prev) => [
      ...prev,
      {
        date: getTodayMadridIso(),
        name: cleanName,
        status: 'enviada',
        note: newSentNote.trim() || undefined,
      },
    ]);
    setNewSentCollab('');
    setNewSentNote('');
  };

  const handleUpdateSentEntry = (
    idx: number,
    patch: Partial<Pick<SentCollaboratorEntry, 'status' | 'note'>>,
  ) => {
    setSentEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
  };

  const handleMarkWinner = (idx: number) => {
    const entry = sentEntries[idx];
    if (!entry) return;
    setSentEntries((prev) =>
      prev.map((e, i) => ({
        ...e,
        status: i === idx ? 'ganadora' : e.status === 'ganadora' ? 'presupuesto' : e.status,
      })),
    );
    setCollaboratorName(entry.name);
    const match = collaborators.find(
      (c) => c.companyName.trim().toLowerCase() === entry.name.trim().toLowerCase(),
    );
    if (match) {
      setCollaboratorId(match.id);
      if (!commissionPercent.trim() && match.defaultCommissionPercent !== undefined) {
        setCommissionPercent(String(match.defaultCommissionPercent));
      }
    }
  };

  const handleRemoveSentEntry = (idx: number) => {
    setSentEntries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCopySummary = async () => {
    const tempLead: LeadRecord = {
      ...lead,
      serviceType,
      location,
      surfaceM2: surfaceM2.trim() ? Number(surfaceM2.replace(',', '.')) : undefined,
      timeline,
      budget,
      description,
    };
    try {
      await navigator.clipboard.writeText(buildCollaboratorSummary(tempLead));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg(null);
    setSaveError(null);
    const parsedSurface = surfaceM2.trim() ? Number(surfaceM2.replace(',', '.')) : null;
    if (
      parsedSurface !== null &&
      (!Number.isFinite(parsedSurface) || parsedSurface <= 0 || parsedSurface > 10000)
    ) {
      setSaveError('La superficie en m² debe estar entre 1 y 10.000.');
      setSaving(false);
      return;
    }
    if (location.trim().length < 2 || name.trim().length < 2 || description.trim().length < 5) {
      setSaveError('Nombre, localidad y descripción no pueden quedar vacíos.');
      setSaving(false);
      return;
    }

    const assigningChanged =
      (collaboratorId && collaboratorId !== (lead.collaboratorId || '')) ||
      (status === 'cerrado' && closureReason === 'ganada');
    if (
      assigningChanged &&
      selectedInsurance?.state === 'expired' &&
      !overrideExpiredInsurance
    ) {
      setSaveError(
        'El seguro RC del colaborador asignado está vencido. Marca la confirmación o elige otro.',
      );
      setSaving(false);
      return;
    }

    const nextClosure: ClosureReason | null =
      status === 'cerrado' ? (closureReason ? closureReason : null) : null;
    const nextSentRaw = serializeSentCollaborators(sentEntries);
    const nextAddonsRaw = serializeQuoteAddons(quoteAddons);
    const cleanPayments = commissionPayments.filter((p) => Number.isFinite(p.amount) && p.amount > 0);
    const nextPaymentsRaw = serializeCommissionPayments(cleanPayments);
    const nextCommAmount = computedCommission !== undefined ? computedCommission : null;
    const effectiveCommStatus: CommissionStatus =
      cleanPayments.length > 0
        ? deriveOverallCommissionStatus(computedCommission, cleanPayments, commissionStatus)
        : commissionStatus;

    try {
      await updateAdminLead(lead.id, {
        referenceId: lead.referenceId,
        status,
        closureReason: nextClosure,
        collaboratorId: collaboratorId || null,
        collaboratorName,
        quoteAmount: parsedQuote !== undefined ? parsedQuote : null,
        commissionPercent: parsedPct !== undefined ? parsedPct : null,
        commissionAmount: nextCommAmount,
        commissionStatus:
          parsedQuote !== undefined || nextCommAmount !== null || cleanPayments.length > 0
            ? effectiveCommStatus
            : null,
        commissionBillingType,
        quoteAddonsJson: nextAddonsRaw || null,
        commissionPaymentsJson: nextPaymentsRaw || null,
        commissionPaidDate: commissionPaidDate || null,
        invoiceNumber: invoiceNumber.trim() || null,
        nextFollowUpDate: nextFollowUpDate || null,
        sentCollaborators: nextSentRaw || null,
        notes,
        serviceType,
        location: location.trim(),
        surfaceM2: parsedSurface,
        timeline,
        budget,
        description: description.trim(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });

      const updated: LeadRecord = {
        ...lead,
        status,
        closureReason: nextClosure || undefined,
        collaboratorId: collaboratorId || undefined,
        collaboratorName: collaboratorName.trim(),
        quoteAmount: parsedQuote,
        commissionPercent: parsedPct,
        commissionAmount: computedCommission,
        commissionStatus:
          parsedQuote !== undefined ||
          computedCommission !== undefined ||
          cleanPayments.length > 0
            ? effectiveCommStatus
            : undefined,
        commissionBillingType,
        quoteAddonsJson: nextAddonsRaw,
        commissionPaymentsJson: nextPaymentsRaw,
        commissionPaidDate: commissionPaidDate || undefined,
        invoiceNumber: invoiceNumber.trim(),
        nextFollowUpDate: nextFollowUpDate || undefined,
        sentCollaborators: nextSentRaw,
        notes,
        serviceType,
        location: location.trim(),
        surfaceM2: parsedSurface !== null ? parsedSurface : undefined,
        timeline,
        budget,
        description: description.trim(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        updatedAt: new Date(),
      };
      onUpdated(updated);
      setSaveMsg('Cambios guardados.');
      setConfirmDiscard(false);
    } catch {
      setSaveError('No se pudieron guardar los cambios. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteAdminLead(lead.id, lead.referenceId);
      onDeleted(lead.id);
    } catch {
      setSaveError('No se pudo eliminar la solicitud.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const clientWaDigits = formatPhoneForWa(phone);
  const waVars = {
    nombre: name.trim().split(' ')[0] || name.trim(),
    remitente: waTemplates.senderName,
    servicio: serviceType,
    zona: location,
    ref: lead.referenceId,
  };
  const waFirstContact = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.firstContact, waVars),
  )}`;
  const waFollowUp = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.followUp, waVars),
  )}`;
  const waAskPhotos = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.askPhotos, waVars),
  )}`;

  const collabInvoiceWa = selectedCollabObj
    ? `https://wa.me/${formatPhoneForWa(selectedCollabObj.phone)}?text=${encodeURIComponent(
        applyWaTemplate(waTemplates.invoiceReminder, {
          contacto: selectedCollabObj.contactName.split(' ')[0] || selectedCollabObj.companyName,
          remitente: waTemplates.senderName,
          servicio: serviceType,
          zona: location,
          ref: lead.referenceId,
          comision: computedCommission !== undefined ? formatEur(computedCommission) : 'acordada',
          factura: invoiceNumber.trim() ? ` (factura ${invoiceNumber.trim()})` : '',
        }),
      )}`
    : null;

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de solicitud ${lead.referenceId}`}
      onClick={requestClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#005AA7]">{lead.referenceId}</span>
              {hasUnsavedChanges && (
                <span className="border border-[#C69A57]/50 bg-[#faf7f1] px-2 py-0.5 text-[10px] font-semibold text-[#8a6328]">
                  Cambios sin guardar
                </span>
              )}
              {typeof lead.attachmentsCount === 'number' && lead.attachmentsCount > 0 && (
                <span className="inline-flex items-center gap-1 border border-[#14263D]/15 bg-[#F5F6F7] px-2 py-0.5 text-[10px] font-semibold text-[#14263D]">
                  <Paperclip className="h-3 w-3" />
                  {lead.attachmentsCount} {lead.attachmentsCount === 1 ? 'adjunto' : 'adjuntos'} por correo
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-[#14263D]">{name}</h2>
            <p className="text-xs text-[#5a6470]">
              {serviceType} · {location} · {formatDate(lead.createdAt)}
              {lead.source ? ` · Origen: ${lead.source}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Cerrar detalle"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Inline discard changes guard */}
        {confirmDiscard && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C69A57]/40 bg-[#faf7f1] px-6 py-3 text-xs text-[#14263D]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#8a6328]" />
              Tienes cambios sin guardar. ¿Quieres cerrar sin guardar?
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

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick contact & actions */}
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Phone className="h-3.5 w-3.5" />
              {phone}
            </a>
            <a
              href={`mailto:${email}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Mail className="h-3.5 w-3.5" />
              {email}
            </a>
            <a
              href={waFirstContact}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#e6f7eb]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA 1er contacto
            </a>
            <a
              href={waFollowUp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA seguimiento
            </a>
            <a
              href={waAskPhotos}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA pedir fotos
            </a>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-[#14263D]/10 pb-4">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-[#F5F6F7] px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#e9edf1]"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-[#15803d]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Resumen copiado' : 'Copiar resumen sin datos personales'}
            </button>
            <button
              type="button"
              onClick={() => onOpenPrint({ ...lead, serviceType, location, timeline, budget, description, name, phone, email })}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Printer className="h-3.5 w-3.5" />
              Ficha PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenRepeat({ ...lead, name, phone, email, location })}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/30 bg-[#e6f0fa] px-3 py-1.5 text-xs font-semibold text-[#005AA7] hover:bg-[#d8e8f8]"
            >
              <Repeat className="h-3.5 w-3.5" />
              Nueva reforma de este cliente
            </button>
            {onOpenQuickClose && status !== 'cerrado' && (
              <button
                type="button"
                onClick={() => onOpenQuickClose({ ...lead, collaboratorId, collaboratorName })}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#15803d]/35 bg-[#f4fbf6] px-3 py-1.5 text-xs font-bold text-[#15803d] hover:bg-[#e6f7eb]"
              >
                <Award className="h-3.5 w-3.5" />
                Cerrar obra rápido
              </button>
            )}
          </div>

          {/* Core project description & collapsible editor */}
          <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="grid flex-1 grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#5a6470]">Superficie</span>
                  <p className="font-semibold text-[#14263D] tabular-nums">
                    {surfaceM2 ? `${surfaceM2} m²` : 'No indicada'}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Plazo</span>
                  <p className="font-semibold text-[#14263D]">{timeline}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Orientativo</span>
                  <p className="font-semibold text-[#14263D]">{budget}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCoreEdit((v) => !v)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#eef2f6]"
              >
                {showCoreEdit ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {showCoreEdit ? 'Ocultar edición' : 'Corregir datos'}
              </button>
            </div>

            {!showCoreEdit ? (
              <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[#333333]">
                {description}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#14263D]/12 pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Nombre</label>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Teléfono</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Tipo de reforma</label>
                  <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className={inputClass}>
                    {SERVICE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Localidad</label>
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Superficie (m²)</label>
                  <input type="number" step="1" min={1} max={10000} value={surfaceM2} onChange={(e) => setSurfaceM2(e.target.value)} className={`${inputClass} tabular-nums`} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Inicio previsto</label>
                  <select value={timeline} onChange={(e) => setTimeline(e.target.value)} className={inputClass}>
                    {TIMELINE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Presupuesto orientativo</label>
                  <select value={budget} onChange={(e) => setBudget(e.target.value)} className={inputClass}>
                    {BUDGET_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Descripción</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} resize-y`} />
                </div>
              </div>
            )}
          </div>

          {/* Workflow & status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatus)}
                className={inputClass}
              >
                {LEAD_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {LEAD_STATUS_LABELS[opt]}
                  </option>
                ))}
              </select>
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

            {status === 'cerrado' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Motivo de cierre
                </label>
                <select
                  value={closureReason}
                  onChange={(e) => setClosureReason(e.target.value as ClosureReason | '')}
                  className={inputClass}
                >
                  <option value="">Selecciona motivo de cierre...</option>
                  {CLOSURE_REASON_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {CLOSURE_REASON_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Multi-collaborator outreach log */}
          <section className="space-y-3 border border-[#14263D]/12 p-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                Empresas / profesionales contactados ({sentEntries.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5a6470]">
                Registra a quién le enviaste esta solicitud, su respuesta y marca la ganadora en un clic.
              </p>
            </div>

            {sentEntries.length > 0 && (
              <ul className="space-y-2">
                {sentEntries.map((entry, idx) => (
                  <li
                    key={`${entry.name}-${idx}`}
                    className="space-y-2 border border-[#14263D]/10 bg-[#F5F6F7] p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-[#14263D]">{entry.name}</span>
                        {entry.date && (
                          <span className="ml-2 text-[11px] text-[#5a6470] tabular-nums">
                            {entry.date}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={entry.status || 'enviada'}
                          onChange={(e) =>
                            handleUpdateSentEntry(idx, {
                              status: e.target.value as SentCollaboratorStatus,
                            })
                          }
                          className={`border px-2 py-1 text-[11px] font-semibold ${
                            SENT_STATUS_STYLES[entry.status || 'enviada']
                          }`}
                        >
                          {SENT_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {SENT_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleMarkWinner(idx)}
                          title="Asignar como ganadora"
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#15803d]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
                        >
                          <Award className="h-3 w-3" />
                          Ganadora
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSentEntry(idx)}
                          aria-label={`Quitar ${entry.name}`}
                          className="cursor-pointer border border-[#14263D]/15 bg-white p-1 text-[#5a6470] hover:text-[#9b1c1c]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={entry.note || ''}
                      onChange={(e) => handleUpdateSentEntry(idx, { note: e.target.value })}
                      placeholder="Nota breve (ej. visita martes 17h, presupuesto 18.500€...)"
                      className="w-full border border-[#14263D]/15 bg-white px-2.5 py-1 text-[11px] text-[#333333]"
                    />
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                list="reformatec-collab-datalist"
                value={newSentCollab}
                onChange={(e) => setNewSentCollab(e.target.value)}
                placeholder="Empresa o autónomo..."
                className={inputClass}
              />
              <datalist id="reformatec-collab-datalist">
                {collaborators.map((c) => (
                  <option key={c.id} value={c.companyName} />
                ))}
              </datalist>
              <input
                type="text"
                value={newSentNote}
                onChange={(e) => setNewSentNote(e.target.value)}
                placeholder="Nota inicial (opcional)"
                className={inputClass}
              />
              <button
                type="button"
                onClick={handleAddSentEntry}
                className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir
              </button>
            </div>
          </section>

          {/* Assigned collaborator & Commission calculator */}
          <section className="space-y-3 border border-[#C69A57]/40 bg-[#faf7f1] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#8a6328]">
              Colaborador asignado y comisión
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Vincular colaborador registrado
                </label>
                <select
                  value={collaboratorId}
                  onChange={(e) => handleSelectCollaborator(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Sin vincular / manual</option>
                  {collaborators.map((c) => {
                    const ins = getInsuranceStatus(c);
                    const tag =
                      ins.state === 'expired'
                        ? ' [⚠ RC VENCIDO]'
                        : ins.state === 'expiring'
                          ? ` [RC ${ins.daysLeft}d]`
                          : '';
                    return (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                        {c.defaultCommissionPercent !== undefined
                          ? ` (${c.defaultCommissionPercent}%)`
                          : ''}
                        {tag}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Nombre colaborador (visible en tabla)
                </label>
                <input
                  type="text"
                  value={collaboratorName}
                  onChange={(e) => setCollaboratorName(e.target.value)}
                  placeholder="Nombre de empresa o profesional"
                  className={inputClass}
                />
              </div>

              {selectedInsurance?.state === 'expired' && (
                <div className="sm:col-span-2 space-y-2 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3 text-xs text-[#9b1c1c]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Atención: {selectedInsurance.label}. Pide póliza renovada antes de asignar obra.
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#7f1d1d]">
                    <input
                      type="checkbox"
                      checked={overrideExpiredInsurance}
                      onChange={(e) => setOverrideExpiredInsurance(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#9b1c1c]"
                    />
                    Confirmo mantener/asignar este colaborador bajo mi responsabilidad
                  </label>
                </div>
              )}
              {selectedInsurance?.state === 'expiring' && (
                <div className="sm:col-span-2 flex items-center gap-1.5 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-xs font-semibold text-[#8a6328]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Aviso seguro RC: {selectedInsurance.label}.
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Presupuesto inicial (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  placeholder="Ej. 15000"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Comisión acordada (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  placeholder="Ej. 8"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              {/* Quote add-ons / extras */}
              <div className="sm:col-span-2 space-y-2 border border-[#14263D]/12 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
                    Ampliaciones / extras de la reforma ({quoteAddons.length})
                  </span>
                  {quoteAddons.length > 0 && (
                    <span className="text-[11px] font-semibold tabular-nums text-[#005AA7]">
                      Extras: {addonsTotal >= 0 ? '+' : ''}
                      {formatEur(addonsTotal)} · Presupuesto total:{' '}
                      {formatEur(totalQuoteWithAddons)}
                    </span>
                  )}
                </div>

                {quoteAddons.length > 0 && (
                  <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/10 bg-[#F5F6F7]">
                    {quoteAddons.map((addon) => (
                      <li
                        key={addon.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="mr-2 text-[10px] tabular-nums text-[#5a6470]">
                            {addon.date}
                          </span>
                          <span className="font-medium text-[#14263D]">{addon.concept}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`font-bold tabular-nums ${
                              addon.amount >= 0 ? 'text-[#15803d]' : 'text-[#9b1c1c]'
                            }`}
                          >
                            {addon.amount >= 0 ? '+' : ''}
                            {formatEur(addon.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveAddon(addon.id)}
                            aria-label={`Quitar ampliación ${addon.concept}`}
                            className="cursor-pointer p-0.5 text-[#5a6470] hover:text-[#9b1c1c]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_105px_auto]">
                  <input
                    type="date"
                    value={newAddonDate}
                    onChange={(e) => setNewAddonDate(e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={newAddonConcept}
                    onChange={(e) => setNewAddonConcept(e.target.value)}
                    placeholder="Extra añadido (ej. ventanas salón)"
                    className={inputClass}
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={newAddonAmount}
                    onChange={(e) => setNewAddonAmount(e.target.value)}
                    placeholder="€ (+ o -)"
                    className={`${inputClass} tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={handleAddAddon}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 border border-[#14263D]/25 bg-[#F5F6F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#e5e9ee]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border border-[#C69A57]/35 bg-white px-3 py-2 text-xs">
                <span className="font-semibold text-[#5a6470]">
                  Ganancia bruta total (sin IVA)
                  {quoteAddons.length > 0 ? ' · incluye extras' : ''}:
                </span>
                <span className="text-base font-bold tabular-nums text-[#14263D]">
                  {computedCommission !== undefined ? formatEur(computedCommission) : '—'}
                </span>
              </div>

              {/* Partial payments / certifications */}
              <div className="sm:col-span-2 space-y-2.5 border border-[#005AA7]/25 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#005AA7]">
                      Pagos / certificaciones parciales ({commissionPayments.length})
                    </span>
                    <p className="text-[10px] text-[#5a6470]">
                      Si la empresa te paga en varias partes, registra cada abono con su fecha real;
                      Facturación colocará cada pago en su trimestre.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPayment}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#005AA7] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#004682]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir pago
                  </button>
                </div>

                {commissionPayments.length > 0 && (
                  <>
                    <div className="grid grid-cols-3 gap-2 border border-[#14263D]/10 bg-[#F5F6F7] px-3 py-2 text-[11px] tabular-nums">
                      <div>
                        <span className="text-[#5a6470]">Cobrado:</span>{' '}
                        <strong className="text-[#15803d]">
                          {formatEur(paymentsSummary.collected)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#5a6470]">Fact. pend. cobro:</span>{' '}
                        <strong className="text-[#005AA7]">
                          {formatEur(paymentsSummary.invoicedPending)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#5a6470]">Sin asignar:</span>{' '}
                        <strong className="text-[#8a6328]">
                          {formatEur(paymentsSummary.remainingToAllocate)}
                        </strong>
                      </div>
                    </div>

                    <ul className="space-y-2">
                      {commissionPayments.map((payment, idx) => (
                        <li
                          key={payment.id}
                          className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#14263D]">
                              Pago {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePayment(payment.id)}
                              aria-label={`Quitar pago ${idx + 1}`}
                              className="cursor-pointer text-[11px] font-semibold text-[#9b1c1c] hover:underline"
                            >
                              Eliminar
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <input
                              type="date"
                              value={payment.date}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { date: e.target.value })
                              }
                              className={inputClass}
                            />
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={payment.amount || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  amount: Number(e.target.value.replace(',', '.')) || 0,
                                })
                              }
                              placeholder="Importe €"
                              className={`${inputClass} tabular-nums`}
                            />
                            <select
                              value={payment.billingType}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  billingType: e.target.value as CommissionBillingType,
                                })
                              }
                              className={inputClass}
                            >
                              {COMMISSION_BILLING_TYPE_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt === 'facturable' ? 'Con factura' : 'Efectivo (s/f)'}
                                </option>
                              ))}
                            </select>
                            <select
                              value={payment.status}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  status: e.target.value as CommissionStatus,
                                })
                              }
                              className={inputClass}
                            >
                              {COMMISSION_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {COMMISSION_STATUS_LABELS[opt]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[160px_1fr]">
                            <input
                              type="text"
                              value={payment.invoiceNumber || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { invoiceNumber: e.target.value })
                              }
                              placeholder="Nº factura (opcional)"
                              className={`${inputClass} font-mono`}
                            />
                            <input
                              type="text"
                              value={payment.note || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { note: e.target.value })
                              }
                              placeholder="Concepto (ej. 30% inicio, certificación 2...)"
                              className={inputClass}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {commissionPayments.length === 0 && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Estado de comisión
                    </label>
                    <select
                      value={commissionStatus}
                      onChange={(e) => setCommissionStatus(e.target.value as CommissionStatus)}
                      className={inputClass}
                    >
                      {COMMISSION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {COMMISSION_STATUS_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Modalidad de cobro
                    </label>
                    <select
                      value={commissionBillingType}
                      onChange={(e) =>
                        setCommissionBillingType(e.target.value as CommissionBillingType)
                      }
                      className={inputClass}
                    >
                      {COMMISSION_BILLING_TYPE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {COMMISSION_BILLING_TYPE_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Nº factura (opcional)
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="Ej. 2026-001"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Fecha de factura / cobro
                    </label>
                    <input
                      type="date"
                      value={commissionPaidDate}
                      onChange={(e) => setCommissionPaidDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </>
              )}
              {collabInvoiceWa && (
                <div className="sm:col-span-2 flex items-end">
                  <a
                    href={collabInvoiceWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 border border-[#15803d]/30 bg-white px-3 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WA recordatorio a colaborador
                  </a>
                </div>
              )}
            </div>
          </section>

          {/* Internal notes */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Notas internas
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotaciones privadas sobre llamadas, preferencias del cliente, condiciones..."
              className={`${inputClass} resize-y`}
            />
          </div>

          {/* Delete block (2-step inline) */}
          <div className="border-t border-[#14263D]/10 pt-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#9b1c1c] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar esta solicitud
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#9b1c1c]/25 bg-[#fef2f2] p-3 text-xs">
                <span className="font-semibold text-[#9b1c1c]">
                  ¿Seguro? Se borrará permanentemente {lead.referenceId}.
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
                    Confirmar borrado
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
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
