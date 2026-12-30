// Motor puro de cálculo y configuración editable para la calculadora de Reformatec
// Sin dependencias de Firebase para poder reutilizarse en UI, tests y exportación.

export type ReformKind = 'integral' | 'cocina' | 'bano' | 'local';
export type QualityTier = 'funcional' | 'media' | 'alta';
export type ExtraPricingMode = 'flat' | 'per_m2' | 'per_unit';
export type TerritoryConfidence = 'alta' | 'media' | 'estimada';

export const CALCULATOR_CONFIG_MAX_CHARS = 11900;
export const DEFAULT_RAW_LOCAL_MULTIPLIER = 1.35;

export interface CalculatorRateOverride {
  minM2: number;
  maxM2: number;
  baseMin: number;
  baseMax: number;
}

export interface CalculatorRatesMap {
  integral: CalculatorRateOverride;
  cocina: CalculatorRateOverride;
  bano: CalculatorRateOverride;
  local: CalculatorRateOverride;
}

export type QualityTierMultipliers = Record<QualityTier, number>;
export type QualityMultipliersMap = Record<ReformKind, QualityTierMultipliers>;

export interface SurfaceScaleBand {
  id: string;
  minM2: number;
  /** null significa sin límite superior (ej. > 150 m²). */
  maxM2: number | null;
  factor: number;
}

export interface TerritoryFactor {
  id: string;
  name: string;
  factor: number;
  priority: 1 | 2;
  confidence: TerritoryConfidence;
}

export interface CalculatorExtraConfig {
  id: string;
  label: string;
  note: string;
  appliesTo: ReformKind[];
  mode: ExtraPricingMode;
  min: number;
  max: number;
  unitLabel?: string;
  defaultUnits?: number;
  maxUnits?: number;
  applyTerritory: boolean;
}

export interface CalculatorAdvancedConfig {
  qualityMultipliers: QualityMultipliersMap;
  surfaceScale: SurfaceScaleBand[];
  territories: TerritoryFactor[];
  extras: CalculatorExtraConfig[];
  /** Multiplicador orientativo cuando un local se entrega en bruto (sin acondicionar). */
  rawLocalMultiplier: number;
}

export const ALL_REFORM_KINDS: ReformKind[] = ['integral', 'cocina', 'bano', 'local'];

// Base nacional gama media sin IVA (PEC contrata) — estudio dic. 2026.
export const DEFAULT_CALCULATOR_RATES: CalculatorRatesMap = {
  integral: { minM2: 650, maxM2: 880, baseMin: 22000, baseMax: 32000 },
  cocina: { minM2: 850, maxM2: 1200, baseMin: 7500, baseMax: 11500 },
  bano: { minM2: 950, maxM2: 1400, baseMin: 5200, baseMax: 8000 },
  local: { minM2: 420, maxM2: 650, baseMin: 15000, baseMax: 26000 },
};

// Multiplicadores relativos a gama media (media = 1,00 exacto).
export const DEFAULT_QUALITY_MULTIPLIERS: QualityMultipliersMap = {
  integral: { funcional: 0.69, media: 1.0, alta: 1.51 },
  cocina: { funcional: 0.71, media: 1.0, alta: 1.46 },
  bano: { funcional: 0.68, media: 1.0, alta: 1.49 },
  local: { funcional: 0.64, media: 1.0, alta: 1.5 },
};

// Curva de escala por superficie para reforma integral (ref. 80 m² = 1,00).
export const DEFAULT_SURFACE_SCALE: SurfaceScaleBand[] = [
  { id: 's_25_40', minM2: 0, maxM2: 40, factor: 1.25 },
  { id: 's_41_60', minM2: 41, maxM2: 60, factor: 1.1 },
  { id: 's_61_80', minM2: 61, maxM2: 80, factor: 1.0 },
  { id: 's_81_100', minM2: 81, maxM2: 100, factor: 0.96 },
  { id: 's_101_120', minM2: 101, maxM2: 120, factor: 0.93 },
  { id: 's_121_150', minM2: 121, maxM2: 150, factor: 0.9 },
  { id: 's_151_plus', minM2: 151, maxM2: null, factor: 0.87 },
];

