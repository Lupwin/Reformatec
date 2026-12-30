import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Euro,
  FileWarning,
  Inbox,
  Link2,
  Mail,
  Receipt,
  ShieldAlert,
} from 'lucide-react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  COMMISSION_STATUS_LABELS,
  getLeadHybridBreakdown,
  getTodayMadridIso,
  type LeadRecord,
  parseCollabPayments,
  parseCommissionPayments,
} from '../../services/leadsStore';
import { useSiteConfig } from '../SiteConfigProvider';
import {
  formatEur,
  formatShortDate,
  getInsuranceStatus,
  isLeadWon,
  isStaleNewLead,
} from './adminUtils';

import {
  type CommercialProtectionRecord,
  CONTRACT_STATUS_LABELS,
  type ContractRecord,
  daysUntilIso,
  formatDateEsShort,
  getEffectiveContractExpiryState,
  getEffectiveProtectionStatus,
  hasValidMarcoContractForCollab,
} from '../../utils/contractTemplates';
import {
  type AdminOperationalSettings,
  renderMessageTemplate,
} from '../../services/adminSettingsStore';
import {
  APPROVAL_KIND_LABELS,
  type ApprovalTokenRecord,
  buildApprovalUrl,
} from '../../services/approvalsStore';
import {
  PORTAL_SUBMISSION_TYPE_LABELS,
  type PortalSubmissionRecord,
} from '../../services/portalStore';
import { buildMailtoHref } from '../../utils/adminEmailClient';
import { computeComplianceSummary, TRAFFIC_LIGHT_STYLES } from '../../utils/compliance';

interface AgendaViewProps {
  leads: LeadRecord[];
  collaborators: CollaboratorRecord[];
  contracts?: ContractRecord[];
  protections?: CommercialProtectionRecord[];
  portalSubmissions?: PortalSubmissionRecord[];
  approvalTokens?: ApprovalTokenRecord[];
  opsSettings?: AdminOperationalSettings;
  onOpenLead: (lead: LeadRecord) => void;
  onOpenCollab: (collab: CollaboratorRecord) => void;
  onOpenContract?: (contract: ContractRecord) => void;
  onOpenContractsTab?: () => void;
}

