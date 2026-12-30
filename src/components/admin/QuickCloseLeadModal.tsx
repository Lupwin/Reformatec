import { AlertTriangle, Award, Loader2, X, XCircle } from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  type ClosureReason,
  CLOSURE_REASON_LABELS,
  COLLAB_PAYMENT_METHOD_LABELS,
  COLLAB_PAYMENT_METHOD_OPTIONS,
  type CollabPaymentMethod,
  type CommissionBillingType,
  computeEffectiveCommission,
  getTodayMadridIso,
  type LeadRecord,
  updateAdminLead,
} from '../../services/leadsStore';
import {
  appendAuditEntries,
  buildCommissionSnapshot,
  parseCommissionTermsSnapshot,
  resolveSuggestedTerms,
  serializeCommissionTermsSnapshot,
} from '../../utils/commissions';
import { useSiteConfig } from '../SiteConfigProvider';
import { formatEur, getInsuranceStatus } from './adminUtils';

interface QuickCloseLeadModalProps {
  lead: LeadRecord;
  collaborators: CollaboratorRecord[];
  adminEmail?: string;
  onClosed: (updated: LeadRecord) => void;
  onClose: () => void;
}

const LOST_REASONS: ClosureReason[] = ['precio', 'sin_respuesta', 'fuera_zona', 'cancelada'];