// Factores territoriales frente a media nacional (1,00) — Tabla 3 del estudio dic. 2026.
export const DEFAULT_TERRITORY_FACTORS: TerritoryFactor[] = [
  { id: 'nacional', name: 'Media nacional (España)', factor: 1.0, priority: 1, confidence: 'alta' },
  // Prioridad 1 + Eje Norte Madrid
  { id: 'madrid', name: 'Madrid capital', factor: 1.09, priority: 1, confidence: 'alta' },
  { id: 'colmenar-viejo', name: 'Colmenar Viejo', factor: 1.06, priority: 1, confidence: 'estimada' },
  { id: 'tres-cantos', name: 'Tres Cantos', factor: 1.06, priority: 1, confidence: 'estimada' },
  { id: 'alcobendas', name: 'Alcobendas', factor: 1.09, priority: 1, confidence: 'estimada' },
  { id: 'sanse', name: 'San Sebastián de los Reyes', factor: 1.07, priority: 1, confidence: 'estimada' },
  { id: 'barcelona', name: 'Barcelona', factor: 1.09, priority: 1, confidence: 'alta' },
  { id: 'bilbao', name: 'Bilbao', factor: 1.11, priority: 1, confidence: 'alta' },
  { id: 'valencia', name: 'Valencia', factor: 0.95, priority: 1, confidence: 'alta' },
  { id: 'sevilla', name: 'Sevilla', factor: 0.94, priority: 1, confidence: 'alta' },
  { id: 'malaga', name: 'Málaga', factor: 0.96, priority: 1, confidence: 'media' },
  { id: 'alicante', name: 'Alicante', factor: 0.94, priority: 1, confidence: 'media' },
  { id: 'zaragoza', name: 'Zaragoza', factor: 0.98, priority: 1, confidence: 'media' },
  { id: 'murcia', name: 'Murcia', factor: 0.94, priority: 1, confidence: 'media' },
  // Prioridad 2
  { id: 'san-sebastian', name: 'San Sebastián', factor: 1.13, priority: 2, confidence: 'media' },
  { id: 'palma', name: 'Palma de Mallorca', factor: 1.06, priority: 2, confidence: 'media' },
  { id: 'pamplona', name: 'Pamplona', factor: 1.04, priority: 2, confidence: 'media' },
  { id: 'a-coruna', name: 'A Coruña', factor: 0.98, priority: 2, confidence: 'media' },
  { id: 'santander', name: 'Santander', factor: 0.98, priority: 2, confidence: 'media' },
  { id: 'las-palmas', name: 'Las Palmas de G. C.', factor: 1.0, priority: 2, confidence: 'estimada' },
  { id: 'tenerife', name: 'Santa Cruz de Tenerife', factor: 1.0, priority: 2, confidence: 'estimada' },
  { id: 'vigo', name: 'Vigo', factor: 0.96, priority: 2, confidence: 'media' },
  { id: 'valladolid', name: 'Valladolid', factor: 0.94, priority: 2, confidence: 'media' },
  { id: 'oviedo', name: 'Oviedo', factor: 0.96, priority: 2, confidence: 'estimada' },
  { id: 'granada', name: 'Granada', factor: 0.92, priority: 2, confidence: 'media' },
  { id: 'cordoba', name: 'Córdoba', factor: 0.92, priority: 2, confidence: 'media' },
  { id: 'cadiz', name: 'Cádiz', factor: 0.93, priority: 2, confidence: 'estimada' },
];