function daysSinceIso(isoDate: string | undefined, todayIso: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const [y1, m1, d1] = isoDate.split('-').map(Number);
  const [y2, m2, d2] = todayIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function AgendaView({
  leads,
  collaborators,
  contracts = [],
  protections = [],
  portalSubmissions = [],
  approvalTokens = [],
  opsSettings,
  onOpenLead,
  onOpenCollab,
  onOpenContract,
  onOpenContractsTab,
}: AgendaViewProps) {
  const { config: siteConfig } = useSiteConfig();
  const todayIso = getTodayMadridIso();
  const cashLimitEur = siteConfig.commissionConfig?.cashLimitEur ?? 1000;

  const staleNewLeads = leads
    .filter((l) => isStaleNewLead(l))
    .sort((a, b) => (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0));

  const dueLeadFollowUps = leads
    .filter(
      (l) =>
        Boolean(l.nextFollowUpDate) &&
        l.nextFollowUpDate! <= todayIso &&
        l.status !== 'cerrado',
    )
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  const dueCollabFollowUps = collaborators
    .filter(
      (c) =>
        Boolean(c.nextFollowUpDate) &&
        c.nextFollowUpDate! <= todayIso &&
        c.status !== 'descartado',
    )
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  // Financial alerts derived from real collections, commission invoices, and policy rules
  const pendingFirstCollabCollection: LeadRecord[] = [];
  const missingReceiptCollections: Array<{ lead: LeadRecord; count: number }> = [];
  const accruedPendingInvoice: Array<{
    lead: LeadRecord;
    accrued: number;
    invoiced: number;
    gap: number;
  }> = [];
  const overdueInvoices: Array<{
    lead: LeadRecord;
    days: number;
    invoiceNumber: string;
    amount: number;
  }> = [];
  const partialCommissionCollected: Array<{
    lead: LeadRecord;
    collected: number;
    target: number;
  }> = [];
  const cashLimitAlerts: Array<{
    lead: LeadRecord;
    collabCash: number;
    commissionCash: number;
  }> = [];
  const wonPendingSettlement: LeadRecord[] = [];

  for (const lead of leads) {
    const won = isLeadWon(lead);
    const collabPayments = parseCollabPayments(lead.collabPaymentsJson);
    const commPayments = parseCommissionPayments(lead.commissionPaymentsJson);
    const breakdown = getLeadHybridBreakdown(lead);

    // 1. Primer cobro del colaborador pendiente de registrar
    if (won && collabPayments.length === 0) {
      pendingFirstCollabCollection.push(lead);
    }

    // 2. Cobros parciales del colaborador sin justificante
    const unverifiedOrNoRef = collabPayments.filter((p) => !p.reference?.trim());
    if (unverifiedOrNoRef.length > 0) {
      missingReceiptCollections.push({ lead, count: unverifiedOrNoRef.length });
    }

    // Sums for commission invoiced & collected
    const invoicedSum =
      commPayments.length > 0
        ? commPayments
            .filter((p) => p.status === 'facturada' || p.status === 'cobrada')
            .reduce((s, p) => s + p.amount, 0)
        : lead.commissionStatus === 'facturada' || lead.commissionStatus === 'cobrada'
          ? (lead.commissionAmount || 0)
          : 0;

    const collectedSum =
      commPayments.length > 0
        ? commPayments
            .filter((p) => p.status === 'cobrada')
            .reduce((s, p) => s + p.amount, 0)
        : lead.commissionStatus === 'cobrada'
          ? (lead.commissionAmount || 0)
          : 0;

    // 3. Comisión devengada pendiente de facturar
    const accruedGap = Math.round((breakdown.totalAccrued - invoicedSum) * 100) / 100;
    if (lead.commissionStatus === 'devengada' || accruedGap > 0.01) {
      accruedPendingInvoice.push({
        lead,
        accrued: breakdown.totalAccrued,
        invoiced: Math.round(invoicedSum * 100) / 100,
        gap: Math.max(0, accruedGap),
      });
    }

    // 4. Facturas de comisión emitidas hace >30 días sin cobrar
    if (commPayments.length > 0) {
      for (const p of commPayments) {
        if (p.status === 'facturada') {
          const days = daysSinceIso(p.date, todayIso);
          if (days !== null && days > 30) {
            overdueInvoices.push({
              lead,
              days,
              invoiceNumber: p.invoiceNumber || 'Sin nº',
              amount: p.amount,
            });
          }
        }
      }
    } else if (lead.commissionStatus === 'facturada') {
      const refDate = lead.commissionPaidDate || lead.acceptedQuoteDate;
      const days = daysSinceIso(refDate, todayIso);
      if (days !== null && days > 30) {
        overdueInvoices.push({
          lead,
          days,
          invoiceNumber: lead.invoiceNumber || 'Sin nº',
          amount: lead.commissionAmount || 0,
        });
      }
    }

    // 5. Comisión cobrada parcialmente
    const targetAmount =
      breakdown.totalAccrued > 0 ? breakdown.totalAccrued : (lead.commissionAmount || 0);
    if (collectedSum > 0.01 && targetAmount > 0 && collectedSum + 0.01 < targetAmount) {
      partialCommissionCollected.push({
        lead,
        collected: Math.round(collectedSum * 100) / 100,
        target: Math.round(targetAmount * 100) / 100,
      });
    }

    // 6. Alerta de límite en efectivo (Ley 7/2012)
    const collabCash = collabPayments
      .filter((p) => p.method === 'efectivo')
      .reduce((s, p) => s + p.amount, 0);
    const commissionCash =
      commPayments.length > 0
        ? commPayments
            .filter((p) => p.paymentMethod === 'efectivo' || p.billingType === 'efectivo')
            .reduce((s, p) => s + p.amount, 0)
        : lead.commissionPaymentMethod === 'efectivo' || lead.commissionBillingType === 'efectivo'
          ? (lead.commissionAmount || 0)
          : 0;
    if (collabCash >= cashLimitEur || commissionCash >= cashLimitEur) {
      cashLimitAlerts.push({
        lead,
        collabCash: Math.round(collabCash * 100) / 100,
        commissionCash: Math.round(commissionCash * 100) / 100,
      });
    }

    // 7. Proyecto ganado con liquidación pendiente
    if (
      won &&
      typeof lead.commissionAmount === 'number' &&
      lead.commissionAmount > 0 &&
      lead.commissionStatus !== 'cobrada'
    ) {
      wonPendingSettlement.push(lead);
    }
  }

  const pendingCommissions = wonPendingSettlement.sort(
    (a, b) => (b.commissionAmount || 0) - (a.commissionAmount || 0),
  );

  const insuranceAlerts = collaborators
    .filter((c) => c.status !== 'descartado')
    .map((c) => ({ collab: c, status: getInsuranceStatus(c) }))
    .filter((item) => item.status.state === 'expired' || item.status.state === 'expiring')
    .sort((a, b) => (a.status.daysLeft ?? 0) - (b.status.daysLeft ?? 0));

  const totalPendingCommissionAmount = pendingCommissions.reduce(
    (sum, l) => sum + (l.commissionAmount || 0),
    0,
  );

  const financialAlertsCount =
    pendingFirstCollabCollection.length +
    missingReceiptCollections.length +
    accruedPendingInvoice.length +
    overdueInvoices.length +
    partialCommissionCollected.length +
    cashLimitAlerts.length;

  const pendingSigContracts = contracts.filter(
    (c) =>
      c.status === 'enviado' ||
      c.status === 'pendiente_firma' ||
      c.status === 'firmado_parcial',
  );
  const expiringContracts = contracts.filter((c) => {
    const exp = getEffectiveContractExpiryState(c, todayIso);
    return exp === 'expiring' || exp === 'expired' || c.status === 'proximo_vencer' || c.status === 'vencido';
  });
  const activeCollabsMissingMarco = collaborators.filter(
    (c) =>
      c.status === 'activo' &&
      !hasValidMarcoContractForCollab(contracts, c.id, c.companyName),
  );
  const expiringProtections = protections.filter(
    (p) => getEffectiveProtectionStatus(p, todayIso) === 'proxima_vencer',
  );

  const complianceAlerts = collaborators
    .filter((c) => c.status !== 'descartado')
    .map((collab) => ({ collab, summary: computeComplianceSummary(collab, todayIso) }))
    .filter(
      (item) =>
        item.summary.light === 'rojo' ||
        (item.summary.light === 'ambar' && item.summary.expiringSoonDocs.length > 0),
    );

  const pendingPortalSubs = portalSubmissions.filter((s) => s.status === 'pendiente');

  const staleApprovalTokens = approvalTokens.filter((t) => {
    if (t.status !== 'pendiente' || !t.createdAt) return false;
    const ageDays = (Date.now() - t.createdAt.getTime()) / (24 * 60 * 60 * 1000);
    return ageDays >= 3;
  });

  const proactiveAlertsCount =
    complianceAlerts.length + pendingPortalSubs.length + staleApprovalTokens.length;

  const contractualAlertsCount =
    pendingSigContracts.length +
    expiringContracts.length +
    activeCollabsMissingMarco.length +
    expiringProtections.length;

  const totalTasks =
    staleNewLeads.length +
    dueLeadFollowUps.length +
    dueCollabFollowUps.length +
    pendingCommissions.length +
    financialAlertsCount +
    insuranceAlerts.length +
    contractualAlertsCount +
    proactiveAlertsCount;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Nuevas +48h sin gestión
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              staleNewLeads.length > 0 ? 'text-[#9b1c1c]' : 'text-[#14263D]'
            }`}
          >
            {staleNewLeads.length}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Seguimientos clientes hoy
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {dueLeadFollowUps.length}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Seguimientos colaboradores
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {dueCollabFollowUps.length}
          </p>
        </div>
        <div
          className={`border p-4 ${
            financialAlertsCount > 0
              ? 'border-[#9b1c1c]/30 bg-[#fef8f8]'
              : 'border-[#14263D]/12 bg-white'
          }`}
        >
          <p
            className={`text-[11px] font-semibold uppercase tracking-wide ${
              financialAlertsCount > 0 ? 'text-[#9b1c1c]' : 'text-[#5a6470]'
            }`}
          >
            Alertas financieras
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              financialAlertsCount > 0 ? 'text-[#9b1c1c]' : 'text-[#14263D]'
            }`}
          >
            {financialAlertsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5a6470]">
            {overdueInvoices.length > 0
              ? `${overdueInvoices.length} vencida(s) >30d`
              : accruedPendingInvoice.length > 0
                ? `${accruedPendingInvoice.length} por facturar`
                : 'Sin incidencias urgentes'}
          </p>
        </div>
        <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
            Comisiones pendientes
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {formatEur(totalPendingCommissionAmount)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8a6328]">
            {pendingCommissions.length}{' '}
            {pendingCommissions.length === 1 ? 'obra ganada' : 'obras ganadas'}
          </p>
        </div>
      </div>

      {totalTasks === 0 && (
        <div className="flex flex-col items-center justify-center border border-[#15803d]/25 bg-[#f4fbf6] px-6 py-12 text-center">
          <CheckCircle2 className="h-8 w-8 text-[#15803d]" />
          <p className="mt-3 text-base font-bold text-[#14263D]">Todo al día por hoy</p>
          <p className="mt-1 max-w-md text-xs text-[#5a6470]">
            No hay solicitudes nuevas con más de 48h, seguimientos vencidos, alertas financieras ni comisiones pendientes entre los registros cargados.
          </p>
        </div>
      )}

      {/* Alertas financieras */}
      {financialAlertsCount > 0 && (
        <section className="space-y-3 border border-[#C69A57]/45 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#8a6328]" />
              <h3 className="text-sm font-bold text-[#14263D]">
                Alertas financieras y control de comisiones ({financialAlertsCount})
              </h3>
            </div>
            <span className="text-[11px] text-[#5a6470]">
              Basado en cobros reales del colaborador y facturas emitidas
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {cashLimitAlerts.length > 0 && (
              <div className="border border-[#9b1c1c]/35 bg-[#fef2f2] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#9b1c1c]">
                  <Banknote className="h-3.5 w-3.5" />
                  Límite legal en efectivo alcanzado (≥ {formatEur(cashLimitEur)}) ·{' '}
                  {cashLimitAlerts.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {cashLimitAlerts.map(({ lead, collabCash, commissionCash }) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#faf7f1]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>{' '}
                          · {lead.collaboratorName || lead.name}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#9b1c1c]">
                          {collabCash >= cashLimitEur
                            ? `Colab.: ${formatEur(collabCash)}`
                            : `Com.: ${formatEur(commissionCash)}`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {overdueInvoices.length > 0 && (
              <div className="border border-[#9b1c1c]/25 bg-[#fef8f8] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#9b1c1c]">
                  <Clock className="h-3.5 w-3.5" />
                  Facturas de comisión vencidas (+30 días sin cobrar) · {overdueInvoices.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {overdueInvoices.map((item, idx) => (
                    <li key={`${item.lead.id}-${item.invoiceNumber}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(item.lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {item.lead.referenceId}
                          </span>{' '}
                          · Fac. {item.invoiceNumber} ({item.days} d)
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#9b1c1c]">
                          {formatEur(item.amount)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {accruedPendingInvoice.length > 0 && (
              <div className="border border-[#C69A57]/45 bg-[#faf7f1] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#8a6328]">
                  <FileWarning className="h-3.5 w-3.5" />
                  Comisión devengada pendiente de facturar · {accruedPendingInvoice.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {accruedPendingInvoice.map(({ lead, accrued, invoiced, gap }) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>{' '}
                          · {lead.collaboratorName || lead.name}
                          <span className="text-[#5a6470]">
                            {' '}
                            (dev. {formatEur(accrued)} / fac. {formatEur(invoiced)})
                          </span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#8a6328]">
                          {gap > 0 ? formatEur(gap) : 'Revisar'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {partialCommissionCollected.length > 0 && (
              <div className="border border-[#005AA7]/25 bg-[#f4f8fc] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#005AA7]">
                  <Euro className="h-3.5 w-3.5" />
                  Comisión cobrada parcialmente · {partialCommissionCollected.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {partialCommissionCollected.map(({ lead, collected, target }) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>{' '}
                          · {lead.collaboratorName || lead.name}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-[#005AA7]">
                          {formatEur(collected)} / {formatEur(target)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {pendingFirstCollabCollection.length > 0 && (
              <div className="border border-[#14263D]/15 bg-[#F5F6F7] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#14263D]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#8a6328]" />
                  Primer cobro del colaborador pendiente · {pendingFirstCollabCollection.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {pendingFirstCollabCollection.map((lead) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#eef2f6]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>{' '}
                          · {lead.collaboratorName || 'Sin colab.'} · {lead.name}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#5a6470]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {missingReceiptCollections.length > 0 && (
              <div className="border border-[#C69A57]/35 bg-[#faf7f1] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#8a6328]">
                  <FileWarning className="h-3.5 w-3.5" />
                  Cobros parciales sin justificante · {missingReceiptCollections.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {missingReceiptCollections.map(({ lead, count }) => (
                    <li key={lead.id}>
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>{' '}
                          · {lead.collaboratorName || lead.name}
                        </span>
                        <span className="shrink-0 font-semibold text-[#8a6328]">
                          {count} {count === 1 ? 'cobro' : 'cobros'} s/j
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {staleNewLeads.length > 0 && (
        <section className="border border-[#9b1c1c]/25 bg-white">
          <div className="flex items-center justify-between border-b border-[#9b1c1c]/15 bg-[#fef2f2] px-5 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#9b1c1c]" />
              <h3 className="text-sm font-bold text-[#9b1c1c]">
                Prioridad alta: solicitudes nuevas con más de 48h ({staleNewLeads.length})
              </h3>
            </div>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {staleNewLeads.map((lead) => (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#14263D]">
                        {lead.referenceId}
                      </span>
                      <span className="text-sm font-semibold text-[#14263D]">{lead.name}</span>
                      <span className="text-xs text-[#5a6470]">· {lead.serviceType}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                      {lead.location} · Entró el {formatShortDate(lead.createdAt)} · {lead.phone}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3">
            <CalendarClock className="h-4 w-4 text-[#005AA7]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Seguimientos de clientes ({dueLeadFollowUps.length})
            </h3>
          </div>
          {dueLeadFollowUps.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#5a6470]">
              Sin seguimientos vencidos o programados para hoy ({todayIso}).
            </p>
          ) : (
            <ul className="divide-y divide-[#14263D]/10">
              {dueLeadFollowUps.map((lead) => (
                <li key={lead.id}>
                  <button
                    type="button"
                    onClick={() => onOpenLead(lead)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#005AA7]">
                          {lead.nextFollowUpDate}
                        </span>
                        <span className="text-sm font-semibold text-[#14263D]">{lead.name}</span>
                        {lead.nextFollowUpDate && lead.nextFollowUpDate < todayIso && (
                          <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                            Vencido
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                        {lead.referenceId} · {lead.serviceType} · {lead.location}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3">
            <Building2 className="h-4 w-4 text-[#C69A57]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Seguimientos de colaboradores ({dueCollabFollowUps.length})
            </h3>
          </div>
          {dueCollabFollowUps.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#5a6470]">
              Sin seguimientos de empresas o autónomos pendientes para hoy.
            </p>
          ) : (
            <ul className="divide-y divide-[#14263D]/10">
              {dueCollabFollowUps.map((collab) => (
                <li key={collab.id}>
                  <button
                    type="button"
                    onClick={() => onOpenCollab(collab)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#8a6328]">
                          {collab.nextFollowUpDate}
                        </span>
                        <span className="text-sm font-semibold text-[#14263D]">
                          {collab.companyName}
                        </span>
                        {collab.nextFollowUpDate && collab.nextFollowUpDate < todayIso && (
                          <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                            Vencido
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                        {collab.contactName} · {collab.provinces}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {pendingCommissions.length > 0 && (
        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#faf7f1] px-5 py-3">
            <Euro className="h-4 w-4 text-[#8a6328]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Proyectos ganados con liquidación pendiente ({pendingCommissions.length})
            </h3>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {pendingCommissions.map((lead) => (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#14263D]">
                        {lead.referenceId}
                      </span>
                      <span className="text-sm font-semibold text-[#14263D]">
                        {lead.collaboratorName || 'Sin colaborador asignado'}
                      </span>
                      <span className="border border-[#C69A57]/40 bg-[#faf7f1] px-2 py-0.5 text-[11px] font-semibold text-[#8a6328]">
                        {lead.commissionStatus
                          ? COMMISSION_STATUS_LABELS[lead.commissionStatus]
                          : 'Pendiente'}
                      </span>
                      {lead.commissionBillingType === 'efectivo' && (
                        <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                          Histórico heredado (s/f)
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                      Cliente: {lead.name} · {lead.serviceType}
                      {lead.invoiceNumber ? ` · Factura: ${lead.invoiceNumber}` : ' · Sin nº factura'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-bold tabular-nums text-[#14263D]">
                      {formatEur(lead.commissionAmount)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#5a6470]" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {insuranceAlerts.length > 0 && (
        <section className="border border-[#9b1c1c]/25 bg-white">
          <div className="flex items-center gap-2 border-b border-[#9b1c1c]/15 bg-[#fef2f2] px-5 py-3">
            <AlertTriangle className="h-4 w-4 text-[#9b1c1c]" />
            <h3 className="text-sm font-bold text-[#9b1c1c]">
              Seguros de Responsabilidad Civil vencidos o próximos a vencer ({insuranceAlerts.length})
            </h3>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {insuranceAlerts.map(({ collab, status }) => (
              <li key={collab.id}>
                <button
                  type="button"
                  onClick={() => onOpenCollab(collab)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#14263D]">
                        {collab.companyName}
                      </span>
                      <span
                        className={`border px-2 py-0.5 text-[11px] font-semibold ${
                          status.state === 'expired'
                            ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                            : 'border-[#C69A57]/45 bg-[#faf7f1] text-[#8a6328]'
                        }`}
                      >
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5a6470]">
                      {collab.contactName} · {collab.phone} · Vence: {collab.insuranceExpiryDate}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {contractualAlertsCount > 0 && (
        <section className="space-y-3 border border-[#005AA7]/30 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#14263D]">
              Alertas contractuales y protección comercial ({contractualAlertsCount})
            </h3>
            {onOpenContractsTab && (
              <button
                type="button"
                onClick={onOpenContractsTab}
                className="cursor-pointer text-xs font-semibold text-[#005AA7] hover:underline"
              >
                Abrir Gestión de Contratos →
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingSigContracts.length > 0 && (
              <div className="border border-[#C69A57]/45 bg-[#faf7f1] p-3">
                <p className="text-xs font-bold text-[#8a6328]">
                  Contratos pendientes de firma · {pendingSigContracts.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {pendingSigContracts.slice(0, 6).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onOpenContract?.(c)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {c.contractNumber}
                          </span>{' '}
                          · {c.collaboratorName || c.clientName || c.title}
                        </span>
                        <span className="shrink-0 font-semibold text-[#8a6328]">
                          {CONTRACT_STATUS_LABELS[c.status]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {expiringContracts.length > 0 && (
              <div className="border border-[#9b1c1c]/25 bg-[#fef8f8] p-3">
                <p className="text-xs font-bold text-[#9b1c1c]">
                  Contratos vencidos o próximos a vencer (≤30d) · {expiringContracts.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {expiringContracts.slice(0, 6).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => onOpenContract?.(c)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#F5F6F7]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {c.contractNumber}
                          </span>{' '}
                          · {c.collaboratorName || c.title}
                        </span>
                        <span className="shrink-0 font-semibold text-[#9b1c1c]">
                          {formatDateEsShort(c.validUntil)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {activeCollabsMissingMarco.length > 0 && (
              <div className="border border-[#14263D]/15 bg-[#F5F6F7] p-3">
                <p className="text-xs font-bold text-[#14263D]">
                  Colaboradores activos sin contrato marco vigente · {activeCollabsMissingMarco.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {activeCollabsMissingMarco.slice(0, 6).map((collab) => (
                    <li key={collab.id}>
                      <button
                        type="button"
                        onClick={() => onOpenCollab(collab)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#eef2f6]"
                      >
                        <span className="truncate font-semibold text-[#14263D]">
                          {collab.companyName}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#5a6470]" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {expiringProtections.length > 0 && (
              <div className="border border-[#005AA7]/30 bg-[#f4f8fc] p-3">
                <p className="text-xs font-bold text-[#005AA7]">
                  Protecciones comerciales por vencer (≤30d) · {expiringProtections.length}
                </p>
                <ul className="mt-2 space-y-1">
                  {expiringProtections.slice(0, 6).map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => onOpenContractsTab?.()}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 bg-white px-2.5 py-1.5 text-left text-[11px] hover:bg-[#e6f0fa]"
                      >
                        <span className="truncate">
                          <span className="font-mono font-bold text-[#005AA7]">
                            {p.protectionNumber}
                          </span>{' '}
                          · {p.clientName} ({p.collaboratorName})
                        </span>
                        <span className="shrink-0 font-semibold text-[#8a6328]">
                          {daysUntilIso(p.endDate, todayIso)}d
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {proactiveAlertsCount > 0 && (
        <section className="space-y-3 border border-[#14263D]/15 bg-white p-4">
          <h3 className="text-sm font-bold text-[#14263D]">
            Recordatorios automáticos y portal ({proactiveAlertsCount})
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {complianceAlerts.length > 0 && (
              <div className="border border-[#C69A57]/45 bg-[#faf7f1] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#8a6328]">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Documentación colaboradores ({complianceAlerts.length})
                </p>
                <ul className="mt-2 space-y-1.5">
                  {complianceAlerts.slice(0, 6).map(({ collab, summary }) => {
                    const detail = [...summary.expiredDocs, ...summary.expiringSoonDocs].join(', ');
                    const subject = opsSettings
                      ? renderMessageTemplate(opsSettings.emailTemplates.expiryWarningSubject, {
                          marca: siteConfig.brandName,
                          nombre: collab.contactName || collab.companyName,
                        })
                      : `Documentación próxima a caducar · ${siteConfig.brandName}`;
                    const body = opsSettings
                      ? renderMessageTemplate(opsSettings.emailTemplates.expiryWarningBody, {
                          marca: siteConfig.brandName,
                          nombre: collab.contactName || collab.companyName,
                          detalle: detail || summary.label,
                        })
                      : `Hola ${collab.contactName}, revisa tu documentación (${detail}).`;
                    return (
                      <li key={collab.id} className="bg-white p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenCollab(collab)}
                            className="cursor-pointer truncate text-left font-semibold text-[#14263D] hover:underline"
                          >
                            {collab.companyName}
                          </button>
                          <span
                            className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-bold ${TRAFFIC_LIGHT_STYLES[summary.light]}`}
                          >
                            {summary.light === 'rojo' ? 'Caducada' : 'Próx.'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[#5a6470]">
                          <span className="truncate">{detail || summary.label}</span>
                          {collab.email && (
                            <a
                              href={buildMailtoHref(collab.email, subject, body)}
                              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#005AA7] hover:underline"
                            >
                              <Mail className="h-3 w-3" />
                              Avisar
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {pendingPortalSubs.length > 0 && (
              <div className="border border-[#005AA7]/30 bg-[#f4f8fc] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#005AA7]">
                  <Inbox className="h-3.5 w-3.5" />
                  Reportes del portal pendientes ({pendingPortalSubs.length})
                </p>
                <ul className="mt-2 space-y-1.5">
                  {pendingPortalSubs.slice(0, 6).map((s) => (
                    <li key={s.id} className="bg-white p-2 text-[11px]">
                      <p className="truncate font-semibold text-[#14263D]">
                        {s.companyName} · {PORTAL_SUBMISSION_TYPE_LABELS[s.type]}
                      </p>
                      <p className="truncate text-[#5a6470]">
                        {s.referenceId ? `${s.referenceId} · ` : ''}
                        {s.title}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {staleApprovalTokens.length > 0 && (
              <div className="border border-[#14263D]/15 bg-[#F5F6F7] p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#14263D]">
                  <Link2 className="h-3.5 w-3.5 text-[#005AA7]" />
                  Aprobaciones online &gt;3d ({staleApprovalTokens.length})
                </p>
                <ul className="mt-2 space-y-1.5">
                  {staleApprovalTokens.slice(0, 6).map((t) => {
                    const url = buildApprovalUrl(t.tokenId, opsSettings?.publicBaseUrl);
                    const subject = opsSettings
                      ? renderMessageTemplate(opsSettings.emailTemplates.approvalSubject, {
                          marca: siteConfig.brandName,
                          titulo: t.title,
                          ref: t.leadReference || t.contractNumber || '',
                        })
                      : `Recordatorio · ${t.title}`;
                    const body = opsSettings
                      ? renderMessageTemplate(opsSettings.emailTemplates.approvalBody, {
                          marca: siteConfig.brandName,
                          nombre: t.recipientName,
                          titulo: t.title,
                          ref: t.leadReference || t.contractNumber || '',
                          enlace: url,
                          caducidad: t.expiresAtIso,
                        })
                      : `Hola ${t.recipientName}, te recordamos la aprobación pendiente: ${url}`;
                    return (
                      <li key={t.id} className="bg-white p-2 text-[11px]">
                        <p className="truncate font-semibold text-[#14263D]">
                          {APPROVAL_KIND_LABELS[t.kind]} · {t.recipientName}
                        </p>
                        <div className="mt-1 flex items-center justify-between gap-2 text-[#5a6470]">
                          <span className="truncate">{t.leadReference || t.contractNumber || t.title}</span>
                          {t.recipientEmail && (
                            <a
                              href={buildMailtoHref(t.recipientEmail, subject, body)}
                              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#005AA7] hover:underline"
                            >
                              <Mail className="h-3 w-3" />
                              Recordar
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