export function QuickCloseLeadModal({
  lead,
  collaborators,
  adminEmail,
  onClosed,
  onClose,
}: QuickCloseLeadModalProps) {
  const { config: siteConfig } = useSiteConfig();
  const existingSnapshot = useMemo(
    () => parseCommissionTermsSnapshot(lead.commissionTermsSnapshotJson),
    [lead.commissionTermsSnapshotJson],
  );
  const [outcome, setOutcome] = useState<'ganada' | 'perdida'>('ganada');
  const [lostReason, setLostReason] = useState<ClosureReason>('precio');
  const [collaboratorId, setCollaboratorId] = useState<string>(lead.collaboratorId || '');
  const [collaboratorName, setCollaboratorName] = useState<string>(lead.collaboratorName || '');
  const [quoteAmount, setQuoteAmount] = useState<string>(
    lead.quoteAmount !== undefined ? String(lead.quoteAmount) : '',
  );
  const [fixedFee, setFixedFee] = useState<string>(
    existingSnapshot !== null
      ? String(existingSnapshot.fixedFee)
      : lead.commissionFixedAmount !== undefined
        ? String(lead.commissionFixedAmount)
        : '',
  );
  const [commissionPercent, setCommissionPercent] = useState<string>(
    existingSnapshot !== null
      ? String(existingSnapshot.variablePercent)
      : lead.commissionPercent !== undefined
        ? String(lead.commissionPercent)
        : '',
  );
  const [overrideReason, setOverrideReason] = useState<string>(
    lead.commissionOverrideReason || existingSnapshot?.overrideReason || '',
  );
  const [paymentMethod, setPaymentMethod] = useState<CollabPaymentMethod>(
    lead.commissionPaymentMethod || 'transferencia',
  );
  const [invoiceNumber, setInvoiceNumber] = useState<string>(lead.invoiceNumber || '');
  const [overrideExpiredInsurance, setOverrideExpiredInsurance] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLegacyCash = lead.commissionBillingType === 'efectivo';
  const billingType: CommissionBillingType = isLegacyCash ? 'efectivo' : 'facturable';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const selectedCollab = useMemo(() => {
    if (collaboratorId) return collaborators.find((c) => c.id === collaboratorId);
    if (collaboratorName.trim()) {
      const low = collaboratorName.trim().toLowerCase();
      return collaborators.find((c) => c.companyName.trim().toLowerCase() === low);
    }
    return undefined;
  }, [collaboratorId, collaboratorName, collaborators]);

  const selectedInsurance = selectedCollab ? getInsuranceStatus(selectedCollab) : null;

  const parsedQuote = useMemo(() => {
    const v = Number(quoteAmount.replace(',', '.'));
    return quoteAmount.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [quoteAmount]);

  const parsedFixed = useMemo(() => {
    const v = Number(fixedFee.replace(',', '.'));
    return fixedFee.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [fixedFee]);

  const parsedPct = useMemo(() => {
    const v = Number(commissionPercent.replace(',', '.'));
    return commissionPercent.trim() && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined;
  }, [commissionPercent]);

  const suggested = useMemo(
    () => resolveSuggestedTerms(parsedQuote || 0, siteConfig.commissionConfig, selectedCollab),
    [parsedQuote, siteConfig.commissionConfig, selectedCollab],
  );

  const isOverridingSuggested = useMemo(() => {
    if (parsedFixed === undefined && parsedPct === undefined) return false;
    const baseFixed = existingSnapshot ? existingSnapshot.fixedFee : suggested.fixedFee;
    const basePct = existingSnapshot ? existingSnapshot.variablePercent : suggested.variablePercent;
    const fixedDiff = parsedFixed !== undefined && Math.abs(parsedFixed - baseFixed) > 0.01;
    const pctDiff = parsedPct !== undefined && Math.abs(parsedPct - basePct) > 0.01;
    return fixedDiff || pctDiff;
  }, [parsedFixed, parsedPct, existingSnapshot, suggested]);

  const computedCommission = useMemo(
    () =>
      computeEffectiveCommission('hibrida', parsedQuote, parsedPct, parsedFixed),
    [parsedQuote, parsedPct, parsedFixed],
  );

  const handleApplySuggested = (quoteVal?: number, collabOverride?: CollaboratorRecord) => {
    const nextSuggested = resolveSuggestedTerms(
      quoteVal ?? parsedQuote ?? 0,
      siteConfig.commissionConfig,
      collabOverride ?? selectedCollab,
    );
    setFixedFee(String(nextSuggested.fixedFee));
    setCommissionPercent(String(nextSuggested.variablePercent));
  };

  const handleSelectCollab = (nextId: string) => {
    setCollaboratorId(nextId);
    setOverrideExpiredInsurance(false);
    if (!nextId) return;
    const found = collaborators.find((c) => c.id === nextId);
    if (found) {
      setCollaboratorName(found.companyName);
      if (!existingSnapshot) {
        handleApplySuggested(parsedQuote, found);
      }
    }
  };

  const handleQuoteChange = (val: string) => {
    setQuoteAmount(val);
    if (!existingSnapshot && val.trim()) {
      const num = Number(val.replace(',', '.'));
      if (Number.isFinite(num) && num >= 0) {
        const nextSuggested = resolveSuggestedTerms(num, siteConfig.commissionConfig, selectedCollab);
        setFixedFee(String(nextSuggested.fixedFee));
        setCommissionPercent(String(nextSuggested.variablePercent));
      }
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (outcome === 'ganada' && selectedInsurance?.state === 'expired' && !overrideExpiredInsurance) {
      setError('El seguro RC de este colaborador está vencido. Confirma la casilla o elige otro.');
      return;
    }

    const today = getTodayMadridIso();
    const closureReason: ClosureReason = outcome === 'ganada' ? 'ganada' : lostReason;
    const nextQuote = outcome === 'ganada' && parsedQuote !== undefined ? parsedQuote : null;
    const nextFixed = outcome === 'ganada' && parsedFixed !== undefined ? parsedFixed : null;
    const nextPct = outcome === 'ganada' && parsedPct !== undefined ? parsedPct : null;
    const nextComm =
      outcome === 'ganada' && computedCommission !== undefined ? computedCommission : null;

    const snapshotObj =
      outcome === 'ganada' && (nextFixed !== null || nextPct !== null)
        ? buildCommissionSnapshot({
            source: isOverridingSuggested ? 'personalizado' : suggested.source,
            tierLabel: suggested.tierLabel,
            baseBudget: nextQuote ?? 0,
            fixedFee: nextFixed ?? 0,
            variablePercent: nextPct ?? 0,
            collaboratorId: collaboratorId || undefined,
            collaboratorName: collaboratorName.trim() || undefined,
            overrideReason: isOverridingSuggested ? overrideReason : undefined,
            negotiated: suggested.negotiated,
            lockedAt: existingSnapshot?.lockedAt || new Date().toISOString(),
          })
        : null;
    const serializedSnapshot = snapshotObj ? serializeCommissionTermsSnapshot(snapshotObj) : null;
    const nextStatus =
      lead.commissionStatus && lead.commissionStatus !== 'pendiente'
        ? lead.commissionStatus
        : 'pendiente_devengo';

    const nextAudit = appendAuditEntries(lead.auditLogJson, [
      {
        by: adminEmail || 'admin',
        field: outcome === 'ganada' ? 'Cierre rápido (ganada)' : `Cierre rápido (${lostReason})`,
        newValue:
          outcome === 'ganada'
            ? `Ppto ${nextQuote ?? 0} € · Fijo ${nextFixed ?? 0} € + ${nextPct ?? 0}%`
            : CLOSURE_REASON_LABELS[lostReason],
        reason: isOverridingSuggested && overrideReason.trim() ? overrideReason.trim() : undefined,
      },
    ]);

    setSaving(true);
    try {
      await updateAdminLead(lead.id, {
        referenceId: lead.referenceId,
        serviceType: lead.serviceType,
        status: 'cerrado',
        closureReason,
        auditLogJson: nextAudit,
        ...(outcome === 'ganada'
          ? {
              collaboratorId: collaboratorId || null,
              collaboratorName: collaboratorName.trim(),
              assignedDate: lead.assignedDate || today,
              acceptedQuoteDate: lead.acceptedQuoteDate || today,
              quoteAmount: nextQuote,
              commissionMode: 'hibrida',
              commissionTierLabel: suggested.tierLabel || null,
              commissionFixedAmount: nextFixed,
              commissionPercent: nextPct,
              commissionAmount: nextComm,
              commissionBillingType: billingType,
              commissionPaymentMethod: paymentMethod,
              commissionStatus: nextComm !== null ? nextStatus : null,
              commissionTermsSnapshotJson: serializedSnapshot,
              commissionOverrideReason: overrideReason.trim() || null,
              invoiceNumber: invoiceNumber.trim() || null,
            }
          : {}),
      });

      onClosed({
        ...lead,
        status: 'cerrado',
        closureReason,
        auditLogJson: nextAudit,
        ...(outcome === 'ganada'
          ? {
              collaboratorId: collaboratorId || undefined,
              collaboratorName: collaboratorName.trim(),
              assignedDate: lead.assignedDate || today,
              acceptedQuoteDate: lead.acceptedQuoteDate || today,
              quoteAmount: nextQuote ?? undefined,
              commissionMode: 'hibrida',
              commissionTierLabel: suggested.tierLabel,
              commissionFixedAmount: nextFixed ?? undefined,
              commissionPercent: nextPct ?? undefined,
              commissionAmount: nextComm ?? undefined,
              commissionBillingType: billingType,
              commissionPaymentMethod: paymentMethod,
              commissionStatus: nextComm !== null ? nextStatus : undefined,
              commissionTermsSnapshotJson: serializedSnapshot || '',
              commissionOverrideReason: overrideReason.trim(),
              invoiceNumber: invoiceNumber.trim(),
            }
          : {}),
        updatedAt: new Date(),
      });
    } catch {
      setError('No se pudo cerrar la solicitud. Revisa tu conexión.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Cerrar rápidamente ${lead.referenceId}`}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div>
            <p className="font-mono text-xs font-bold text-[#005AA7]">{lead.referenceId}</p>
            <h2 className="text-lg font-bold text-[#14263D]">Cerrar solicitud en un paso</h2>
            <p className="text-xs text-[#5a6470]">
              {lead.name} · {lead.serviceType} · {lead.location}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setOutcome('ganada')}
              className={`flex cursor-pointer items-center justify-center gap-2 border px-4 py-3 text-xs font-bold transition-colors ${
                outcome === 'ganada'
                  ? 'border-[#15803d] bg-[#f4fbf6] text-[#15803d]'
                  : 'border-[#14263D]/15 bg-white text-[#5a6470] hover:border-[#15803d]/40'
              }`}
            >
              <Award className="h-4 w-4" />
              Obra ganada
            </button>
            <button
              type="button"
              onClick={() => setOutcome('perdida')}
              className={`flex cursor-pointer items-center justify-center gap-2 border px-4 py-3 text-xs font-bold transition-colors ${
                outcome === 'perdida'
                  ? 'border-[#9b1c1c] bg-[#fef2f2] text-[#9b1c1c]'
                  : 'border-[#14263D]/15 bg-white text-[#5a6470] hover:border-[#9b1c1c]/40'
              }`}
            >
              <XCircle className="h-4 w-4" />
              No cerrada / perdida
            </button>
          </div>

          {outcome === 'perdida' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Motivo de cierre
              </label>
              <select
                value={lostReason}
                onChange={(e) => setLostReason(e.target.value as ClosureReason)}
                className={inputClass}
              >
                {LOST_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {CLOSURE_REASON_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Colaborador que ejecuta la obra
                </label>
                <select
                  value={collaboratorId}
                  onChange={(e) => handleSelectCollab(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Manual / sin vincular</option>
                  {collaborators.map((c) => {
                    const ins = getInsuranceStatus(c);
                    const tag =
                      ins.state === 'expired'
                        ? ' [⚠ RC VENCIDO]'
                        : ins.state === 'expiring'
                          ? ` [RC ${ins.daysLeft}d]`
                          : '';
                    const rateTag =
                      c.defaultFixedFee !== undefined || c.defaultCommissionPercent !== undefined
                        ? ` (${c.defaultFixedFee ?? 'tramo'}€ + ${c.defaultCommissionPercent ?? 'tramo'}%)`
                        : '';
                    return (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                        {rateTag}
                        {tag}
                      </option>
                    );
                  })}
                </select>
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
                    Confirmo cerrar con este colaborador bajo mi responsabilidad
                  </label>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Presupuesto aceptado sin IVA (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quoteAmount}
                  onChange={(e) => handleQuoteChange(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                  placeholder="Ej. 8000"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Comisión fija única (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={fixedFee}
                  onChange={(e) => setFixedFee(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                  placeholder={String(suggested.fixedFee)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Comisión variable (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                  placeholder={String(suggested.variablePercent)}
                />
              </div>

              {isOverridingSuggested && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#8a6328]">
                    Motivo del ajuste para este proyecto (opcional)
                  </label>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Ej. Acuerdo puntual por obra repetida..."
                    maxLength={400}
                    className={inputClass}
                  />
                </div>
              )}

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border border-[#C69A57]/40 bg-[#faf7f1] px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-[#8a6328]">
                    Comisión máx. estimada ({suggested.tierLabel}):
                  </span>
                  <p className="text-[10px] text-[#5a6470]">
                    El fijo se devenga en el 1er cobro real del colaborador. Facturación obligatoria.
                  </p>
                </div>
                <span className="text-base font-bold tabular-nums text-[#14263D]">
                  {computedCommission !== undefined ? formatEur(computedCommission) : '—'}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Medio de pago previsto
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as CollabPaymentMethod)}
                  className={inputClass}
                >
                  {COLLAB_PAYMENT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {COLLAB_PAYMENT_METHOD_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Nº factura (opcional)
                </label>
                <input
                  type="text"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="Si ya está emitida"
                  className={`${inputClass} font-mono`}
                />
              </div>

              {isLegacyCash && (
                <div className="sm:col-span-2 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-[11px] text-[#8a6328]">
                  <strong>Histórico heredado:</strong> este registro figuraba como «sin factura».
                  Consúltalo con tu asesor fiscal; las nuevas comisiones se emiten siempre con
                  factura.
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
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Confirmar cierre
          </button>
        </div>
      </form>
    </div>
  );
}