// Extras opcionales (base nacional sin IVA). Editables en admin.
export const DEFAULT_CALCULATOR_EXTRAS: CalculatorExtraConfig[] = [
  {
    id: 'electricidad',
    label: 'Renovar electricidad completa',
    note: 'Con rozas nuevas, cableado y cuadro eléctrico (según m²)',
    appliesTo: ['integral', 'cocina', 'bano', 'local'],
    mode: 'per_m2',
    min: 50,
    max: 100,
    applyTerritory: true,
  },
  {
    id: 'fontaneria',
    label: 'Renovar fontanería completa',
    note: 'Tuberías PEX/cobre y tomas de agua (según m²)',
    appliesTo: ['integral', 'cocina', 'bano'],
    mode: 'per_m2',
    min: 35,
    max: 65,
    applyTerritory: true,
  },
  {
    id: 'distribucion',
    label: 'Cambiar distribución o abrir espacios',
    note: 'Demolición de tabiques no estructurales y nueva tabiquería',
    appliesTo: ['integral', 'cocina', 'local'],
    mode: 'flat',
    min: 2200,
    max: 5000,
    applyTerritory: true,
  },
  {
    id: 'ventanas',
    label: 'Sustituir ventanas exteriores',
    note: 'Carpintería PVC o aluminio con rotura de puente térmico',
    appliesTo: ['integral', 'local'],
    mode: 'flat',
    min: 3000,
    max: 6500,
    applyTerritory: true,
  },
  {
    id: 'clima',
    label: 'Climatización (splits o conductos)',
    note: 'Preinstalación, conductos o equipos inverter',
    appliesTo: ['integral', 'local'],
    mode: 'flat',
    min: 1400,
    max: 4000,
    applyTerritory: true,
  },
  {
    id: 'aerotermia',
    label: 'Aerotermia (bomba de calor + ACS)',
    note: 'Sin suelo radiante nuevo; orientativo para vivienda 70–100 m²',
    appliesTo: ['integral', 'local'],
    mode: 'flat',
    min: 6500,
    max: 12500,
    applyTerritory: true,
  },
];

export function cloneDefaultCalculatorConfig(): CalculatorAdvancedConfig {
  return {
    qualityMultipliers: {
      integral: { ...DEFAULT_QUALITY_MULTIPLIERS.integral },
      cocina: { ...DEFAULT_QUALITY_MULTIPLIERS.cocina },
      bano: { ...DEFAULT_QUALITY_MULTIPLIERS.bano },
      local: { ...DEFAULT_QUALITY_MULTIPLIERS.local },
    },
    surfaceScale: DEFAULT_SURFACE_SCALE.map((b) => ({ ...b })),
    territories: DEFAULT_TERRITORY_FACTORS.map((t) => ({ ...t })),
    extras: DEFAULT_CALCULATOR_EXTRAS.map((e) => ({ ...e, appliesTo: [...e.appliesTo] })),
    rawLocalMultiplier: DEFAULT_RAW_LOCAL_MULTIPLIER,
  };
}

export const DEFAULT_CALCULATOR_CONFIG: CalculatorAdvancedConfig = cloneDefaultCalculatorConfig();

export function createCalculatorItemId(prefix: string, seed = ''): string {
  const clean = seed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const rand = Math.random().toString(36).slice(2, 6);
  return clean ? `${prefix}_${clean}_${rand}` : `${prefix}_${rand}`;
}

function clampNum(val: unknown, fallback: number, min: number, max: number, decimals = 2): number {
  const num = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(max, Math.max(min, num));
  const factor = 10 ** decimals;
  return Math.round(clamped * factor) / factor;
}

function sanitizeQualityTier(
  raw: unknown,
  fallback: QualityTierMultipliers,
): QualityTierMultipliers {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    funcional: clampNum(obj.funcional, fallback.funcional, 0.2, 5, 2),
    media: clampNum(obj.media, fallback.media, 0.2, 5, 2),
    alta: clampNum(obj.alta, fallback.alta, 0.2, 5, 2),
  };
}

function sanitizeSurfaceScale(raw: unknown): SurfaceScaleBand[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_SURFACE_SCALE.map((b) => ({ ...b }));
  }
  const out: SurfaceScaleBand[] = [];
  for (let i = 0; i < Math.min(raw.length, 20); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const minM2 = Math.round(clampNum(obj.minM2, 0, 0, 10000, 0));
    const maxM2 =
      obj.maxM2 === null || obj.maxM2 === '' || obj.maxM2 === undefined
        ? null
        : Math.max(minM2, Math.round(clampNum(obj.maxM2, minM2, 0, 10000, 0)));
    const factor = clampNum(obj.factor, 1.0, 0.3, 3.0, 2);
    const id =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(obj.id.trim())
        ? obj.id.trim()
        : `scale_${i + 1}`;
    out.push({ id, minM2, maxM2, factor });
  }
  if (out.length === 0) return DEFAULT_SURFACE_SCALE.map((b) => ({ ...b }));
  return out.sort((a, b) => a.minM2 - b.minM2);
}

