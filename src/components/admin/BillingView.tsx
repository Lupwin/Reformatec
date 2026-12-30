import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Info,
  Loader2,
  Mail,
  MessageCircle,
  Percent,
  Phone,
  Receipt,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  COMMISSION_BILLING_TYPE_LABELS,
  COMMISSION_MODE_LABELS,
  COMMISSION_STATUS_LABELS,
  type CommissionBillingType,
  type CommissionPayment,
  type CommissionStatus,
  createClientItemId,
  deriveOverallCommissionStatus,
  getLeadAccruedCommission,
  getLeadHybridBreakdown,
  getLeadTotalQuote,
  getTodayMadridIso,
  INCIDENT_TYPE_LABELS,
  type LeadRecord,
  parseCollabPayments,
  parseCommissionPayments,
  parseLeadIncidents,
  parseQuoteAddons,
  serializeCommissionPayments,
  sumCollabPayments,
  sumLeadIncidents,
  updateAdminLead,
} from '../../services/leadsStore';
import {
  COMMISSION_PAYMENT_METHOD_LABELS,
  parseCommissionTermsSnapshot,
  SNAPSHOT_SOURCE_LABELS,
} from '../../utils/commissions';
import { useSiteConfig } from '../SiteConfigProvider';
import {
  exportBillingToCsv,
  formatEur,
  formatPhoneForWa,
  formatShortDate,
  getLeadBillingDate,
  getQuarterInfo,
  isLeadWon,
} from './adminUtils';

import {
  type ContractRecord,
  hasValidMarcoContractForCollab,
} from '../../utils/contractTemplates';
import { type AdminOperationalSettings } from '../../services/adminSettingsStore';
import { type InvoiceRecord } from '../../services/invoicesStore';
import { InvoicesLedgerSection } from './InvoicesLedgerSection';

interface BillingViewProps {
  leads: LeadRecord[];
  collaborators: CollaboratorRecord[];
  contracts?: ContractRecord[];
  invoices?: InvoiceRecord[];
  opsSettings?: AdminOperationalSettings;
  canManageBilling?: boolean;
  onNewInvoice?: () => void;
  onEditDraft?: (inv: InvoiceRecord) => void;
  onRectifyInvoice?: (inv: InvoiceRecord) => void;
  onInvoicesChanged?: () => void;
  onNotify?: (msg: string) => void;
  onOpenLead: (lead: LeadRecord) => void;
  onLeadUpdated: (next: LeadRecord) => void;
}

type BreakdownPanel = 'pending' | 'issued' | 'iva' | 'irpf' | 'cash' | null;

interface BillingEntry {
  entryKey: string;
  lead: LeadRecord;
  collab: CollaboratorRecord | undefined;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  quarterKey: string;
  dateLabel: string;
  isoDate: string;
  base: number;
  status: CommissionStatus;
  billingType: CommissionBillingType;
  paymentMethod?: CommissionPayment['paymentMethod'];
  invoiceNumber: string;
  paymentId?: string;
  isRemainder?: boolean;
  entryLabel?: string;
  totalQuote?: number;
  addonsCount: number;
}

const IRPF_OPTIONS = [0, 7, 15] as const;

