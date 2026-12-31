// Motor puro de cálculo y tipado para comisiones híbridas (fijo + variable %)
// Sin dependencias de Firebase para evitar imports circulares entre stores.

export type CommissionPaymentMethod =
  | 'transferencia'
  | 'tarjeta'
  | 'efectivo'
  | 'bizum'
  | 'otro';

export const COMMISSION_PAYMENT_METHOD_OPTIONS: Array<{
  value: CommissionPaymentMethod;
  label: string;
}> = [
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'bizum', label: 'Bizum' },
  { value: 'efectivo', label: 'Efectivo (< 1.000 €)' },
  { value: 'otro', label: 'Otro' },
];

export const COMMISSION_PAYMENT_METHOD_LABELS: Record<CommissionPaymentMethod, string> = {
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  bizum: 'Bizum',
  efectivo: 'Efectivo',
  otro: 'Otro',
};

export interface CommissionTierRule {
  id: string;
  label: string;
  minAmount: number;
  /** null significa "sin límite superior" (p. ej. más de 30.000 €). */
  maxAmount: number | null;
  fixedFee: number;
  variablePercent: number;
  /** Indica que el tramo suele negociarse manualmente (fijo/porcentaje orientativos). */
  negotiated?: boolean;
}

export interface CommissionConfig {
  policy: 'hibrida';
  billingMandatory: boolean;
  cashLimitEur: number;
  allowedPaymentMethods: CommissionPaymentMethod[];
  tiers: CommissionTierRule[];
  defaultVatRate: number;
  /** Retención IRPF habitual del titular en sus facturas (0% sociedad, 7% nuevo autónomo, 15% general). */
  defaultIrpfRate?: number;
  /** IVA reducido habitual de obra (p. ej. 10%) para el botón de desglose rápido en cobros. */
  defaultWorkReducedVatRate?: number;
}

export const DEFAULT_COMMISSION_TIERS: CommissionTierRule[] = [
  {
    id: 'tramo_1',
    label: 'Tramo 1 (hasta 8.000 €)',
    minAmount: 0,
    maxAmount: 8000,
    fixedFee: 150,
    variablePercent: 4,
    negotiated: false,
  },
  {
    id: 'tramo_2',
    label: 'Tramo 2 (8.001–20.000 €)',
    minAmount: 8001,
    maxAmount: 20000,
    fixedFee: 250,
    variablePercent: 3.5,
    negotiated: false,
  },
  {
    id: 'tramo_3',
    label: 'Tramo 3 (20.001–45.000 €)',
    minAmount: 20001,
    maxAmount: 45000,
    fixedFee: 400,
    variablePercent: 3,
    negotiated: false,
  },
  {
    id: 'tramo_4',
    label: 'Tramo 4 (45.001–80.000 €)',
    minAmount: 45001,
    maxAmount: 80000,
    fixedFee: 600,
    variablePercent: 2.5,
    negotiated: false,
  },
  {
    id: 'tramo_5',
    label: 'Tramo 5 (80.001–150.000 €)',
    minAmount: 80001,
    maxAmount: 150000,
    fixedFee: 900,
    variablePercent: 2,
    negotiated: false,
  },
  {
    id: 'tramo_6',
    label: 'Tramo 6 (más de 150.000 €)',
    minAmount: 150001,
    maxAmount: null,
    fixedFee: 1200,
    variablePercent: 1.5,
    negotiated: true,
  },
];

export const DEFAULT_COMMISSION_CONFIG: CommissionConfig = {
  policy: 'hibrida',
  billingMandatory: true,
  cashLimitEur: 1000,
  allowedPaymentMethods: ['transferencia', 'tarjeta', 'bizum', 'efectivo'],
  tiers: DEFAULT_COMMISSION_TIERS,
  defaultVatRate: 21,
  defaultIrpfRate: 0,
  defaultWorkReducedVatRate: 10,
};

export type SnapshotSource = 'global_tramo' | 'colaborador' | 'colaborador_tramo' | 'personalizado';