function sanitizeTerritories(raw: unknown): TerritoryFactor[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_TERRITORY_FACTORS.map((t) => ({ ...t }));
  }
  const out: TerritoryFactor[] = [];
  for (let i = 0; i < Math.min(raw.length, 60); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
    if (!name) continue;
    const id =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(obj.id.trim())
        ? obj.id.trim()
        : createCalculatorItemId('z', name);
    const factor = clampNum(obj.factor, 1.0, 0.5, 2.5, 2);
    const priority: 1 | 2 = obj.priority === 2 ? 2 : 1;
    const confidence: TerritoryConfidence =
      obj.confidence === 'alta' || obj.confidence === 'estimada' ? obj.confidence : 'media';
    out.push({ id, name, factor, priority, confidence });
  }
  return out.length > 0 ? out : DEFAULT_TERRITORY_FACTORS.map((t) => ({ ...t }));
}

function sanitizeExtras(raw: unknown): CalculatorExtraConfig[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_CALCULATOR_EXTRAS.map((e) => ({ ...e, appliesTo: [...e.appliesTo] }));
  }
  const out: CalculatorExtraConfig[] = [];
  for (let i = 0; i < Math.min(raw.length, 25); i += 1) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
    if (!label) continue;
    const id =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(obj.id.trim())
        ? obj.id.trim()
        : createCalculatorItemId('ex', label);
    const note = typeof obj.note === 'string' ? obj.note.trim().slice(0, 140) : '';
    const appliesRaw = Array.isArray(obj.appliesTo) ? obj.appliesTo : [];
    const appliesTo = appliesRaw.filter((k): k is ReformKind =>
      ALL_REFORM_KINDS.includes(k as ReformKind),
    );
    const mode: ExtraPricingMode =
      obj.mode === 'per_m2' ? 'per_m2' : obj.mode === 'per_unit' ? 'per_unit' : 'flat';
    const min = Math.round(clampNum(obj.min, 0, 0, 200000, 0));
    const max = Math.max(min, Math.round(clampNum(obj.max, min, 0, 200000, 0)));
    const unitLabel =
      typeof obj.unitLabel === 'string' && obj.unitLabel.trim()
        ? obj.unitLabel.trim().slice(0, 24)
        : undefined;
    const defaultUnits =
      mode === 'per_unit' ? Math.round(clampNum(obj.defaultUnits, 1, 1, 100, 0)) : undefined;
    const maxUnits =
      mode === 'per_unit'
        ? Math.max(defaultUnits ?? 1, Math.round(clampNum(obj.maxUnits, 20, 1, 200, 0)))
        : undefined;
    const applyTerritory = obj.applyTerritory !== false;
    out.push({
      id,
      label,
      note,
      appliesTo: appliesTo.length > 0 ? Array.from(new Set(appliesTo)) : ['integral'],
      mode,
      min,
      max,
      ...(unitLabel ? { unitLabel } : {}),
      ...(defaultUnits !== undefined ? { defaultUnits } : {}),
      ...(maxUnits !== undefined ? { maxUnits } : {}),
      applyTerritory,
    });
  }
  return out;
}

export function parseCalculatorConfigJson(raw: unknown): CalculatorAdvancedConfig {
  if (typeof raw !== 'string' || !raw.trim()) return cloneDefaultCalculatorConfig();
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const qm =
      parsed.qualityMultipliers && typeof parsed.qualityMultipliers === 'object'
        ? (parsed.qualityMultipliers as Record<string, unknown>)
        : {};
    return {
      qualityMultipliers: {
        integral: sanitizeQualityTier(qm.integral, DEFAULT_QUALITY_MULTIPLIERS.integral),
        cocina: sanitizeQualityTier(qm.cocina, DEFAULT_QUALITY_MULTIPLIERS.cocina),
        bano: sanitizeQualityTier(qm.bano, DEFAULT_QUALITY_MULTIPLIERS.bano),
        local: sanitizeQualityTier(qm.local, DEFAULT_QUALITY_MULTIPLIERS.local),
      },
      surfaceScale: sanitizeSurfaceScale(parsed.surfaceScale),
      territories: sanitizeTerritories(parsed.territories),
      extras: sanitizeExtras(parsed.extras),
      rawLocalMultiplier: clampNum(
        parsed.rawLocalMultiplier,
        DEFAULT_RAW_LOCAL_MULTIPLIER,
        1.0,
        2.5,
        2,
      ),
    };
  } catch {
    return cloneDefaultCalculatorConfig();
  }
}