export function BillingView({
  leads,
  collaborators,
  contracts = [],
  invoices = [],
  opsSettings,
  canManageBilling = false,
  onNewInvoice,
  onEditDraft,
  onRectifyInvoice,
  onInvoicesChanged,
  onNotify,
  onOpenLead,
  onLeadUpdated,
}: BillingViewProps) {
  const { config: siteConfig } = useSiteConfig();
  const vatRatePercent = siteConfig.commissionConfig?.defaultVatRate ?? 21;
  const IVA_RATE = vatRatePercent / 100;
  const cashLimitEur = siteConfig.commissionConfig?.cashLimitEur ?? 1000;
  const currentYear = new Date().getFullYear();
  const detailSectionRef = useRef<HTMLDivElement | null>(null);
  const [showCollabGrouping, setShowCollabGrouping] = useState(false);

  const collabById = useMemo(() => {
    const map = new Map<string, CollaboratorRecord>();
    for (const c of collaborators) map.set(c.id, c);
    return map;
  }, [collaborators]);

  const collabByName = useMemo(() => {
    const map = new Map<string, CollaboratorRecord>();
    for (const c of collaborators) map.set(c.companyName.trim().toLowerCase(), c);
    return map;
  }, [collaborators]);

  const billingItems = useMemo<BillingEntry[]>(() => {
    const entries: BillingEntry[] = [];

    for (const lead of leads) {
      const payments = parseCommissionPayments(lead.commissionPaymentsJson);
      const hasComm = typeof lead.commissionAmount === 'number' && lead.commissionAmount > 0;
      const relevant =
        payments.length > 0 ||
        ((isLeadWon(lead) ||
          lead.commissionStatus === 'facturada' ||
          lead.commissionStatus === 'cobrada') &&
          hasComm);
      if (!relevant) continue;

      const collab =
        (lead.collaboratorId ? collabById.get(lead.collaboratorId) : undefined) ||
        (lead.collaboratorName
          ? collabByName.get(lead.collaboratorName.trim().toLowerCase())
          : undefined);
      const addonsCount = parseQuoteAddons(lead.quoteAddonsJson).length;
      const totalQuote = getLeadTotalQuote(lead);
      const defaultBillingType: CommissionBillingType =
        lead.commissionBillingType === 'efectivo' ? 'efectivo' : 'facturable';

      if (payments.length === 0) {
        const rawDate = getLeadBillingDate(lead);
        const qInfo = getQuarterInfo(rawDate);
        const dateLabel =
          typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
            ? `${rawDate.slice(8, 10)}/${rawDate.slice(5, 7)}/${rawDate.slice(0, 4)}`
            : formatShortDate(rawDate instanceof Date ? rawDate : null);
        const isoDate =
          typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
            ? rawDate
            : rawDate instanceof Date
              ? rawDate.toISOString().slice(0, 10)
              : '';
        entries.push({
          entryKey: lead.id,
          lead,
          collab,
          year: qInfo?.year ?? currentYear,
          quarter: (qInfo?.quarter ?? 1) as 1 | 2 | 3 | 4,
          quarterKey: qInfo ? `T${qInfo.quarter}` : '—',
          dateLabel,
          isoDate,
          base: lead.commissionAmount || 0,
          status: lead.commissionStatus || 'pendiente_devengo',
          billingType: defaultBillingType,
          paymentMethod: lead.commissionPaymentMethod,
          invoiceNumber: lead.invoiceNumber || '',
          totalQuote,
          addonsCount,
        });
      } else {
        let sumPayments = 0;
        payments.forEach((p, idx) => {
          sumPayments += p.amount;
          const qInfo = getQuarterInfo(p.date);
          const dateLabel = /^\d{4}-\d{2}-\d{2}$/.test(p.date)
            ? `${p.date.slice(8, 10)}/${p.date.slice(5, 7)}/${p.date.slice(0, 4)}`
            : p.date;
          entries.push({
            entryKey: `${lead.id}::${p.id}`,
            lead,
            collab,
            year: qInfo?.year ?? currentYear,
            quarter: (qInfo?.quarter ?? 1) as 1 | 2 | 3 | 4,
            quarterKey: qInfo ? `T${qInfo.quarter}` : '—',
            dateLabel,
            isoDate: p.date,
            base: p.amount,
            status: p.status,
            billingType: p.billingType,
            paymentMethod: p.paymentMethod ?? lead.commissionPaymentMethod,
            invoiceNumber: p.invoiceNumber || '',
            paymentId: p.id,
            entryLabel: p.note
              ? `Pago ${idx + 1}/${payments.length} · ${p.note}`
              : `Pago ${idx + 1}/${payments.length}`,
            totalQuote,
            addonsCount,
          });
        });

        const totalComm = typeof lead.commissionAmount === 'number' ? lead.commissionAmount : 0;
        const remainder = Math.round((totalComm - sumPayments) * 100) / 100;
        if (remainder > 0.01) {
          const rawDate = getLeadBillingDate(lead);
          const qInfo = getQuarterInfo(rawDate);
          const dateLabel =
            typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? `${rawDate.slice(8, 10)}/${rawDate.slice(5, 7)}/${rawDate.slice(0, 4)}`
              : formatShortDate(rawDate instanceof Date ? rawDate : null);
          const isoDate =
            typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
              ? rawDate
              : rawDate instanceof Date
                ? rawDate.toISOString().slice(0, 10)
                : '';
          entries.push({
            entryKey: `${lead.id}::resto`,
            lead,
            collab,
            year: qInfo?.year ?? currentYear,
            quarter: (qInfo?.quarter ?? 1) as 1 | 2 | 3 | 4,
            quarterKey: qInfo ? `T${qInfo.quarter}` : '—',
            dateLabel,
            isoDate,
            base: remainder,
            status: 'pendiente_devengo',
            billingType: defaultBillingType,
            paymentMethod: lead.commissionPaymentMethod,
            invoiceNumber: '',
            isRemainder: true,
            entryLabel: 'Resto pendiente de certificar',
            totalQuote,
            addonsCount,
          });
        }
      }
    }

    return entries.sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  }, [leads, currentYear, collabById, collabByName]);

  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear]);
    for (const item of billingItems) set.add(item.year);
    return Array.from(set).sort((a, b) => b - a);
  }, [billingItems, currentYear]);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<'todos' | 1 | 2 | 3 | 4>('todos');
  const [billingFilter, setBillingFilter] = useState<'todos' | CommissionBillingType>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | CommissionStatus>('todos');
  const [irpfPercent, setIrpfPercent] = useState<(typeof IRPF_OPTIONS)[number]>(15);
  const [activeBreakdown, setActiveBreakdown] = useState<BreakdownPanel>(null);

  // Quick invoice / collected states (keyed by entryKey)
  const [invoicingEntryKey, setInvoicingEntryKey] = useState<string | null>(null);
  const [draftInvoiceNum, setDraftInvoiceNum] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [markingPaidKey, setMarkingPaidKey] = useState<string | null>(null);

  const isPendingStatus = (s: CommissionStatus) =>
    s === 'pendiente_devengo' || s === 'devengada' || s === 'pendiente';

  const yearItems = useMemo(
    () => billingItems.filter((item) => item.year === selectedYear),
    [billingItems, selectedYear],
  );

  const quarterSummaries = useMemo(() => {
    return ([1, 2, 3, 4] as const).map((q) => {
      const qItems = yearItems.filter((i) => i.quarter === q);
      const facturables = qItems.filter((i) => i.billingType === 'facturable');
      const issued = facturables.filter(
        (i) => i.status === 'facturada' || i.status === 'cobrada',
      );
      const pendingInvoice = facturables.filter((i) => isPendingStatus(i.status));
      const cashItems = qItems.filter((i) => i.billingType === 'efectivo');
      const cashTotal = cashItems.reduce((s, i) => s + i.base, 0);
      const base = issued.reduce((s, i) => s + i.base, 0);
      const iva = base * IVA_RATE;
      const irpf = base * (irpfPercent / 100);
      const pendingBase = pendingInvoice.reduce((s, i) => s + i.base, 0);
      return {
        quarter: q,
        count: qItems.length,
        issuedCount: issued.length,
        base,
        iva,
        irpf,
        cashTotal,
        cashCount: cashItems.length,
        pendingBase,
        pendingCount: pendingInvoice.length,
      };
    });
  }, [yearItems, irpfPercent, IVA_RATE]);

  const scopedPeriodItems = useMemo(() => {
    if (selectedQuarter === 'todos') return yearItems;
    return yearItems.filter((i) => i.quarter === selectedQuarter);
  }, [yearItems, selectedQuarter]);

  const filteredItems = useMemo(() => {
    return scopedPeriodItems.filter((i) => {
      if (billingFilter !== 'todos' && i.billingType !== billingFilter) return false;
      if (statusFilter !== 'todos' && i.status !== statusFilter) return false;
      return true;
    });
  }, [scopedPeriodItems, billingFilter, statusFilter]);

  const pendingToInvoiceItems = useMemo(
    () =>
      scopedPeriodItems
        .filter((i) => i.billingType === 'facturable' && isPendingStatus(i.status))
        .sort((a, b) => {
          // Priorizar devengadas primero
          if (a.status === 'devengada' && b.status !== 'devengada') return -1;
          if (b.status === 'devengada' && a.status !== 'devengada') return 1;
          return b.isoDate.localeCompare(a.isoDate);
        }),
    [scopedPeriodItems],
  );

  const issuedItems = useMemo(
    () =>
      scopedPeriodItems.filter(
        (i) =>
          i.billingType === 'facturable' &&
          (i.status === 'facturada' || i.status === 'cobrada'),
      ),
    [scopedPeriodItems],
  );

  const cashHistoryItems = useMemo(
    () => scopedPeriodItems.filter((i) => i.billingType === 'efectivo'),
    [scopedPeriodItems],
  );

  const totals = useMemo(() => {
    const facturables = scopedPeriodItems.filter((i) => i.billingType === 'facturable');
    const issued = facturables.filter(
      (i) => i.status === 'facturada' || i.status === 'cobrada',
    );
    const paid = facturables.filter((i) => i.status === 'cobrada');
    const pending = facturables.filter((i) => isPendingStatus(i.status));
    const devengadaPending = facturables.filter((i) => i.status === 'devengada');
    const cashItems = scopedPeriodItems.filter((i) => i.billingType === 'efectivo');
    const cashPaid = cashItems.filter((i) => i.status === 'cobrada');

    const baseIssued = issued.reduce((s, i) => s + i.base, 0);
    const basePaid = paid.reduce((s, i) => s + i.base, 0);
    const basePending = pending.reduce((s, i) => s + i.base, 0);
    const baseDevengadaPending = devengadaPending.reduce((s, i) => s + i.base, 0);
    const cashTotal = cashItems.reduce((s, i) => s + i.base, 0);
    const cashCollected = cashPaid.reduce((s, i) => s + i.base, 0);
    const ivaIssued = baseIssued * IVA_RATE;
    const irpfIssued = baseIssued * (irpfPercent / 100);
    const netEstimated = baseIssued - irpfIssued;
    const invoiceTotal = baseIssued + ivaIssued - irpfIssued;
    return {
      baseIssued,
      issuedCount: issued.length,
      basePaid,
      basePending,
      baseDevengadaPending,
      devengadaPendingCount: devengadaPending.length,
      pendingCount: pending.length,
      cashTotal,
      cashCollected,
      cashCount: cashItems.length,
      ivaIssued,
      irpfIssued,
      netEstimated,
      invoiceTotal,
    };
  }, [scopedPeriodItems, irpfPercent, IVA_RATE]);

  const threeMagnitudes = useMemo(() => {
    const matchesPeriod = (lead: LeadRecord) => {
      const rawDate =
        lead.acceptedQuoteDate ||
        lead.assignedDate ||
        lead.commissionPaidDate ||
        lead.updatedAt ||
        lead.createdAt;
      const qInfo = getQuarterInfo(rawDate);
      if (!qInfo) return false;
      if (qInfo.year !== selectedYear) return false;
      if (selectedQuarter !== 'todos' && qInfo.quarter !== selectedQuarter) return false;
      return true;
    };

    const periodWonLeads = leads.filter((l) => isLeadWon(l) && matchesPeriod(l));
    const periodLeadsWithCostOrIncidents = leads.filter((l) => matchesPeriod(l));

    let contractedValue = 0;
    let collabCollected = 0;
    let generatedCommission = 0;
    let accruedCommission = 0;
    let taxableBaseCollected = 0;

    const cashLimitExceededLeads: Array<{
      lead: LeadRecord;
      collabCash: number;
      commissionCash: number;
    }> = [];

    for (const lead of periodWonLeads) {
      const q = getLeadTotalQuote(lead);
      if (typeof q === 'number') contractedValue += q;
      const collabPays = parseCollabPayments(lead.collabPaymentsJson);
      collabCollected += sumCollabPayments(collabPays);
      const breakdown = getLeadHybridBreakdown(lead);
      accruedCommission += breakdown.totalAccrued;
      taxableBaseCollected += breakdown.totalTaxableBase;
      if (typeof lead.commissionAmount === 'number') generatedCommission += lead.commissionAmount;
    }

    let totalAcquisitionCost = 0;
    let openIncidentsCount = 0;
    let openIncidentsAmount = 0;
    let resolvedIncidentsCount = 0;
    const openIncidentLeads: { lead: LeadRecord; count: number; amount: number; types: string }[] = [];

    for (const lead of periodLeadsWithCostOrIncidents) {
      if (typeof lead.acquisitionCost === 'number' && Number.isFinite(lead.acquisitionCost)) {
        totalAcquisitionCost += lead.acquisitionCost;
      }
      const collabPays = parseCollabPayments(lead.collabPaymentsJson);
      const commPays = parseCommissionPayments(lead.commissionPaymentsJson);
      const collabCash = collabPays
        .filter((p) => p.method === 'efectivo')
        .reduce((s, p) => s + p.amount, 0);
      const commissionCash =
        commPays.length > 0
          ? commPays
              .filter((p) => p.paymentMethod === 'efectivo' || p.billingType === 'efectivo')
              .reduce((s, p) => s + p.amount, 0)
          : lead.commissionPaymentMethod === 'efectivo' ||
              lead.commissionBillingType === 'efectivo'
            ? (lead.commissionAmount || 0)
            : 0;
      if (collabCash >= cashLimitEur || commissionCash >= cashLimitEur) {
        cashLimitExceededLeads.push({
          lead,
          collabCash: Math.round(collabCash * 100) / 100,
          commissionCash: Math.round(commissionCash * 100) / 100,
        });
      }

      const incs = parseLeadIncidents(lead.incidentsJson);
      if (incs.length > 0) {
        const openIncs = incs.filter((i) => i.status === 'abierta');
        const resolvedIncs = incs.filter((i) => i.status === 'resuelta');
        resolvedIncidentsCount += resolvedIncs.length;
        if (openIncs.length > 0) {
          const amt = sumLeadIncidents(openIncs, 'abierta');
          openIncidentsCount += openIncs.length;
          openIncidentsAmount += amt;
          openIncidentLeads.push({
            lead,
            count: openIncs.length,
            amount: amt,
            types: Array.from(new Set(openIncs.map((i) => INCIDENT_TYPE_LABELS[i.type]))).join(', '),
          });
        }
      }
    }

    const totalPlatformCollected = totals.basePaid + totals.cashCollected;
    const totalPlatformBilled = totals.baseIssued + totals.cashTotal;
    const totalPlatformPending = Math.max(
      0,
      Math.round((Math.max(accruedCommission, generatedCommission) - totalPlatformCollected) * 100) / 100,
    );
    const collabPending = Math.max(0, Math.round((contractedValue - collabCollected) * 100) / 100);
    const realNetProfit = Math.round((totals.netEstimated + totals.cashTotal - totalAcquisitionCost) * 100) / 100;

    return {
      wonCount: periodWonLeads.length,
      contractedValue: Math.round(contractedValue * 100) / 100,
      collabCollected: Math.round(collabCollected * 100) / 100,
      taxableBaseCollected: Math.round(taxableBaseCollected * 100) / 100,
      collabPending,
      generatedCommission: Math.round(generatedCommission * 100) / 100,
      accruedCommission: Math.round(accruedCommission * 100) / 100,
      totalPlatformBilled: Math.round(totalPlatformBilled * 100) / 100,
      totalPlatformCollected: Math.round(totalPlatformCollected * 100) / 100,
      totalPlatformPending,
      totalAcquisitionCost: Math.round(totalAcquisitionCost * 100) / 100,
      realNetProfit,
      openIncidentsCount,
      openIncidentsAmount: Math.round(openIncidentsAmount * 100) / 100,
      resolvedIncidentsCount,
      openIncidentLeads,
      cashLimitExceededLeads,
    };
  }, [leads, selectedYear, selectedQuarter, totals, cashLimitEur]);

  const collaboratorSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        wonCount: number;
        contracted: number;
        collabCollected: number;
        accrued: number;
        invoiced: number;
        collected: number;
        pendingToInvoice: number;
        legacyCash: number;
        leads: LeadRecord[];
      }
    >();
    const matchesPeriod = (lead: LeadRecord) => {
      const rawDate =
        lead.acceptedQuoteDate ||
        lead.assignedDate ||
        lead.commissionPaidDate ||
        lead.updatedAt ||
        lead.createdAt;
      const qInfo = getQuarterInfo(rawDate);
      if (!qInfo) return false;
      if (qInfo.year !== selectedYear) return false;
      if (selectedQuarter !== 'todos' && qInfo.quarter !== selectedQuarter) return false;
      return true;
    };

    for (const lead of leads) {
      if (!matchesPeriod(lead)) continue;
      const won = isLeadWon(lead);
      const commPayments = parseCommissionPayments(lead.commissionPaymentsJson);
      if (!won && commPayments.length === 0) continue;
      const key = (lead.collaboratorId || lead.collaboratorName || 'sin_colaborador').trim().toLowerCase();
      const name = lead.collaboratorName?.trim() || 'Sin colaborador asignado';
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          name,
          wonCount: 0,
          contracted: 0,
          collabCollected: 0,
          accrued: 0,
          invoiced: 0,
          collected: 0,
          pendingToInvoice: 0,
          legacyCash: 0,
          leads: [],
        };
        map.set(key, group);
      }
      group.leads.push(lead);
      if (won) {
        group.wonCount += 1;
        group.contracted += getLeadTotalQuote(lead) ?? 0;
      }
      group.collabCollected += sumCollabPayments(parseCollabPayments(lead.collabPaymentsJson));
      const accrued = getLeadAccruedCommission(lead);
      group.accrued += accrued;

      if (commPayments.length > 0) {
        for (const p of commPayments) {
          if (p.billingType === 'efectivo') {
            group.legacyCash += p.amount;
          } else {
            if (p.status === 'facturada' || p.status === 'cobrada') group.invoiced += p.amount;
            if (p.status === 'cobrada') group.collected += p.amount;
            if (isPendingStatus(p.status)) group.pendingToInvoice += p.amount;
          }
        }
      } else if (typeof lead.commissionAmount === 'number') {
        if (lead.commissionBillingType === 'efectivo') {
          group.legacyCash += lead.commissionAmount;
        } else {
          if (lead.commissionStatus === 'facturada' || lead.commissionStatus === 'cobrada') {
            group.invoiced += lead.commissionAmount;
          }
          if (lead.commissionStatus === 'cobrada') {
            group.collected += lead.commissionAmount;
          }
          if (!lead.commissionStatus || isPendingStatus(lead.commissionStatus)) {
            group.pendingToInvoice += lead.commissionAmount;
          }
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.accrued - a.accrued || b.invoiced - a.invoiced);
  }, [leads, selectedYear, selectedQuarter]);

  const tableTotals = useMemo(() => {
    let base = 0;
    let iva = 0;
    let irpf = 0;
    let net = 0;
    for (const item of filteredItems) {
      const isFacturable = item.billingType === 'facturable';
      const itemIva = isFacturable ? item.base * IVA_RATE : 0;
      const itemIrpf = isFacturable ? item.base * (irpfPercent / 100) : 0;
      base += item.base;
      iva += itemIva;
      irpf += itemIrpf;
      net += item.base - itemIrpf;
    }
    return { base, iva, irpf, net };
  }, [filteredItems, irpfPercent]);

  const toggleBreakdown = (panel: Exclude<BreakdownPanel, null>, quarter?: 1 | 2 | 3 | 4) => {
    if (quarter !== undefined) {
      setSelectedQuarter(quarter);
      setActiveBreakdown(panel);
      window.setTimeout(() => {
        detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
      return;
    }
    setActiveBreakdown((prev) => {
      const next = prev === panel ? null : panel;
      if (next) {
        window.setTimeout(() => {
          detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 50);
      }
      return next;
    });
  };

  const handleMarkInvoiced = async (item: BillingEntry) => {
    setSavingInvoice(true);
    try {
      const today = getTodayMadridIso();
      const inv = draftInvoiceNum.trim();
      const lead = item.lead;

      if (item.paymentId || item.isRemainder) {
        const currentPayments = parseCommissionPayments(lead.commissionPaymentsJson);
        let nextPayments: CommissionPayment[];
        if (item.paymentId) {
          nextPayments = currentPayments.map((p) =>
            p.id === item.paymentId
              ? { ...p, status: 'facturada', invoiceNumber: inv || p.invoiceNumber }
              : p,
          );
        } else {
          nextPayments = [
            ...currentPayments,
            {
              id: createClientItemId('pag'),
              date: today,
              amount: item.base,
              billingType: 'facturable',
              paymentMethod: lead.commissionPaymentMethod || 'transferencia',
              status: 'facturada',
              ...(inv ? { invoiceNumber: inv } : {}),
              note: 'Resto certificado',
            },
          ];
        }
        const serialized = serializeCommissionPayments(nextPayments);
        const overall = deriveOverallCommissionStatus(lead.commissionAmount, nextPayments, 'facturada');
        await updateAdminLead(lead.id, {
          referenceId: lead.referenceId,
          commissionPaymentsJson: serialized,
          commissionStatus: overall,
        });
        onLeadUpdated({
          ...lead,
          commissionPaymentsJson: serialized,
          commissionStatus: overall,
          updatedAt: new Date(),
        });
      } else {
        await updateAdminLead(lead.id, {
          referenceId: lead.referenceId,
          commissionStatus: 'facturada',
          commissionPaidDate: lead.commissionPaidDate || today,
          invoiceNumber: inv || null,
        });
        onLeadUpdated({
          ...lead,
          commissionStatus: 'facturada',
          commissionPaidDate: lead.commissionPaidDate || today,
          invoiceNumber: inv,
          updatedAt: new Date(),
        });
      }
      setInvoicingEntryKey(null);
      setDraftInvoiceNum('');
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleMarkCollected = async (item: BillingEntry) => {
    setMarkingPaidKey(item.entryKey);
    try {
      const today = getTodayMadridIso();
      const lead = item.lead;

      if (item.paymentId || item.isRemainder) {
        const currentPayments = parseCommissionPayments(lead.commissionPaymentsJson);
        const nextPayments: CommissionPayment[] = item.paymentId
          ? currentPayments.map((p) => (p.id === item.paymentId ? { ...p, status: 'cobrada' } : p))
          : [
              ...currentPayments,
              {
                id: createClientItemId('pag'),
                date: today,
                amount: item.base,
                billingType: 'facturable',
                paymentMethod: lead.commissionPaymentMethod || 'transferencia',
                status: 'cobrada',
                note: 'Cobro resto',
              },
            ];
        const serialized = serializeCommissionPayments(nextPayments);
        const overall = deriveOverallCommissionStatus(lead.commissionAmount, nextPayments, 'cobrada');
        await updateAdminLead(lead.id, {
          referenceId: lead.referenceId,
          commissionPaymentsJson: serialized,
          commissionStatus: overall,
        });
        onLeadUpdated({
          ...lead,
          commissionPaymentsJson: serialized,
          commissionStatus: overall,
          updatedAt: new Date(),
        });
      } else {
        await updateAdminLead(lead.id, {
          referenceId: lead.referenceId,
          commissionStatus: 'cobrada',
          commissionPaidDate: lead.commissionPaidDate || today,
        });
        onLeadUpdated({
          ...lead,
          commissionStatus: 'cobrada',
          commissionPaidDate: lead.commissionPaidDate || today,
          updatedAt: new Date(),
        });
      }
    } finally {
      setMarkingPaidKey(null);
    }
  };

  const handleExport = () => {
    const rows = filteredItems.map((i) => {
      const isFacturable = i.billingType === 'facturable';
      const ivaAmount = isFacturable ? i.base * IVA_RATE : 0;
      const irpfAmount = isFacturable ? i.base * (irpfPercent / 100) : 0;
      const snapshot = parseCommissionTermsSnapshot(i.lead.commissionTermsSnapshotJson);
      const breakdown = getLeadHybridBreakdown(i.lead);
      return {
        quarter: `${i.year}-${i.quarterKey}`,
        date: i.isoDate,
        billingType: COMMISSION_BILLING_TYPE_LABELS[i.billingType],
        paymentMethod: i.paymentMethod
          ? COMMISSION_PAYMENT_METHOD_LABELS[i.paymentMethod]
          : '',
        legacyTag: i.billingType === 'efectivo' ? 'HISTORICO_SIN_FACTURA_REVISAR' : '',
        invoiceNumber: i.invoiceNumber,
        referenceId: i.lead.referenceId,
        collaboratorName: i.lead.collaboratorName || '',
        serviceType: i.entryLabel ? `${i.lead.serviceType} (${i.entryLabel})` : i.lead.serviceType,
        commissionMode: COMMISSION_MODE_LABELS[i.lead.commissionMode || 'porcentaje'],
        tierLabel: i.lead.commissionTierLabel || snapshot?.tierLabel || '',
        fixedFee: snapshot?.fixedFee ?? i.lead.commissionFixedAmount,
        variablePercent: snapshot?.variablePercent ?? i.lead.commissionPercent,
        snapshotSource: snapshot ? SNAPSHOT_SOURCE_LABELS[snapshot.source] : '',
        overrideReason: i.lead.commissionOverrideReason || snapshot?.overrideReason || '',
        totalQuote: i.totalQuote,
        collabCollected: sumCollabPayments(parseCollabPayments(i.lead.collabPaymentsJson)),
        taxableBaseCollected: breakdown.totalTaxableBase,
        accruedCommission: breakdown.totalAccrued,
        acquisitionCost: i.lead.acquisitionCost,
        baseAmount: i.base,
        ivaAmount,
        irpfAmount,
        netAmount: i.base - irpfAmount,
        status: COMMISSION_STATUS_LABELS[i.status],
      };
    });
    const label =
      selectedQuarter === 'todos' ? `${selectedYear}` : `${selectedYear}-T${selectedQuarter}`;
    exportBillingToCsv(rows, label, siteConfig.brandName);
  };

  const periodLabel =
    selectedQuarter === 'todos' ? `Año ${selectedYear}` : `${selectedYear} · T${selectedQuarter}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border border-[#C69A57]/40 bg-[#faf7f1] p-4 text-xs text-[#5a4218]">
        <div className="flex items-start gap-2.5">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6328]" />
          <div className="space-y-1">
            <p className="font-semibold text-[#14263D]">
              Preparación fiscal · Facturación obligatoria de comisiones híbridas (fijo + %)
            </p>
            <p className="leading-relaxed">
              Toda nueva comisión comercial debe documentarse y facturarse, con independencia del
              medio de pago (transferencia, tarjeta, Bizum o efectivo &lt; {formatEur(cashLimitEur)}).
              Las previsiones de IVA ({vatRatePercent}%) e IRPF se calculan sobre registros{' '}
              <strong>Con factura</strong>. Los registros antiguos sin factura se conservan solo
              como histórico heredado para revisión con tu asesor fiscal.
            </p>
          </div>
        </div>
      </div>

      {opsSettings && onNewInvoice && onRectifyInvoice && onInvoicesChanged && onNotify && (
        <InvoicesLedgerSection
          invoices={invoices}
          settings={opsSettings}
          canManageBilling={canManageBilling}
          onNewInvoice={onNewInvoice}
          onEditDraft={onEditDraft}
          onRectifyInvoice={onRectifyInvoice}
          onInvoicesChanged={onInvoicesChanged}
          onNotify={onNotify}
        />
      )}

      {/* Filters toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#14263D]/12 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#14263D]">
            Ejercicio
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D]"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-center border border-[#14263D]/20 bg-[#F5F6F7] p-0.5 text-xs">
            {(['todos', 1, 2, 3, 4] as const).map((q) => (
              <button
                key={String(q)}
                type="button"
                onClick={() => setSelectedQuarter(q)}
                className={`cursor-pointer px-2.5 py-1 font-semibold transition-colors ${
                  selectedQuarter === q
                    ? 'bg-[#14263D] text-white'
                    : 'text-[#5a6470] hover:text-[#14263D]'
                }`}
              >
                {q === 'todos' ? 'Todo' : `T${q}`}
              </button>
            ))}
          </div>

          <select
            value={billingFilter}
            onChange={(e) => setBillingFilter(e.target.value as typeof billingFilter)}
            className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D]"
          >
            <option value="todos">Todos los regímenes</option>
            <option value="facturable">Con factura (vigente)</option>
            <option value="efectivo">Histórico heredado (s/f)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D]"
          >
            <option value="todos">Todos los estados</option>
            <option value="pendiente_devengo">Pendiente de devengo</option>
            <option value="devengada">Devengada</option>
            <option value="facturada">Facturada</option>
            <option value="cobrada">Cobrada</option>
            <option value="pendiente">Pendiente (heredado)</option>
          </select>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#14263D]">IRPF:</span>
            <div className="flex items-center border border-[#14263D]/20 bg-[#F5F6F7] p-0.5">
              {IRPF_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setIrpfPercent(rate)}
                  className={`cursor-pointer px-2 py-1 text-xs font-semibold tabular-nums transition-colors ${
                    irpfPercent === rate
                      ? 'bg-[#005AA7] text-white'
                      : 'text-[#5a6470] hover:text-[#14263D]'
                  }`}
                >
                  {rate}%
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExport}
          disabled={filteredItems.length === 0}
          className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV para gestor
        </button>
      </div>

      {/* 3 separated magnitudes + Profitability & Incidents overview */}
      <section className="space-y-3 border border-[#14263D]/15 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
              Control financiero separado · {periodLabel}
            </h3>
            <p className="text-[11px] text-[#5a6470]">
              Tres magnitudes distintas para no mezclar el volumen de obra con lo cobrado por el
              colaborador ni con los ingresos propios de {siteConfig.brandName}.
            </p>
          </div>
          <span className="border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1 text-[11px] font-semibold text-[#14263D] tabular-nums">
            {threeMagnitudes.wonCount}{' '}
            {threeMagnitudes.wonCount === 1 ? 'obra ganada' : 'obras ganadas'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="border-l-4 border-[#14263D] bg-[#F5F6F7] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#5a6470]">
              1. Valor de reformas contratadas
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#14263D]">
              {formatEur(threeMagnitudes.contractedValue)}
            </p>
            <p className="mt-1 text-[11px] text-[#5a6470]">
              Presupuestos aceptados + ampliaciones (no es ingreso de {siteConfig.brandName})
            </p>
          </div>

          <div className="border-l-4 border-[#005AA7] bg-[#f4f8fc] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#005AA7]">
              2. Cobrado por colaboradores
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#005AA7]">
              {formatEur(threeMagnitudes.collabCollected)}
            </p>
            <p className="mt-1 text-[11px] text-[#5a6470] tabular-nums">
              Base imp. (s/IVA): {formatEur(threeMagnitudes.taxableBaseCollected)} · Pend.:{' '}
              {formatEur(threeMagnitudes.collabPending)}
            </p>
          </div>

          <div className="border-l-4 border-[#C69A57] bg-[#faf7f1] p-3.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#8a6328]">
              3. Ingresos de {siteConfig.brandName}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#14263D]">
              {formatEur(threeMagnitudes.totalPlatformCollected)}
              <span className="ml-1.5 text-xs font-semibold text-[#15803d]">cobrado</span>
            </p>
            <p className="mt-1 text-[11px] text-[#5a6470] tabular-nums">
              Devengada real: <strong>{formatEur(threeMagnitudes.accruedCommission)}</strong> · Est.:{' '}
              {formatEur(threeMagnitudes.generatedCommission)} · Fact.:{' '}
              {formatEur(threeMagnitudes.totalPlatformBilled)}
            </p>
          </div>

          <div
            className={`border-l-4 p-3.5 ${
              threeMagnitudes.realNetProfit < 0
                ? 'border-[#9b1c1c] bg-[#fef2f2]'
                : 'border-[#15803d] bg-[#f4fbf6]'
            }`}
          >
            <p
              className={`text-[10px] font-bold uppercase tracking-wide ${
                threeMagnitudes.realNetProfit < 0 ? 'text-[#9b1c1c]' : 'text-[#15803d]'
              }`}
            >
              Rentabilidad neta real
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#14263D]">
              {formatEur(threeMagnitudes.realNetProfit)}
            </p>
            <p className="mt-1 text-[11px] text-[#5a6470] tabular-nums">
              Costes captación/gestión: −{formatEur(threeMagnitudes.totalAcquisitionCost)}
            </p>
          </div>
        </div>

        {threeMagnitudes.cashLimitExceededLeads.length > 0 && (
          <div className="border border-[#9b1c1c]/35 bg-[#fef2f2] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#9b1c1c]">
                <Banknote className="h-4 w-4" />
                Alerta límite en efectivo (≥ {formatEur(cashLimitEur)}, Ley 7/2012):{' '}
                {threeMagnitudes.cashLimitExceededLeads.length}{' '}
                {threeMagnitudes.cashLimitExceededLeads.length === 1 ? 'proyecto' : 'proyectos'}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {threeMagnitudes.cashLimitExceededLeads.map(({ lead, collabCash, commissionCash }) => (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="cursor-pointer border border-[#9b1c1c]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#faf7f1]"
                >
                  <span className="font-mono text-[#005AA7]">{lead.referenceId}</span> ·{' '}
                  {collabCash >= cashLimitEur
                    ? `Efectivo colab.: ${formatEur(collabCash)}`
                    : `Efectivo comisión: ${formatEur(commissionCash)}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {(threeMagnitudes.openIncidentsCount > 0 || threeMagnitudes.resolvedIncidentsCount > 0) && (
          <div className="border border-[#9b1c1c]/25 bg-[#fef8f8] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#9b1c1c]">
                <AlertTriangle className="h-4 w-4" />
                Incidencias en {periodLabel}: {threeMagnitudes.openIncidentsCount} abiertas
                {threeMagnitudes.openIncidentsAmount > 0
                  ? ` (${formatEur(threeMagnitudes.openIncidentsAmount)})`
                  : ''}{' '}
                · {threeMagnitudes.resolvedIncidentsCount} resueltas
              </span>
            </div>
            {threeMagnitudes.openIncidentLeads.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {threeMagnitudes.openIncidentLeads.map((item) => (
                  <button
                    key={item.lead.id}
                    type="button"
                    onClick={() => onOpenLead(item.lead)}
                    className="cursor-pointer border border-[#9b1c1c]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#fef2f2]"
                  >
                    <span className="font-mono text-[#005AA7]">{item.lead.referenceId}</span> ·{' '}
                    {item.types} ({item.count}
                    {item.amount > 0 ? ` · ${formatEur(item.amount)}` : ''})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Collapsible grouping by collaborator */}
      <section className="border border-[#14263D]/12 bg-white">
        <button
          type="button"
          onClick={() => setShowCollabGrouping((v) => !v)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F5F6F7]"
        >
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#14263D]">
            <Building2 className="h-4 w-4 text-[#005AA7]" />
            Resumen agrupado por colaborador · {periodLabel} ({collaboratorSummary.length})
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[#5a6470] transition-transform ${
              showCollabGrouping ? 'rotate-180' : ''
            }`}
          />
        </button>
        {showCollabGrouping && (
          <div className="overflow-x-auto border-t border-[#14263D]/10">
            {collaboratorSummary.length === 0 ? (
              <p className="px-4 py-5 text-xs text-[#5a6470]">
                No hay operaciones por colaborador en {periodLabel}.
              </p>
            ) : (
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[#14263D]/10 bg-[#F5F6F7] text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  <tr>
                    <th className="px-4 py-2.5">Colaborador</th>
                    <th className="px-4 py-2.5 text-center">Obras</th>
                    <th className="px-4 py-2.5 text-right">Devengada</th>
                    <th className="px-4 py-2.5 text-right">Facturada</th>
                    <th className="px-4 py-2.5 text-right">Cobrada</th>
                    <th className="px-4 py-2.5 text-right">Pend. facturar</th>
                    <th className="px-4 py-2.5 text-right">Histórico s/f</th>
                    <th className="px-4 py-2.5">Proyectos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14263D]/10">
                  {collaboratorSummary.map((c) => (
                    <tr key={c.key} className="hover:bg-[#F5F6F7]">
                      <td className="px-4 py-2.5 font-semibold text-[#14263D]">{c.name}</td>
                      <td className="px-4 py-2.5 text-center tabular-nums">{c.wonCount}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#8a6328]">
                        {formatEur(c.accrued)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#005AA7]">
                        {formatEur(c.invoiced)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#15803d]">
                        {formatEur(c.collected)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#8a6328]">
                        {formatEur(c.pendingToInvoice)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#9b1c1c]">
                        {c.legacyCash > 0 ? formatEur(c.legacyCash) : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {c.leads.slice(0, 5).map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => onOpenLead(l)}
                              className="cursor-pointer border border-[#14263D]/15 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#005AA7] hover:bg-[#e6f0fa]"
                            >
                              {l.referenceId}
                            </button>
                          ))}
                          {c.leads.length > 5 && (
                            <span className="text-[10px] text-[#5a6470]">
                              +{c.leads.length - 5}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      {/* KPI cards — all interactive for detailed histories */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => toggleBreakdown('issued')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'issued'
              ? 'border-[#14263D] bg-[#eef2f6] ring-2 ring-[#14263D]/20'
              : 'border-[#14263D]/12 bg-white hover:border-[#14263D]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
              Facturado + cobrado
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#5a6470] transition-transform ${
                activeBreakdown === 'issued' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
            {formatEur(totals.baseIssued)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#15803d] underline tabular-nums">
            Ver {totals.issuedCount} {totals.issuedCount === 1 ? 'factura' : 'facturas'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => toggleBreakdown('iva')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'iva'
              ? 'border-[#005AA7] bg-[#e6f0fa] ring-2 ring-[#005AA7]/25'
              : 'border-[#14263D]/12 bg-white hover:border-[#005AA7]/45'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
              IVA repercutido ({vatRatePercent}%)
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#005AA7] transition-transform ${
                activeBreakdown === 'iva' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#005AA7]">
            {formatEur(totals.ivaIssued)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#005AA7] underline">
            Ver desglose IVA
          </p>
        </button>

        <button
          type="button"
          onClick={() => toggleBreakdown('irpf')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'irpf'
              ? 'border-[#8a6328] bg-[#f7eedc] ring-2 ring-[#C69A57]/35'
              : 'border-[#14263D]/12 bg-white hover:border-[#C69A57]/60'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
              IRPF est. ({irpfPercent}%)
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#8a6328] transition-transform ${
                activeBreakdown === 'irpf' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#8a6328]">
            {formatEur(totals.irpfIssued)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#8a6328] underline">
            Ver desglose IRPF
          </p>
        </button>

        <div className="border border-[#15803d]/25 bg-[#f4fbf6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#15803d]">
            Neto estimado
          </p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
            {formatEur(totals.netEstimated)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5a6470] tabular-nums">
            Cobrado: {formatEur(totals.basePaid)}
          </p>
        </div>

        {/* Clickable pending to invoice card */}
        <button
          type="button"
          onClick={() => toggleBreakdown('pending')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'pending'
              ? 'border-[#8a6328] bg-[#f7eedc] ring-2 ring-[#C69A57]/40'
              : 'border-[#C69A57]/45 bg-[#faf7f1] hover:border-[#8a6328]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
              Pendiente de facturar
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#8a6328] transition-transform ${
                activeBreakdown === 'pending' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
            {formatEur(totals.basePending)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#8a6328] underline">
            Ver {totals.pendingCount} {totals.pendingCount === 1 ? 'obra' : 'obras'}
            {totals.devengadaPendingCount > 0
              ? ` (${totals.devengadaPendingCount} dev.)`
              : ''}
          </p>
        </button>

        {/* Legacy non-invoiced cash history card (read-only) */}
        <button
          type="button"
          onClick={() => toggleBreakdown('cash')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'cash'
              ? 'border-[#9b1c1c] bg-[#fef2f2] ring-2 ring-[#9b1c1c]/20'
              : 'border-[#9b1c1c]/25 bg-[#fef8f8] hover:border-[#9b1c1c]/50'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9b1c1c]">
              Histórico heredado (s/f)
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#9b1c1c] transition-transform ${
                activeBreakdown === 'cash' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
            {formatEur(totals.cashTotal)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#9b1c1c] underline">
            Revisar {totals.cashCount} {totals.cashCount === 1 ? 'registro' : 'registros'}
          </p>
        </button>
      </div>

      {/* Expandable detailed breakdown container */}
      {activeBreakdown && (
        <div ref={detailSectionRef}>
          {/* 1. PENDING TO INVOICE */}
          {activeBreakdown === 'pending' && (
            <section className="border-2 border-[#C69A57] bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-[#C69A57]/30 bg-[#faf7f1] px-5 py-3">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#8a6328]" />
                  <h3 className="text-sm font-bold text-[#14263D]">
                    Pendiente de facturar · {periodLabel} ({pendingToInvoiceItems.length}{' '}
                    {pendingToInvoiceItems.length === 1 ? 'obra' : 'obras'} ·{' '}
                    <span className="tabular-nums">{formatEur(totals.basePending)}</span> base)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveBreakdown(null)}
                  className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
                  aria-label="Cerrar desglose pendiente"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {pendingToInvoiceItems.length === 0 ? (
                <div className="flex items-center gap-2 px-5 py-6 text-xs text-[#15803d]">
                  <CheckCircle2 className="h-4 w-4" />
                  No hay comisiones facturables pendientes de emitir en este periodo.
                </div>
              ) : (
                <ul className="divide-y divide-[#14263D]/10">
                  {pendingToInvoiceItems.map((item) => {
                    const isInvoicing = invoicingEntryKey === item.entryKey;
                    const quoteDisplay =
                      typeof item.totalQuote === 'number'
                        ? item.totalQuote
                        : item.lead.quoteAmount;
                    const waUrl = item.collab
                      ? `https://wa.me/${formatPhoneForWa(item.collab.phone)}?text=${encodeURIComponent(
                          `Hola ${item.collab.contactName.split(' ')[0] || item.collab.companyName}, respecto a la obra ${item.lead.referenceId} (${item.lead.serviceType} en ${item.lead.location})${item.entryLabel ? ` - ${item.entryLabel}` : ''}, ¿me confirmas los datos fiscales para emitir la factura de la comisión (${formatEur(item.base)} + IVA)?`,
                        )}`
                      : null;
                    return (
                      <li key={item.entryKey} className="space-y-3 px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenLead(item.lead)}
                                className="cursor-pointer font-mono text-xs font-bold text-[#005AA7] hover:underline"
                              >
                                {item.lead.referenceId}
                              </button>
                              <span className="text-sm font-bold text-[#14263D]">
                                Facturar a: {item.lead.collaboratorName || 'Sin colaborador asignado'}
                              </span>
                              <span className="text-xs text-[#5a6470]">· {item.quarterKey}</span>
                              <span
                                className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                                  item.status === 'devengada'
                                    ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                                    : 'border-[#C69A57]/40 bg-[#faf7f1] text-[#8a6328]'
                                }`}
                              >
                                {COMMISSION_STATUS_LABELS[item.status]}
                              </span>
                              {item.entryLabel && (
                                <span
                                  className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    item.isRemainder
                                      ? 'border-[#C69A57]/45 bg-[#faf7f1] text-[#8a6328]'
                                      : 'border-[#005AA7]/25 bg-[#e6f0fa] text-[#005AA7]'
                                  }`}
                                >
                                  {item.entryLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#333333]">
                              Obra: <strong>{item.lead.serviceType}</strong> en {item.lead.location} ·
                              Cliente: {item.lead.name}
                              {typeof quoteDisplay === 'number'
                                ? ` · Presupuesto: ${formatEur(quoteDisplay)}${
                                    item.addonsCount > 0 ? ` (+${item.addonsCount} ext.)` : ''
                                  }`
                                : ''}
                              {typeof item.lead.commissionPercent === 'number'
                                ? ` (${item.lead.commissionPercent}%)`
                                : ''}
                            </p>
                            {item.collab && (
                              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[#5a6470]">
                                <span>Contacto: {item.collab.contactName}</span>
                                <a
                                  href={`tel:${item.collab.phone}`}
                                  className="inline-flex items-center gap-1 font-semibold text-[#14263D] hover:underline"
                                >
                                  <Phone className="h-3 w-3" />
                                  {item.collab.phone}
                                </a>
                                <a
                                  href={`mailto:${item.collab.email}`}
                                  className="inline-flex items-center gap-1 font-semibold text-[#005AA7] hover:underline"
                                >
                                  <Mail className="h-3 w-3" />
                                  {item.collab.email}
                                </a>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-[#15803d] hover:underline"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    Pedir datos fiscales WA
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <div className="text-right tabular-nums">
                              <p className="text-base font-bold text-[#14263D]">
                                {formatEur(item.base)}
                              </p>
                              <p className="text-[11px] text-[#5a6470]">
                                + IVA 21%: {formatEur(item.base * IVA_RATE)}
                              </p>
                            </div>
                            {!isInvoicing && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenLead(item.lead)}
                                  className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                                >
                                  Abrir ficha
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInvoicingEntryKey(item.entryKey);
                                    setDraftInvoiceNum(item.invoiceNumber || '');
                                  }}
                                  className="cursor-pointer bg-[#14263D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                                >
                                  Marcar facturada
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {isInvoicing && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-[#14263D]/10 pt-3">
                            <input
                              type="text"
                              value={draftInvoiceNum}
                              onChange={(e) => setDraftInvoiceNum(e.target.value)}
                              placeholder="Nº de factura (ej. 2026-001)"
                              className="w-56 border border-[#14263D]/20 bg-white px-2.5 py-1.5 font-mono text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingInvoice}
                              onClick={() => void handleMarkInvoiced(item)}
                              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#15803d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                            >
                              {savingInvoice && <Loader2 className="h-3 w-3 animate-spin" />}
                              Guardar factura
                            </button>
                            <button
                              type="button"
                              onClick={() => setInvoicingEntryKey(null)}
                              className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#5a6470]"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* 2. ISSUED INVOICES / IVA / IRPF */}
          {(activeBreakdown === 'issued' ||
            activeBreakdown === 'iva' ||
            activeBreakdown === 'irpf') && (
            <section
              className={`border-2 bg-white shadow-sm ${
                activeBreakdown === 'iva'
                  ? 'border-[#005AA7]'
                  : activeBreakdown === 'irpf'
                    ? 'border-[#C69A57]'
                    : 'border-[#14263D]'
              }`}
            >
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 ${
                  activeBreakdown === 'iva'
                    ? 'border-[#005AA7]/25 bg-[#e6f0fa]'
                    : activeBreakdown === 'irpf'
                      ? 'border-[#C69A57]/35 bg-[#faf7f1]'
                      : 'border-[#14263D]/15 bg-[#eef2f6]'
                }`}
              >
                <div className="flex items-center gap-2">
                  {activeBreakdown === 'iva' ? (
                    <Percent className="h-4 w-4 text-[#005AA7]" />
                  ) : activeBreakdown === 'irpf' ? (
                    <Percent className="h-4 w-4 text-[#8a6328]" />
                  ) : (
                    <Receipt className="h-4 w-4 text-[#14263D]" />
                  )}
                  <h3 className="text-sm font-bold text-[#14263D]">
                    {activeBreakdown === 'iva'
                      ? `Desglose IVA repercutido (21%) · ${periodLabel}`
                      : activeBreakdown === 'irpf'
                        ? `Desglose retención IRPF (${irpfPercent}%) · ${periodLabel}`
                        : `Historial facturado y cobrado · ${periodLabel}`}{' '}
                    ({issuedItems.length} {issuedItems.length === 1 ? 'factura' : 'facturas'})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveBreakdown(null)}
                  className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
                  aria-label="Cerrar desglose fiscal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Fiscal summary strip */}
              <div className="grid grid-cols-2 gap-3 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3 text-xs sm:grid-cols-4 tabular-nums">
                <div>
                  <span className="text-[#5a6470]">Base imponible</span>
                  <p className="text-sm font-bold text-[#14263D]">{formatEur(totals.baseIssued)}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">IVA repercutido (21%)</span>
                  <p className="text-sm font-bold text-[#005AA7]">{formatEur(totals.ivaIssued)}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">IRPF estimado ({irpfPercent}%)</span>
                  <p className="text-sm font-bold text-[#8a6328]">{formatEur(totals.irpfIssued)}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Total líquido factura</span>
                  <p className="text-sm font-bold text-[#15803d]">
                    {formatEur(totals.invoiceTotal)}
                  </p>
                </div>
              </div>

              {issuedItems.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#5a6470]">
                  Todavía no hay facturas emitidas o cobradas en {periodLabel}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead className="border-b border-[#14263D]/12 bg-white text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                      <tr>
                        <th className="px-4 py-2.5">Fecha / Trim.</th>
                        <th className="px-4 py-2.5">Nº Factura</th>
                        <th className="px-4 py-2.5">Obra / Cliente</th>
                        <th className="px-4 py-2.5">Colaborador</th>
                        <th className="px-4 py-2.5 text-right">Base imp.</th>
                        <th className="px-4 py-2.5 text-right">IVA 21%</th>
                        <th className="px-4 py-2.5 text-right">IRPF {irpfPercent}%</th>
                        <th className="px-4 py-2.5 text-right">Total factura</th>
                        <th className="px-4 py-2.5 text-right">Estado / Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#14263D]/10">
                      {issuedItems.map((item) => {
                        const iva = item.base * IVA_RATE;
                        const irpf = item.base * (irpfPercent / 100);
                        const totalFac = item.base + iva - irpf;
                        return (
                          <tr key={item.entryKey} className="hover:bg-[#F5F6F7]">
                            <td className="px-4 py-2.5 tabular-nums">
                              <div className="font-semibold text-[#14263D]">{item.dateLabel}</div>
                              <div className="text-[10px] text-[#5a6470]">{item.quarterKey}</div>
                            </td>
                            <td className="px-4 py-2.5 font-mono font-bold text-[#14263D]">
                              {item.invoiceNumber || 'Sin nº'}
                            </td>
                            <td className="px-4 py-2.5">
                              <button
                                type="button"
                                onClick={() => onOpenLead(item.lead)}
                                className="cursor-pointer font-mono font-bold text-[#005AA7] hover:underline"
                              >
                                {item.lead.referenceId}
                              </button>
                              <div className="text-[11px] text-[#5a6470]">
                                {item.lead.serviceType} · {item.lead.name}
                              </div>
                              {item.entryLabel && (
                                <div className="text-[10px] font-semibold text-[#005AA7]">
                                  {item.entryLabel}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-[#14263D]">
                              {item.lead.collaboratorName || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#14263D]">
                              {formatEur(item.base)}
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right tabular-nums ${
                                activeBreakdown === 'iva'
                                  ? 'font-bold text-[#005AA7] bg-[#e6f0fa]/50'
                                  : 'text-[#005AA7]'
                              }`}
                            >
                              {formatEur(iva)}
                            </td>
                            <td
                              className={`px-4 py-2.5 text-right tabular-nums ${
                                activeBreakdown === 'irpf'
                                  ? 'font-bold text-[#8a6328] bg-[#faf7f1]'
                                  : 'text-[#8a6328]'
                              }`}
                            >
                              -{formatEur(irpf)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[#14263D]">
                              {formatEur(totalFac)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {item.status === 'cobrada' ? (
                                <span className="inline-block border border-[#15803d]/25 bg-[#f4fbf6] px-2 py-0.5 text-[10px] font-semibold text-[#15803d]">
                                  Cobrada
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={markingPaidKey === item.entryKey}
                                  onClick={() => void handleMarkCollected(item)}
                                  className="inline-flex cursor-pointer items-center gap-1 bg-[#15803d] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                                >
                                  {markingPaidKey === item.entryKey && (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  )}
                                  Marcar cobrada
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* 3. LEGACY NON-INVOICED HISTORY (READ-ONLY) */}
          {activeBreakdown === 'cash' && (
            <section className="border-2 border-[#9b1c1c]/50 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9b1c1c]/20 bg-[#fef2f2] px-5 py-3">
                <div className="flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-[#9b1c1c]" />
                  <h3 className="text-sm font-bold text-[#9b1c1c]">
                    Histórico heredado (sin factura — revisar con asesor) · {periodLabel} (
                    {cashHistoryItems.length}{' '}
                    {cashHistoryItems.length === 1 ? 'registro' : 'registros'} ·{' '}
                    <span className="tabular-nums">{formatEur(totals.cashTotal)}</span>)
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setBillingFilter((prev) => (prev === 'efectivo' ? 'todos' : 'efectivo'))
                    }
                    className="cursor-pointer border border-[#9b1c1c]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#9b1c1c] hover:bg-[#faf7f1]"
                  >
                    {billingFilter === 'efectivo'
                      ? 'Mostrar todo en tabla'
                      : 'Filtrar tabla histórico s/f'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveBreakdown(null)}
                    className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
                    aria-label="Cerrar histórico heredado"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3 text-xs sm:grid-cols-3 tabular-nums">
                <div>
                  <span className="text-[#5a6470]">Total histórico heredado (s/f)</span>
                  <p className="text-sm font-bold text-[#14263D]">{formatEur(totals.cashTotal)}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Registrado como cobrado</span>
                  <p className="text-sm font-bold text-[#15803d]">
                    {formatEur(totals.cashCollected)}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Pendiente de regularizar</span>
                  <p className="text-sm font-bold text-[#9b1c1c]">
                    {formatEur(Math.max(0, totals.cashTotal - totals.cashCollected))}
                  </p>
                </div>
              </div>

              <p className="border-b border-[#9b1c1c]/15 bg-[#faf7f1] px-5 py-2 text-[11px] text-[#5a4218]">
                Vista de <strong>solo lectura</strong> para registros antiguos creados antes de la
                obligación de facturar todas las comisiones comerciales. No se permite crear nuevos
                registros sin factura; consulta con tu asesor fiscal su regularización.
              </p>

              {cashHistoryItems.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#5a6470]">
                  No hay registros históricos heredados sin factura en {periodLabel}.
                </div>
              ) : (
                <ul className="divide-y divide-[#14263D]/10">
                  {cashHistoryItems.map((item) => {
                    const quoteDisplay =
                      typeof item.totalQuote === 'number'
                        ? item.totalQuote
                        : item.lead.quoteAmount;
                    return (
                    <li
                      key={item.entryKey}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#F5F6F7]"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold tabular-nums text-[#5a6470]">
                            {item.dateLabel} ({item.quarterKey})
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenLead(item.lead)}
                            className="cursor-pointer font-mono text-xs font-bold text-[#005AA7] hover:underline"
                          >
                            {item.lead.referenceId}
                          </button>
                          <span className="text-xs font-bold text-[#14263D]">
                            {item.lead.collaboratorName || 'Sin colaborador'}
                          </span>
                          <span
                            className={`border px-2 py-0.5 text-[10px] font-semibold ${
                              item.status === 'cobrada'
                                ? 'border-[#15803d]/25 bg-[#f4fbf6] text-[#15803d]'
                                : 'border-[#C69A57]/40 bg-[#faf7f1] text-[#8a6328]'
                            }`}
                          >
                            {COMMISSION_STATUS_LABELS[item.status]}
                          </span>
                          {item.entryLabel && (
                            <span className="border border-[#14263D]/20 bg-[#F5F6F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#14263D]">
                              {item.entryLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#333333]">
                          {item.lead.serviceType} en {item.lead.location} · Cliente:{' '}
                          {item.lead.name}
                          {typeof quoteDisplay === 'number'
                            ? ` · Presupuesto: ${formatEur(quoteDisplay)}${
                                item.addonsCount > 0 ? ` (+${item.addonsCount} ext.)` : ''
                              }`
                            : ''}
                          {typeof item.lead.commissionPercent === 'number'
                            ? ` (${item.lead.commissionPercent}%)`
                            : ''}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <p className="text-base font-bold tabular-nums text-[#14263D]">
                          {formatEur(item.base)}
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenLead(item.lead)}
                          className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                        >
                          Revisar ficha
                        </button>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      )}

      {/* Quarterly summary cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quarterSummaries.map((q) => (
          <div
            key={q.quarter}
            className={`border p-4 transition-colors ${
              selectedQuarter === q.quarter
                ? 'border-[#14263D] bg-[#f2f5f8]'
                : 'border-[#14263D]/12 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() =>
                setSelectedQuarter((prev) => (prev === q.quarter ? 'todos' : q.quarter))
              }
              className="flex w-full cursor-pointer items-center justify-between text-left"
            >
              <span className="text-sm font-bold text-[#14263D]">
                {selectedYear} · T{q.quarter}
              </span>
              <span className="text-[11px] text-[#5a6470]">
                {q.count} {q.count === 1 ? 'operación' : 'operaciones'}
              </span>
            </button>
            <dl className="mt-3 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#5a6470]">Base emitida:</dt>
                <dd>
                  {q.base > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('issued', q.quarter)}
                      className="cursor-pointer font-semibold text-[#14263D] underline hover:text-[#005AA7]"
                    >
                      {formatEur(q.base)}
                    </button>
                  ) : (
                    <span className="text-[#5a6470]">{formatEur(0)}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5a6470]">IVA 21%:</dt>
                <dd>
                  {q.iva > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('iva', q.quarter)}
                      className="cursor-pointer font-medium text-[#005AA7] underline hover:text-[#14263D]"
                    >
                      {formatEur(q.iva)}
                    </button>
                  ) : (
                    <span className="text-[#5a6470]">{formatEur(0)}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5a6470]">IRPF {irpfPercent}%:</dt>
                <dd>
                  {q.irpf > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('irpf', q.quarter)}
                      className="cursor-pointer font-medium text-[#8a6328] underline hover:text-[#14263D]"
                    >
                      {formatEur(q.irpf)}
                    </button>
                  ) : (
                    <span className="text-[#5a6470]">{formatEur(0)}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5a6470]">Histórico s/f:</dt>
                <dd>
                  {q.cashTotal > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('cash', q.quarter)}
                      className="cursor-pointer font-semibold text-[#9b1c1c] underline hover:text-[#14263D]"
                    >
                      {formatEur(q.cashTotal)} ({q.cashCount})
                    </button>
                  ) : (
                    <span className="text-[#5a6470]">{formatEur(0)}</span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#14263D]/10 pt-1">
                <dt className="text-[#8a6328]">Pend. facturar:</dt>
                <dd>
                  {q.pendingBase > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('pending', q.quarter)}
                      className="cursor-pointer font-bold text-[#8a6328] underline hover:text-[#14263D]"
                    >
                      {formatEur(q.pendingBase)} ({q.pendingCount})
                    </button>
                  ) : (
                    <span className="text-[#5a6470]">{formatEur(0)}</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>

      {/* Main ledger table */}
      <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            <tr>
              <th className="px-4 py-3">Fecha / Trim.</th>
              <th className="px-4 py-3">Modalidad</th>
              <th className="px-4 py-3">Factura</th>
              <th className="px-4 py-3">Referencia</th>
              <th className="px-4 py-3">Colaborador</th>
              <th className="px-4 py-3 text-right">Base</th>
              <th className="px-4 py-3 text-right">IVA 21%</th>
              <th className="px-4 py-3 text-right">IRPF {irpfPercent}%</th>
              <th className="px-4 py-3 text-right">Neto est.</th>
              <th className="px-4 py-3">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14263D]/10">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-[#5a6470]">
                  No hay comisiones ganadas o facturadas para este periodo.
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const isFacturable = item.billingType === 'facturable';
                const iva = isFacturable ? item.base * IVA_RATE : 0;
                const irpf = isFacturable ? item.base * (irpfPercent / 100) : 0;
                const net = item.base - irpf;
                return (
                  <tr
                    key={item.entryKey}
                    onClick={() => onOpenLead(item.lead)}
                    className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                  >
                    <td className="px-4 py-3 tabular-nums">
                      <div className="font-semibold text-[#14263D]">{item.dateLabel}</div>
                      <div className="text-[11px] text-[#5a6470]">{item.quarterKey}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${
                          isFacturable
                            ? 'border-[#005AA7]/25 bg-[#e6f0fa] text-[#005AA7]'
                            : 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]'
                        }`}
                      >
                        {isFacturable ? 'Con factura' : 'Histórico s/f'}
                      </span>
                      {item.paymentMethod && (
                        <div className="mt-0.5 text-[10px] text-[#5a6470]">
                          {COMMISSION_PAYMENT_METHOD_LABELS[item.paymentMethod]}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#14263D]">
                      {item.invoiceNumber || (
                        <span className="font-sans font-normal text-[#8a6328]">
                          {isFacturable ? 'Sin emitir' : '—'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-bold text-[#005AA7]">
                        {item.lead.referenceId}
                      </div>
                      <div className="text-[11px] text-[#5a6470]">{item.lead.serviceType}</div>
                      {item.entryLabel && (
                        <div
                          className={`mt-0.5 text-[10px] font-semibold ${
                            item.isRemainder ? 'text-[#8a6328]' : 'text-[#005AA7]'
                          }`}
                        >
                          {item.entryLabel}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#14263D]">
                      <div>{item.lead.collaboratorName || '—'}</div>
                      {contracts.length > 0 && item.lead.collaboratorName && (
                        <span
                          className={`mt-0.5 inline-block border px-1.5 py-0.5 text-[9px] font-semibold ${
                            hasValidMarcoContractForCollab(
                              contracts,
                              item.lead.collaboratorId,
                              item.lead.collaboratorName,
                            )
                              ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                              : 'border-[#C69A57]/45 bg-[#faf7f1] text-[#8a6328]'
                          }`}
                        >
                          {hasValidMarcoContractForCollab(
                            contracts,
                            item.lead.collaboratorId,
                            item.lead.collaboratorName,
                          )
                            ? 'Marco vigente'
                            : 'Sin marco vigente'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                      {formatEur(item.base)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#005AA7]">
                      {isFacturable ? formatEur(iva) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[#8a6328]">
                      {isFacturable ? formatEur(irpf) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#15803d]">
                      {formatEur(net)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[11px] font-semibold ${
                          item.status === 'cobrada'
                            ? 'border-[#15803d]/25 bg-[#f4fbf6] text-[#15803d]'
                            : item.status === 'facturada'
                              ? 'border-[#005AA7]/25 bg-[#e6f0fa] text-[#005AA7]'
                              : item.status === 'devengada'
                                ? 'border-[#9b1c1c]/25 bg-[#fef2f2] text-[#9b1c1c]'
                                : 'border-[#C69A57]/40 bg-[#faf7f1] text-[#8a6328]'
                        }`}
                      >
                        {COMMISSION_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredItems.length > 0 && (
            <tfoot className="border-t-2 border-[#14263D]/20 bg-[#F5F6F7] text-xs font-bold tabular-nums">
              <tr>
                <td colSpan={5} className="px-4 py-3 text-[#14263D]">
                  Total listado ({filteredItems.length}{' '}
                  {filteredItems.length === 1 ? 'registro' : 'registros'})
                </td>
                <td className="px-4 py-3 text-right text-[#14263D]">
                  {formatEur(tableTotals.base)}
                </td>
                <td className="px-4 py-3 text-right text-[#005AA7]">
                  {formatEur(tableTotals.iva)}
                </td>
                <td className="px-4 py-3 text-right text-[#8a6328]">
                  {formatEur(tableTotals.irpf)}
                </td>
                <td className="px-4 py-3 text-right text-[#15803d]">
                  {formatEur(tableTotals.net)}
                </td>
                <td className="px-4 py-3" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