export interface CommissionTermsSnapshot {
  source: SnapshotSource;
  tierLabel: string;
  baseBudget: number;
  fixedFee: number;
  variablePercent: number;
  lockedAt: string;
  collaboratorId?: string;
  collaboratorName?: string;
  overrideReason?: string;
  negotiated?: boolean;
}

export interface AuditLogEntry {
  id: string;
  at: string;
  by: string;
  field: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
}

export interface HybridCollectionInput {
  id?: string;
  date?: string;
  amount: number;
  taxableBase?: number;
  obraVatAmount?: number;
  method?: string;
  reference?: string;
  note?: string;
  recordedBy?: string;
  verified?: boolean;
}

export interface HybridPaymentBreakdown {
  index: number;
  id?: string;
  date?: string;
  amount: number;
  taxableBase: number;
  obraVatAmount: number;
  fixedApplied: number;
  variableApplied: number;
  totalGenerated: number;
  isFirstAccrual: boolean;
  isCash: boolean;
  hasEvidence: boolean;
}

export interface HybridCollectionsResult {
  totalCollected: number;
  totalTaxableBase: number;
  totalVatInfo: number;
  totalCash: number;
  fixedAccrued: number;
  variableAccrued: number;
  totalAccrued: number;
  firstAccrualIndex: number;
  missingEvidenceCount: number;
  breakdown: HybridPaymentBreakdown[];
}