export function sanitizeCalculatorConfig(config: CalculatorAdvancedConfig): CalculatorAdvancedConfig {
  return {
    qualityMultipliers: {
      integral: sanitizeQualityTier(
        config.qualityMultipliers?.integral,
        DEFAULT_QUALITY_MULTIPLIERS.integral,
      ),
      cocina: sanitizeQualityTier(
        config.qualityMultipliers?.cocina,
        DEFAULT_QUALITY_MULTIPLIERS.cocina,
      ),
      bano: sanitizeQualityTier(
        config.qualityMultipliers?.bano,
        DEFAULT_QUALITY_MULTIPLIERS.bano,
      ),
      local: sanitizeQualityTier(
        config.qualityMultipliers?.local,
        DEFAULT_QUALITY_MULTIPLIERS.local,
      ),
    },
    surfaceScale: sanitizeSurfaceScale(config.surfaceScale),
    territories: sanitizeTerritories(config.territories),
    extras: sanitizeExtras(config.extras),
    rawLocalMultiplier: clampNum(
      config.rawLocalMultiplier,
      DEFAULT_RAW_LOCAL_MULTIPLIER,
      1.0,
      2.5,
      2,
    ),
  };
}

export function getCalculatorConfigSizeInfo(config: CalculatorAdvancedConfig): {
  length: number;
  max: number;
  ratio: number;
  isOverLimit: boolean;
} {
  const length = JSON.stringify(sanitizeCalculatorConfig(config)).length;
  return {
    length,
    max: CALCULATOR_CONFIG_MAX_CHARS,
    ratio: Math.min(1, length / CALCULATOR_CONFIG_MAX_CHARS),
    isOverLimit: length > CALCULATOR_CONFIG_MAX_CHARS,
  };
}

export function serializeCalculatorConfig(config: CalculatorAdvancedConfig): string {
  const json = JSON.stringify(sanitizeCalculatorConfig(config));
  if (json.length > CALCULATOR_CONFIG_MAX_CHARS) {
    throw new Error(
      `La configuración de la calculadora (${json.length} caracteres) supera el límite seguro de ${CALCULATOR_CONFIG_MAX_CHARS}. Reduce el número de ciudades, extras o textos antes de guardar.`,
    );
  }
  return json;
}

export function normalizeTerritoryKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function matchTerritoryByQuery(
  rawQuery: string | null | undefined,
  territories: TerritoryFactor[],
): TerritoryFactor | null {
  if (!rawQuery) return null;
  const q = normalizeTerritoryKey(rawQuery);
  if (!q) return null;
  return (
    territories.find((t) => normalizeTerritoryKey(t.id) === q) ??
    territories.find((t) => normalizeTerritoryKey(t.name) === q) ??
    territories.find((t) => normalizeTerritoryKey(t.name).includes(q) || q.includes(normalizeTerritoryKey(t.id))) ??
    null
  );
}

export function resolveSurfaceScaleFactor(
  kind: ReformKind,
  area: number,
  bands: SurfaceScaleBand[],
): number {
  if (kind !== 'integral' || !bands.length) return 1.0;
  const sorted = [...bands].sort((a, b) => a.minM2 - b.minM2);
  const safeArea = Math.max(0, Number(area) || 0);
  const exact = sorted.find(
    (b) => safeArea >= b.minM2 && (b.maxM2 === null || safeArea <= b.maxM2),
  );
  if (exact) return exact.factor;
  if (safeArea < sorted[0].minM2) return sorted[0].factor;
  return sorted[sorted.length - 1].factor;
}

