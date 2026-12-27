import {
  Banknote,
  CheckCircle2,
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
  COMMISSION_STATUS_LABELS,
  type CommissionBillingType,
  type CommissionPayment,
  type CommissionStatus,
  createClientItemId,
  deriveOverallCommissionStatus,
  getLeadTotalQuote,
  getTodayMadridIso,
  type LeadRecord,
  parseCommissionPayments,
  parseQuoteAddons,
  serializeCommissionPayments,
  updateAdminLead,
} from '../../services/leadsStore';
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

interface BillingViewProps {
  leads: LeadRecord[];
  collaborators: CollaboratorRecord[];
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
  invoiceNumber: string;
  paymentId?: string;
  isRemainder?: boolean;
  entryLabel?: string;
  totalQuote?: number;
  addonsCount: number;
}

const IVA_RATE = 0.21;
const IRPF_OPTIONS = [0, 7, 15] as const;

export function BillingView({
  leads,
  collaborators,
  onOpenLead,
  onLeadUpdated,
}: BillingViewProps) {
  const { config: siteConfig } = useSiteConfig();
  const currentYear = new Date().getFullYear();
  const detailSectionRef = useRef<HTMLDivElement | null>(null);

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
          status: lead.commissionStatus || 'pendiente',
          billingType: defaultBillingType,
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
            status: 'pendiente',
            billingType: defaultBillingType,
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
  const [irpfPercent, setIrpfPercent] = useState<(typeof IRPF_OPTIONS)[number]>(15);
  const [activeBreakdown, setActiveBreakdown] = useState<BreakdownPanel>(null);

  // Quick invoice / collected states (keyed by entryKey)
  const [invoicingEntryKey, setInvoicingEntryKey] = useState<string | null>(null);
  const [draftInvoiceNum, setDraftInvoiceNum] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [markingPaidKey, setMarkingPaidKey] = useState<string | null>(null);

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
      const pendingInvoice = facturables.filter((i) => i.status === 'pendiente');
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
  }, [yearItems, irpfPercent]);

  const scopedPeriodItems = useMemo(() => {
    if (selectedQuarter === 'todos') return yearItems;
    return yearItems.filter((i) => i.quarter === selectedQuarter);
  }, [yearItems, selectedQuarter]);

  const filteredItems = useMemo(() => {
    if (billingFilter === 'todos') return scopedPeriodItems;
    return scopedPeriodItems.filter((i) => i.billingType === billingFilter);
  }, [scopedPeriodItems, billingFilter]);

  const pendingToInvoiceItems = useMemo(
    () =>
      scopedPeriodItems.filter(
        (i) => i.billingType === 'facturable' && i.status === 'pendiente',
      ),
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
    const pending = facturables.filter((i) => i.status === 'pendiente');
    const cashItems = scopedPeriodItems.filter((i) => i.billingType === 'efectivo');
    const cashPaid = cashItems.filter((i) => i.status === 'cobrada');

    const baseIssued = issued.reduce((s, i) => s + i.base, 0);
    const basePaid = paid.reduce((s, i) => s + i.base, 0);
    const basePending = pending.reduce((s, i) => s + i.base, 0);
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
      pendingCount: pending.length,
      cashTotal,
      cashCollected,
      cashCount: cashItems.length,
      ivaIssued,
      irpfIssued,
      netEstimated,
      invoiceTotal,
    };
  }, [scopedPeriodItems, irpfPercent]);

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
              billingType: item.billingType,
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
                billingType: item.billingType,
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
      return {
        quarter: `${i.year}-${i.quarterKey}`,
        date: i.isoDate,
        billingType: COMMISSION_BILLING_TYPE_LABELS[i.billingType],
        invoiceNumber: i.invoiceNumber,
        referenceId: i.lead.referenceId,
        collaboratorName: i.lead.collaboratorName || '',
        serviceType: i.entryLabel ? `${i.lead.serviceType} (${i.entryLabel})` : i.lead.serviceType,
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
              Preparación fiscal · Control de comisiones facturables y cobros en efectivo
            </p>
            <p className="leading-relaxed">
              Las previsiones de IVA (21%) e IRPF se calculan únicamente sobre operaciones marcadas
              como <strong>Con factura</strong>. Pulsa sobre cualquier tarjeta para ver el historial
              detallado. Recuerda revisar con tu gestor o asesor fiscal todos los ingresos reales de
              la actividad antes de presentar los modelos trimestrales.
            </p>
          </div>
        </div>
      </div>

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
            <option value="todos">Todas las modalidades</option>
            <option value="facturable">Solo con factura</option>
            <option value="efectivo">Solo efectivo (sin factura)</option>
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
              IVA repercutido (21%)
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
          </p>
        </button>

        {/* Cash / non-invoiced summary card — opens history panel */}
        <button
          type="button"
          onClick={() => toggleBreakdown('cash')}
          className={`cursor-pointer border p-4 text-left transition-colors ${
            activeBreakdown === 'cash'
              ? 'border-[#14263D] bg-[#e8ecf1] ring-2 ring-[#14263D]/20'
              : 'border-[#14263D]/15 bg-[#F5F6F7] hover:border-[#14263D]/40'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
              Efectivo (sin factura)
            </p>
            <ChevronRight
              className={`h-3.5 w-3.5 text-[#14263D] transition-transform ${
                activeBreakdown === 'cash' ? 'rotate-90' : ''
              }`}
            />
          </div>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
            {formatEur(totals.cashTotal)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#14263D] underline">
            Ver {totals.cashCount} {totals.cashCount === 1 ? 'registro' : 'registros'}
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

          {/* 3. CASH / NON-INVOICED HISTORY */}
          {activeBreakdown === 'cash' && (
            <section className="border-2 border-[#14263D] bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14263D]/15 bg-[#e8ecf1] px-5 py-3">
                <div className="flex items-center gap-2">
                  <Banknote className="h-4 w-4 text-[#14263D]" />
                  <h3 className="text-sm font-bold text-[#14263D]">
                    Historial de comisiones en efectivo (sin factura) · {periodLabel} (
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
                    className="cursor-pointer border border-[#14263D]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                  >
                    {billingFilter === 'efectivo'
                      ? 'Mostrar todo en tabla'
                      : 'Filtrar tabla solo efectivo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveBreakdown(null)}
                    className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
                    aria-label="Cerrar historial en efectivo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3 text-xs sm:grid-cols-3 tabular-nums">
                <div>
                  <span className="text-[#5a6470]">Total registrado en efectivo</span>
                  <p className="text-sm font-bold text-[#14263D]">{formatEur(totals.cashTotal)}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Ya cobrado</span>
                  <p className="text-sm font-bold text-[#15803d]">
                    {formatEur(totals.cashCollected)}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Pendiente de cobro</span>
                  <p className="text-sm font-bold text-[#8a6328]">
                    {formatEur(Math.max(0, totals.cashTotal - totals.cashCollected))}
                  </p>
                </div>
              </div>

              <p className="border-b border-[#14263D]/10 bg-[#faf7f1] px-5 py-2 text-[11px] text-[#5a4218]">
                Estos importes se muestran aparte de la previsión de IVA/IRPF. Recuerda revisar
                con tu gestor o asesor fiscal cómo declarar correctamente todos los ingresos reales
                de tu actividad.
              </p>

              {cashHistoryItems.length === 0 ? (
                <div className="px-5 py-6 text-xs text-[#5a6470]">
                  No hay comisiones registradas en efectivo (sin factura) en {periodLabel}.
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
                          Abrir ficha
                        </button>
                        {item.status !== 'cobrada' && (
                          <button
                            type="button"
                            disabled={markingPaidKey === item.entryKey}
                            onClick={() => void handleMarkCollected(item)}
                            className="inline-flex cursor-pointer items-center gap-1 bg-[#15803d] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
                          >
                            {markingPaidKey === item.entryKey && (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            )}
                            Marcar cobrada
                          </button>
                        )}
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
                <dt className="text-[#5a6470]">Efectivo (s/f):</dt>
                <dd>
                  {q.cashTotal > 0 ? (
                    <button
                      type="button"
                      onClick={() => toggleBreakdown('cash', q.quarter)}
                      className="cursor-pointer font-semibold text-[#14263D] underline hover:text-[#005AA7]"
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
                            : 'border-[#14263D]/20 bg-[#f3f4f6] text-[#4b5563]'
                        }`}
                      >
                        {isFacturable ? 'Con factura' : 'Efectivo (s/f)'}
                      </span>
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
                      {item.lead.collaboratorName || '—'}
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