export interface CollaboratorTermsLike {
  id?: string;
  companyName?: string;
  defaultFixedFee?: number;
  defaultCommissionPercent?: number;
  customCommissionTiersJson?: string;
}

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function createTierId(): string {
  return `tramo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function sanitizeTierRule(raw: Partial<CommissionTierRule>, idx: number): CommissionTierRule {
  const minAmount = Math.max(0, round2(Number(raw.minAmount ?? 0) || 0));
  const hasMax = raw.maxAmount !== null && raw.maxAmount !== undefined && raw.maxAmount !== ('' as unknown);
  const parsedMax = hasMax ? Math.max(minAmount, round2(Number(raw.maxAmount) || 0)) : null;
  const fixedFee = Math.max(0, round2(Number(raw.fixedFee ?? 0) || 0));
  const variablePercent = Math.min(100, Math.max(0, round2(Number(raw.variablePercent ?? 0) || 0)));
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 60) : `tramo_${idx + 1}`;
  const defaultLabel =
    parsedMax === null
      ? `Tramo ${idx + 1} (desde ${minAmount.toLocaleString('es-ES')} €)`
      : `Tramo ${idx + 1} (${minAmount.toLocaleString('es-ES')}–${parsedMax.toLocaleString('es-ES')} €)`;
  const label =
    typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 80) : defaultLabel;
  return {
    id,
    label,
    minAmount,
    maxAmount: parsedMax,
    fixedFee,
    variablePercent,
    negotiated: Boolean(raw.negotiated),
  };
}

export function sortTiers(tiers: CommissionTierRule[]): CommissionTierRule[] {
  return [...tiers].sort((a, b) => {
    if (a.minAmount !== b.minAmount) return a.minAmount - b.minAmount;
    if (a.maxAmount === null) return 1;
    if (b.maxAmount === null) return -1;
    return a.maxAmount - b.maxAmount;
  });
}

export function parseCustomTiersJson(raw?: string): CommissionTierRule[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortTiers(
      parsed
        .filter((item): item is Partial<CommissionTierRule> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => sanitizeTierRule(item, idx)),
    );
  } catch {
    return [];
  }
}

const utf8Encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export function getUtf8ByteLength(value: string): number {
  if (!utf8Encoder) return value.length;
  return utf8Encoder.encode(value).length;
}

export function truncateUtf8(value: string, maxBytes: number): string {
  if (maxBytes <= 0 || !value) return '';
  if (getUtf8ByteLength(value) <= maxBytes) return value;
  let total = 0;
  let out = '';
  for (const ch of value) {
    const size = getUtf8ByteLength(ch);
    if (total + size > maxBytes) break;
    out += ch;
    total += size;
  }
  return out;
}

export function serializeCustomTiers(tiers: CommissionTierRule[]): string {
  const clean = sortTiers(tiers.map((t, idx) => sanitizeTierRule(t, idx)));
  if (clean.length === 0) return '';
  while (clean.length > 1 && getUtf8ByteLength(JSON.stringify(clean)) > 5950) {
    clean.pop();
  }
  return truncateUtf8(JSON.stringify(clean), 5950);
}

const VALID_METHODS: CommissionPaymentMethod[] = [
  'transferencia',
  'tarjeta',
  'efectivo',
  'bizum',
  'otro',
];

export function parseCommissionConfigJson(raw?: string): CommissionConfig {
  if (!raw || typeof raw !== 'string') return { ...DEFAULT_COMMISSION_CONFIG, tiers: [...DEFAULT_COMMISSION_TIERS] };
  try {
    const parsed = JSON.parse(raw) as Partial<CommissionConfig>;
    const rawTiers: unknown[] = Array.isArray(parsed.tiers) && parsed.tiers.length > 0 ? parsed.tiers : DEFAULT_COMMISSION_TIERS;
    const tiers = sortTiers(
      rawTiers
        .filter((item): item is Partial<CommissionTierRule> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => sanitizeTierRule(item, idx)),
    );
    const methods = Array.isArray(parsed.allowedPaymentMethods)
      ? parsed.allowedPaymentMethods.filter((m): m is CommissionPaymentMethod =>
          VALID_METHODS.includes(m as CommissionPaymentMethod),
        )
      : [...DEFAULT_COMMISSION_CONFIG.allowedPaymentMethods];
    const cashLimit =
      typeof parsed.cashLimitEur === 'number' && Number.isFinite(parsed.cashLimitEur) && parsed.cashLimitEur >= 0
        ? round2(parsed.cashLimitEur)
        : 1000;
    const vatRate =
      typeof parsed.defaultVatRate === 'number' && Number.isFinite(parsed.defaultVatRate) && parsed.defaultVatRate >= 0 && parsed.defaultVatRate <= 100
        ? round2(parsed.defaultVatRate)
        : 21;
    const irpfRate =
      typeof parsed.defaultIrpfRate === 'number' && Number.isFinite(parsed.defaultIrpfRate) && parsed.defaultIrpfRate >= 0 && parsed.defaultIrpfRate <= 100
        ? round2(parsed.defaultIrpfRate)
        : 0;
    const reducedVatRate =
      typeof parsed.defaultWorkReducedVatRate === 'number' &&
      Number.isFinite(parsed.defaultWorkReducedVatRate) &&
      parsed.defaultWorkReducedVatRate >= 0 &&
      parsed.defaultWorkReducedVatRate <= 100
        ? round2(parsed.defaultWorkReducedVatRate)
        : 10;
    return {
      policy: 'hibrida',
      billingMandatory: parsed.billingMandatory !== false,
      cashLimitEur: cashLimit,
      allowedPaymentMethods: methods.length > 0 ? Array.from(new Set(methods)) : ['transferencia'],
      tiers: tiers.length > 0 ? tiers : [...DEFAULT_COMMISSION_TIERS],
      defaultVatRate: vatRate,
      defaultIrpfRate: irpfRate,
      defaultWorkReducedVatRate: reducedVatRate,
    };
  } catch {
    return { ...DEFAULT_COMMISSION_CONFIG, tiers: [...DEFAULT_COMMISSION_TIERS] };
  }
}

export function serializeCommissionConfig(config: CommissionConfig): string {
  const normalized: CommissionConfig = {
    policy: 'hibrida',
    billingMandatory: config.billingMandatory !== false,
    cashLimitEur: Math.max(0, round2(Number(config.cashLimitEur) || 1000)),
    allowedPaymentMethods:
      config.allowedPaymentMethods.length > 0
        ? Array.from(new Set(config.allowedPaymentMethods.filter((m) => VALID_METHODS.includes(m))))
        : ['transferencia'],
    tiers: sortTiers(
      (config.tiers.length > 0 ? config.tiers : DEFAULT_COMMISSION_TIERS).map((t, idx) =>
        sanitizeTierRule(t, idx),
      ),
    ),
    defaultVatRate: Math.min(100, Math.max(0, round2(Number(config.defaultVatRate ?? 21)))),
    defaultIrpfRate: Math.min(100, Math.max(0, round2(Number(config.defaultIrpfRate ?? 0)))),
    defaultWorkReducedVatRate: Math.min(
      100,
      Math.max(0, round2(Number(config.defaultWorkReducedVatRate ?? 10))),
    ),
  };
  return truncateUtf8(JSON.stringify(normalized), 7950);
}

export function matchCommissionTier(
  budget: number,
  tiers: CommissionTierRule[],
): CommissionTierRule | null {
  if (!tiers || tiers.length === 0) return null;
  const sorted = sortTiers(tiers);
  const amount = Math.max(0, round2(Number(budget) || 0));
  const exact = sorted.find(
    (t) => amount >= t.minAmount && (t.maxAmount === null || amount <= t.maxAmount),
  );
  if (exact) return exact;
  // Si cae en un hueco decimal entre tramos (ej. 2000.50), usar el último cuyo mínimo sea <= importe.
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    if (amount >= sorted[i].minAmount) return sorted[i];
  }
  return sorted[0];
}

export interface SuggestedCommissionTerms {
  source: SnapshotSource;
  tierLabel: string;
  fixedFee: number;
  variablePercent: number;
  negotiated: boolean;
}

/**
 * Precedencia:
 * 1) Tramos personalizados del colaborador (si existen)
 * 2) Tarifa fija y % habitual del colaborador (si ambos/alguno están configurados > 0)
 * 3) Tramos globales configurados en Web / Marca
 */
export function resolveSuggestedTerms(
  budget: number,
  globalConfig: CommissionConfig,
  collab?: CollaboratorTermsLike | null,
): SuggestedCommissionTerms {
  const safeBudget = Math.max(0, round2(Number(budget) || 0));
  const globalTier = matchCommissionTier(safeBudget, globalConfig?.tiers || DEFAULT_COMMISSION_TIERS);

  if (collab) {
    const customTiers = parseCustomTiersJson(collab.customCommissionTiersJson);
    if (customTiers.length > 0) {
      const matchedCustom = matchCommissionTier(safeBudget, customTiers);
      if (matchedCustom) {
        return {
          source: 'colaborador_tramo',
          tierLabel: `${matchedCustom.label} (Colab.)`,
          fixedFee: matchedCustom.fixedFee,
          variablePercent: matchedCustom.variablePercent,
          negotiated: Boolean(matchedCustom.negotiated),
        };
      }
    }

    const hasCollabFixed =
      typeof collab.defaultFixedFee === 'number' && Number.isFinite(collab.defaultFixedFee) && collab.defaultFixedFee > 0;
    const hasCollabPercent =
      typeof collab.defaultCommissionPercent === 'number' &&
      Number.isFinite(collab.defaultCommissionPercent) &&
      collab.defaultCommissionPercent > 0;

    if (hasCollabFixed || hasCollabPercent) {
      return {
        source: 'colaborador',
        tierLabel: globalTier ? `${globalTier.label} · tarifa colab.` : 'Tarifa colaborador',
        fixedFee: hasCollabFixed ? round2(collab.defaultFixedFee!) : (globalTier?.fixedFee ?? 0),
        variablePercent: hasCollabPercent
          ? round2(collab.defaultCommissionPercent!)
          : (globalTier?.variablePercent ?? 0),
        negotiated: Boolean(globalTier?.negotiated),
      };
    }
  }

  if (globalTier) {
    return {
      source: 'global_tramo',
      tierLabel: globalTier.label,
      fixedFee: globalTier.fixedFee,
      variablePercent: globalTier.variablePercent,
      negotiated: Boolean(globalTier.negotiated),
    };
  }

  return {
    source: 'global_tramo',
    tierLabel: 'Tarifa base',
    fixedFee: 125,
    variablePercent: 6,
    negotiated: false,
  };
}

export function buildCommissionSnapshot(params: {
  source: SnapshotSource;
  tierLabel: string;
  baseBudget: number;
  fixedFee: number;
  variablePercent: number;
  collaboratorId?: string;
  collaboratorName?: string;
  overrideReason?: string;
  negotiated?: boolean;
  lockedAt?: string;
}): CommissionTermsSnapshot {
  return {
    source: params.source,
    tierLabel: params.tierLabel.slice(0, 120),
    baseBudget: Math.max(0, round2(params.baseBudget)),
    fixedFee: Math.max(0, round2(params.fixedFee)),
    variablePercent: Math.min(100, Math.max(0, round2(params.variablePercent))),
    lockedAt: params.lockedAt || new Date().toISOString(),
    collaboratorId: params.collaboratorId || undefined,
    collaboratorName: params.collaboratorName ? params.collaboratorName.slice(0, 120) : undefined,
    overrideReason: params.overrideReason ? params.overrideReason.trim().slice(0, 400) : undefined,
    negotiated: Boolean(params.negotiated),
  };
}

export function parseCommissionTermsSnapshot(raw?: string): CommissionTermsSnapshot | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const p = JSON.parse(raw) as Partial<CommissionTermsSnapshot>;
    if (!p || typeof p !== 'object') return null;
    if (typeof p.fixedFee !== 'number' && typeof p.variablePercent !== 'number') return null;
    return {
      source:
        p.source === 'colaborador' ||
        p.source === 'colaborador_tramo' ||
        p.source === 'personalizado' ||
        p.source === 'global_tramo'
          ? p.source
          : 'global_tramo',
      tierLabel: typeof p.tierLabel === 'string' ? p.tierLabel.slice(0, 120) : '',
      baseBudget: typeof p.baseBudget === 'number' && Number.isFinite(p.baseBudget) ? round2(p.baseBudget) : 0,
      fixedFee: typeof p.fixedFee === 'number' && Number.isFinite(p.fixedFee) ? round2(p.fixedFee) : 0,
      variablePercent:
        typeof p.variablePercent === 'number' && Number.isFinite(p.variablePercent)
          ? round2(p.variablePercent)
          : 0,
      lockedAt: typeof p.lockedAt === 'string' ? p.lockedAt : '',
      collaboratorId: typeof p.collaboratorId === 'string' ? p.collaboratorId : undefined,
      collaboratorName: typeof p.collaboratorName === 'string' ? p.collaboratorName : undefined,
      overrideReason: typeof p.overrideReason === 'string' ? p.overrideReason : undefined,
      negotiated: Boolean(p.negotiated),
    };
  } catch {
    return null;
  }
}

export function serializeCommissionTermsSnapshot(snapshot: CommissionTermsSnapshot | null): string {
  if (!snapshot) return '';
  const serialized = JSON.stringify(snapshot);
  if (getUtf8ByteLength(serialized) <= 3950) return serialized;
  const trimmed: CommissionTermsSnapshot = {
    ...snapshot,
    overrideReason: snapshot.overrideReason ? truncateUtf8(snapshot.overrideReason, 240) : undefined,
    tierLabel: truncateUtf8(snapshot.tierLabel, 80),
    collaboratorName: snapshot.collaboratorName ? truncateUtf8(snapshot.collaboratorName, 80) : undefined,
  };
  const trimmedSerialized = JSON.stringify(trimmed);
  if (getUtf8ByteLength(trimmedSerialized) <= 3950) return trimmedSerialized;
  return JSON.stringify({
    ...trimmed,
    overrideReason: undefined,
    tierLabel: truncateUtf8(trimmed.tierLabel, 40),
    collaboratorName: trimmed.collaboratorName ? truncateUtf8(trimmed.collaboratorName, 40) : undefined,
  });
}

export function parseAuditLog(raw?: string): AuditLogEntry[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AuditLogEntry =>
        Boolean(item && typeof item === 'object' && typeof item.field === 'string' && typeof item.at === 'string'),
    );
  } catch {
    return [];
  }
}

export function appendAuditEntries(
  existingRaw: string | undefined,
  entries: Array<Omit<AuditLogEntry, 'id' | 'at'>>,
): string {
  if (entries.length === 0) return existingRaw || '';
  const current = parseAuditLog(existingRaw);
  const now = new Date().toISOString();
  const next: AuditLogEntry[] = [
    ...current,
    ...entries.map((entry, idx) => ({
      id: `aud_${Date.now().toString(36)}_${idx}`,
      at: now,
      by: truncateUtf8(entry.by || 'admin', 120),
      field: truncateUtf8(entry.field, 100),
      oldValue: entry.oldValue !== undefined ? truncateUtf8(String(entry.oldValue), 200) : undefined,
      newValue: entry.newValue !== undefined ? truncateUtf8(String(entry.newValue), 200) : undefined,
      reason: entry.reason ? truncateUtf8(String(entry.reason), 300) : undefined,
    })),
  ];
  // Conservar los movimientos más recientes dentro del límite de Firestore (16.000 bytes UTF-8)
  while (next.length > 1 && getUtf8ByteLength(JSON.stringify(next)) > 15800) {
    next.shift();
  }
  return JSON.stringify(next);
}

/**
 * Calcula la comisión devengada a partir de los cobros reales del colaborador:
 * - El componente fijo se devenga UNA SOLA VEZ con el primer cobro cuya base imponible > 0.
 * - El componente variable se calcula sobre la base imponible sin IVA de cada cobro.
 */
export function computeHybridFromCollections(
  collections: HybridCollectionInput[],
  fixedFee: number,
  variablePercent: number,
): HybridCollectionsResult {
  const safeFixed = Math.max(0, round2(Number(fixedFee) || 0));
  const safePct = Math.min(100, Math.max(0, round2(Number(variablePercent) || 0)));

  let totalCollected = 0;
  let totalTaxableBase = 0;
  let totalVatInfo = 0;
  let totalCash = 0;
  let fixedAccrued = 0;
  let variableAccrued = 0;
  let firstAccrualIndex = -1;
  let missingEvidenceCount = 0;

  const breakdown: HybridPaymentBreakdown[] = collections.map((p, idx) => {
    const amount = Math.max(0, round2(Number(p.amount) || 0));
    const hasExplicitBase = typeof p.taxableBase === 'number' && Number.isFinite(p.taxableBase);
    const taxableBase = Math.max(0, round2(hasExplicitBase ? p.taxableBase! : amount));
    const obraVatAmount =
      typeof p.obraVatAmount === 'number' && Number.isFinite(p.obraVatAmount)
        ? Math.max(0, round2(p.obraVatAmount))
        : hasExplicitBase
          ? Math.max(0, round2(amount - taxableBase))
          : 0;
    const isCash = p.method === 'efectivo';
    const hasEvidence = Boolean(p.reference && p.reference.trim().length > 0);
    if (!hasEvidence && amount > 0) missingEvidenceCount += 1;

    const isFirstAccrual = firstAccrualIndex === -1 && taxableBase > 0;
    if (isFirstAccrual) {
      firstAccrualIndex = idx;
    }
    const fixedApplied = isFirstAccrual ? safeFixed : 0;
    const variableApplied = round2((taxableBase * safePct) / 100);
    const totalGenerated = round2(fixedApplied + variableApplied);

    totalCollected = round2(totalCollected + amount);
    totalTaxableBase = round2(totalTaxableBase + taxableBase);
    totalVatInfo = round2(totalVatInfo + obraVatAmount);
    if (isCash) totalCash = round2(totalCash + amount);
    fixedAccrued = round2(fixedAccrued + fixedApplied);
    variableAccrued = round2(variableAccrued + variableApplied);

    return {
      index: idx,
      id: p.id,
      date: p.date,
      amount,
      taxableBase,
      obraVatAmount,
      fixedApplied,
      variableApplied,
      totalGenerated,
      isFirstAccrual,
      isCash,
      hasEvidence,
    };
  });

  return {
    totalCollected,
    totalTaxableBase,
    totalVatInfo,
    totalCash,
    fixedAccrued,
    variableAccrued,
    totalAccrued: round2(fixedAccrued + variableAccrued),
    firstAccrualIndex,
    missingEvidenceCount,
    breakdown,
  };
}

export const SNAPSHOT_SOURCE_LABELS: Record<SnapshotSource, string> = {
  global_tramo: 'Tabla de tramos global',
  colaborador: 'Tarifa del colaborador',
  colaborador_tramo: 'Tramo del colaborador',
  personalizado: 'Ajuste manual del proyecto',
};