export function computeExtraRange(
  extra: CalculatorExtraConfig,
  area: number,
  territoryFactor: number,
  quantity?: number,
): [number, number] {
  const mult =
    extra.mode === 'per_m2'
      ? Math.max(1, area)
      : extra.mode === 'per_unit'
        ? Math.max(1, Math.min(extra.maxUnits ?? 200, Math.round(quantity ?? extra.defaultUnits ?? 1)))
        : 1;
  const tFactor = extra.applyTerritory ? territoryFactor : 1;
  return [extra.min * mult * tFactor, extra.max * mult * tFactor];
}

export function roundEstimateEur(value: number): number {
  if (value < 10000) return Math.round(value / 100) * 100;
  return Math.round(value / 500) * 500;
}

export interface CalculateEstimateInput {
  kind: ReformKind;
  area: number;
  quality: QualityTier;
  rates: CalculatorRateOverride;
  advanced: CalculatorAdvancedConfig;
  territoryFactor: number;
  activeExtras: CalculatorExtraConfig[];
  extraQuantities?: Record<string, number>;
  isRawLocal?: boolean;
  ivaMode: 'none' | '10' | '21';
}

export interface CalculateEstimateResult {
  rawBaseLow: number;
  rawBaseHigh: number;
  baseLow: number;
  baseHigh: number;
  low: number;
  high: number;
  qualityFactor: number;
  surfaceFactor: number;
  territoryFactor: number;
  rawLocalFactor: number;
  minGapFloorApplied: boolean;
}

export function calculateReformEstimate(input: CalculateEstimateInput): CalculateEstimateResult {
  const safeArea = Math.max(1, Number(input.area) || 1);
  const tFactor = clampNum(input.territoryFactor, 1.0, 0.5, 2.5, 3);
  const qMap =
    input.advanced.qualityMultipliers?.[input.kind] ?? DEFAULT_QUALITY_MULTIPLIERS[input.kind];
  const qFactor = clampNum(qMap[input.quality], 1.0, 0.2, 5, 3);
  const sFactor = resolveSurfaceScaleFactor(input.kind, safeArea, input.advanced.surfaceScale);
  const rawLocalFactor =
    input.kind === 'local' && input.isRawLocal
      ? clampNum(input.advanced.rawLocalMultiplier, DEFAULT_RAW_LOCAL_MULTIPLIER, 1.0, 2.5, 2)
      : 1.0;

  let extrasLow = 0;
  let extrasHigh = 0;
  for (const extra of input.activeExtras) {
    const qty = input.extraQuantities?.[extra.id];
    const [lo, hi] = computeExtraRange(extra, safeArea, tFactor, qty);
    extrasLow += lo;
    extrasHigh += hi;
  }

  const floorLow = input.rates.baseMin * tFactor * qFactor * rawLocalFactor;
  const floorHigh = input.rates.baseMax * tFactor * qFactor * rawLocalFactor;
  const areaLow = safeArea * input.rates.minM2 * tFactor * qFactor * sFactor * rawLocalFactor;
  const areaHigh = safeArea * input.rates.maxM2 * tFactor * qFactor * sFactor * rawLocalFactor;

  const minGapFloorApplied = areaLow < floorLow;
  const rawBaseLow = Math.max(floorLow, areaLow) + extrasLow;
  const rawBaseHigh = Math.max(floorHigh, areaHigh) + extrasHigh;

  const baseLow = roundEstimateEur(rawBaseLow);
  const baseHigh = Math.max(
    baseLow + (baseLow < 10000 ? 500 : 1500),
    roundEstimateEur(rawBaseHigh),
  );

  const ivaMult = input.ivaMode === '10' ? 1.1 : input.ivaMode === '21' ? 1.21 : 1;
  const low = ivaMult === 1 ? baseLow : roundEstimateEur(baseLow * ivaMult);
  const high =
    ivaMult === 1
      ? baseHigh
      : Math.max(low + (low < 10000 ? 500 : 1500), roundEstimateEur(baseHigh * ivaMult));

  return {
    rawBaseLow: Math.round(rawBaseLow),
    rawBaseHigh: Math.round(rawBaseHigh),
    baseLow,
    baseHigh,
    low,
    high,
    qualityFactor: qFactor,
    surfaceFactor: sFactor,
    territoryFactor: tFactor,
    rawLocalFactor,
    minGapFloorApplied,
  };
}
