import { ArrowRight, Calculator, Check, Info, MessageCircle, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { type ServiceOption } from '../config/site';

interface EstimatorPrefill {
  service: ServiceOption;
  budget: string;
  surfaceM2: string;
  description: string;
}

interface CalculatorPageProps {
  onNavigate: (path: string) => void;
  onUseEstimate: (prefill: EstimatorPrefill) => void;
}

type ReformKind = 'integral' | 'cocina' | 'bano' | 'local';
type QualityTier = 'funcional' | 'media' | 'alta';

interface ExtraItem {
  id: string;
  label: string;
  note: string;
  appliesTo: ReformKind[];
  addRange: [number, number];
}

const OPTIONAL_EXTRAS: ExtraItem[] = [
  {
    id: 'instalaciones',
    label: 'Renovar fontanería y electricidad',
    note: 'Sustitución completa de tuberías y cuadro eléctrico',
    appliesTo: ['integral', 'cocina', 'bano', 'local'],
    addRange: [2500, 4800],
  },
  {
    id: 'distribucion',
    label: 'Cambiar distribución o abrir espacios',
    note: 'Demolición de tabiques no estructurales y nueva tabiquería',
    appliesTo: ['integral', 'cocina', 'local'],
    addRange: [2200, 4500],
  },
  {
    id: 'ventanas',
    label: 'Sustituir ventanas exteriores',
    note: 'Carpintería PVC o aluminio con rotura de puente térmico',
    appliesTo: ['integral', 'local'],
    addRange: [3000, 6500],
  },
  {
    id: 'clima',
    label: 'Climatización o aerotermia',
    note: 'Aire acondicionado por conductos, splits o sistema eficiente',
    appliesTo: ['integral', 'local'],
    addRange: [2800, 6000],
  },
];

const REFORM_RATES: Record<
  ReformKind,
  {
    label: string;
    service: ServiceOption;
    defaultArea: number;
    minArea: number;
    maxArea: number;
    perM2: [number, number];
    baseFloor: [number, number];
  }
> = {
  integral: {
    label: 'Reforma integral de vivienda',
    service: 'Reforma integral',
    defaultArea: 80,
    minArea: 25,
    maxArea: 300,
    perM2: [520, 780],
    baseFloor: [14000, 22000],
  },
  cocina: {
    label: 'Reforma de cocina',
    service: 'Cocina',
    defaultArea: 12,
    minArea: 4,
    maxArea: 60,
    perM2: [850, 1300],
    baseFloor: [7000, 11000],
  },
  bano: {
    label: 'Reforma de baño',
    service: 'Baño',
    defaultArea: 6,
    minArea: 2,
    maxArea: 30,
    perM2: [900, 1450],
    baseFloor: [3800, 6200],
  },
  local: {
    label: 'Acondicionamiento de local',
    service: 'Local comercial',
    defaultArea: 90,
    minArea: 20,
    maxArea: 500,
    perM2: [430, 720],
    baseFloor: [12000, 20000],
  },
};

const QUALITY_MULTIPLIERS: Record<QualityTier, { label: string; note: string; factor: number }> = {
  funcional: {
    label: 'Funcional / estándar',
    note: 'Materiales prácticos y duraderos con excelente relación calidad-precio.',
    factor: 0.9,
  },
  media: {
    label: 'Gama media',
    note: 'Acabados actuales, carpintería cuidada y buen equilibrio de calidades.',
    factor: 1.08,
  },
  alta: {
    label: 'Gama alta',
    note: 'Materiales premium, soluciones a medida y mayor detalle de diseño.',
    factor: 1.35,
  },
};

function roundTo500(value: number): number {
  return Math.round(value / 500) * 500;
}

function formatEur(value: number): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(value);
}

function mapToBudgetOption(low: number, high: number): string {
  const avg = (low + high) / 2;
  if (avg < 5000) return 'Menos de 5.000 €';
  if (avg <= 15000) return 'Entre 5.000 y 15.000 €';
  if (avg <= 30000) return 'Entre 15.000 y 30.000 €';
  return 'Más de 30.000 €';
}

const TRADE_SHARES: Record<ReformKind, { label: string; pct: number }[]> = {
  integral: [
    { label: 'Demoliciones y protecciones', pct: 0.1 },
    { label: 'Albañilería, tabiquería y pladur', pct: 0.25 },
    { label: 'Fontanería, electricidad y clima', pct: 0.28 },
    { label: 'Revestimientos, carpintería y pintura', pct: 0.37 },
  ],
  cocina: [
    { label: 'Demolición y retirada', pct: 0.12 },
    { label: 'Fontanería y electricidad', pct: 0.22 },
    { label: 'Revestimientos y albañilería', pct: 0.2 },
    { label: 'Mobiliario, encimera y acabados', pct: 0.46 },
  ],
  bano: [
    { label: 'Demolición y escombros', pct: 0.14 },
    { label: 'Fontanería y electricidad', pct: 0.28 },
    { label: 'Alicatado y solado', pct: 0.26 },
    { label: 'Sanitarios, ducha, mampara y mueble', pct: 0.32 },
  ],
  local: [
    { label: 'Demoliciones y acondicionamiento', pct: 0.12 },
    { label: 'Tabiquería, techos y suelos', pct: 0.3 },
    { label: 'Instalaciones, iluminación y clima', pct: 0.32 },
    { label: 'Carpintería, escaparate y pintura', pct: 0.26 },
  ],
};

type IvaMode = 'none' | '10' | '21';

export function CalculatorPage({ onNavigate, onUseEstimate }: CalculatorPageProps) {
  const { config: siteConfig } = useSiteConfig();
  const [kind, setKind] = useState<ReformKind>('integral');
  const [area, setArea] = useState<number>(REFORM_RATES.integral.defaultArea);
  const [quality, setQuality] = useState<QualityTier>('media');
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);
  const [ivaMode, setIvaMode] = useState<IvaMode>('none');

  const config = useMemo(() => {
    const base = REFORM_RATES[kind];
    const override = siteConfig.calculatorRates[kind];
    return {
      ...base,
      perM2: [override.minM2, override.maxM2] as [number, number],
      baseFloor: [override.baseMin, override.baseMax] as [number, number],
    };
  }, [kind, siteConfig.calculatorRates]);
  const availableExtras = useMemo(
    () => OPTIONAL_EXTRAS.filter((extra) => extra.appliesTo.includes(kind)),
    [kind],
  );

  const handleKindChange = (next: ReformKind) => {
    setKind(next);
    setArea(REFORM_RATES[next].defaultArea);
    setSelectedExtras((prev) =>
      prev.filter((id) =>
        OPTIONAL_EXTRAS.some((item) => item.id === id && item.appliesTo.includes(next)),
      ),
    );
  };

  const toggleExtra = (id: string) => {
    setSelectedExtras((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const activeExtrasList = useMemo(
    () => availableExtras.filter((extra) => selectedExtras.includes(extra.id)),
    [availableExtras, selectedExtras],
  );

  const estimate = useMemo(() => {
    const q = QUALITY_MULTIPLIERS[quality].factor;
    const extrasLow = activeExtrasList.reduce((acc, item) => acc + item.addRange[0], 0);
    const extrasHigh = activeExtrasList.reduce((acc, item) => acc + item.addRange[1], 0);
    const rawLow = Math.max(config.baseFloor[0], area * config.perM2[0]) * q + extrasLow;
    const rawHigh = Math.max(config.baseFloor[1], area * config.perM2[1]) * q + extrasHigh;
    const baseLow = roundTo500(rawLow);
    const baseHigh = Math.max(baseLow + 1500, roundTo500(rawHigh));
    const ivaMultiplier = ivaMode === '10' ? 1.1 : ivaMode === '21' ? 1.21 : 1;
    const low = ivaMultiplier === 1 ? baseLow : roundTo500(baseLow * ivaMultiplier);
    const high = ivaMultiplier === 1 ? baseHigh : Math.max(low + 1500, roundTo500(baseHigh * ivaMultiplier));
    const mid = (baseLow + baseHigh) / 2;
    const breakdown = TRADE_SHARES[kind].map((item) => ({
      label: item.label,
      pct: Math.round(item.pct * 100),
      approxEur: roundTo500(mid * item.pct),
    }));
    return {
      low,
      high,
      baseLow,
      baseHigh,
      breakdown,
      budgetOption: mapToBudgetOption(baseLow, baseHigh),
    };
  }, [area, config, quality, activeExtrasList, ivaMode, kind]);

  const ivaLabel =
    ivaMode === '10'
      ? 'con IVA reducido orientativo 10%'
      : ivaMode === '21'
        ? 'con IVA general 21%'
        : 'sin IVA';

  const summaryText = useMemo(() => {
    const extrasText =
      activeExtrasList.length > 0
        ? ` Extras seleccionados: ${activeExtrasList.map((item) => item.label).join(', ')}.`
        : '';
    return `Estimación orientativa consultada en la web: ${config.label} de aprox. ${area} m², acabados "${QUALITY_MULTIPLIERS[quality].label}" (rango orientativo ${formatEur(estimate.low)} – ${formatEur(estimate.high)} ${ivaLabel}).${extrasText} `;
  }, [activeExtrasList, area, config.label, estimate.high, estimate.low, quality, ivaLabel]);

  const handleContinue = () => {
    onUseEstimate({
      service: config.service,
      budget: estimate.budgetOption,
      surfaceM2: String(area),
      description: summaryText,
    });
  };

  const waDigits = siteConfig.whatsappNumber.replace(/\D/g, '');
  const whatsappEstimateUrl =
    waDigits.length >= 9
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
          `Hola, acabo de usar la calculadora de ${siteConfig.brandName}:\n${summaryText.trim()}\n¿Me podéis orientar sobre los siguientes pasos?`,
        )}`
      : '';

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Inicio', href: '/' }, { label: 'Calculadora orientativa' }]}
        eyebrow="Estimador gratuito"
        title="Calcula un rango orientativo para tu reforma"
        subtitle="Ajusta el tipo de trabajo, los metros cuadrados, los acabados y los posibles extras para hacerte una idea inicial antes de solicitar una valoración real."
        onNavigate={onNavigate}
      />

      <section className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-10 lg:px-10">
          {/* Controls */}
          <div className="space-y-8 border border-[#14263D]/12 bg-white p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div>
              <p className="text-sm font-bold text-[#14263D]">1. ¿Qué quieres reformar?</p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(Object.keys(REFORM_RATES) as ReformKind[]).map((key) => {
                  const active = kind === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKindChange(key)}
                      className={`cursor-pointer border px-4 py-3.5 text-left text-sm font-semibold transition-colors ${
                        active
                          ? 'border-[#14263D] bg-[#14263D] text-white'
                          : 'border-[#14263D]/15 bg-[#F5F6F7] text-[#14263D] hover:border-[#C69A57] hover:bg-white'
                      }`}
                    >
                      {REFORM_RATES[key].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label htmlFor="calc-area" className="text-sm font-bold text-[#14263D]">
                  2. Superficie aproximada
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="calc-area-number"
                    type="number"
                    inputMode="numeric"
                    min={config.minArea}
                    max={config.maxArea}
                    value={area}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setArea(Math.min(config.maxArea, Math.max(config.minArea, Math.round(val))));
                      }
                    }}
                    aria-label="Superficie exacta en metros cuadrados"
                    className="w-24 border border-[#14263D]/25 bg-white px-3 py-1.5 text-right font-display text-xl font-bold text-[#14263D] tabular-nums focus:border-[#005AA7] focus:outline-none focus:ring-2 focus:ring-[#005AA7]/20"
                  />
                  <span className="font-display text-lg font-bold text-[#5a6470]">m²</span>
                </div>
              </div>
              <input
                id="calc-area"
                type="range"
                min={config.minArea}
                max={config.maxArea}
                step={1}
                value={area}
                onChange={(e) => setArea(Number(e.target.value))}
                className="mt-4 h-2 w-full cursor-pointer appearance-none bg-[#14263D]/15 accent-[#C69A57]"
              />
              <div className="mt-1.5 flex justify-between text-xs text-[#5a6470] tabular-nums">
                <span>{config.minArea} m²</span>
                <span>{config.maxArea} m²</span>
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[#14263D]">3. Nivel de acabados</p>
              <div className="mt-3 space-y-2.5">
                {(Object.keys(QUALITY_MULTIPLIERS) as QualityTier[]).map((tier) => {
                  const active = quality === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setQuality(tier)}
                      className={`w-full cursor-pointer border p-4 text-left transition-colors ${
                        active
                          ? 'border-[#C69A57] bg-[#faf7f1]'
                          : 'border-[#14263D]/15 bg-white hover:bg-[#F5F6F7]'
                      }`}
                    >
                      <p className="text-sm font-bold text-[#14263D]">
                        {QUALITY_MULTIPLIERS[tier].label}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5a6470]">
                        {QUALITY_MULTIPLIERS[tier].note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[#14263D]">
                4. Extras frecuentes <span className="font-normal text-[#5a6470]">(opcional)</span>
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {availableExtras.map((extra) => {
                  const checked = selectedExtras.includes(extra.id);
                  return (
                    <button
                      key={extra.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleExtra(extra.id)}
                      className={`flex cursor-pointer items-start gap-3 border p-3.5 text-left transition-colors ${
                        checked
                          ? 'border-[#C69A57] bg-[#faf7f1]'
                          : 'border-[#14263D]/15 bg-white hover:bg-[#F5F6F7]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center border ${
                          checked
                            ? 'border-[#14263D] bg-[#14263D] text-white'
                            : 'border-[#14263D]/30 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span>
                        <span className="block text-xs font-bold text-[#14263D]">
                          {extra.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#5a6470]">
                          {extra.note}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[#14263D]">
                5. Orientación fiscal (IVA){' '}
                <span className="font-normal text-[#5a6470]">(opcional)</span>
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(
                  [
                    { key: 'none', label: 'Sin IVA' },
                    { key: '10', label: 'IVA 10% (vivienda*)' },
                    { key: '21', label: 'IVA 21% (general)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setIvaMode(opt.key)}
                    className={`cursor-pointer border px-3 py-2.5 text-xs font-semibold transition-colors ${
                      ivaMode === opt.key
                        ? 'border-[#14263D] bg-[#14263D] text-white'
                        : 'border-[#14263D]/15 bg-[#F5F6F7] text-[#14263D] hover:border-[#C69A57] hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#5a6470]">
                *El tipo reducido del 10% solo aplica a reformas de vivienda habitual que cumplan
                los requisitos legales de Hacienda (materiales ≤ 40%, antigüedad &gt; 2 años, etc.).
              </p>
            </div>
          </div>

          {/* Result card */}
          <div className="border-t-4 border-[#C69A57] bg-[#14263D] p-7 text-white sm:p-9 lg:sticky lg:top-[90px] lg:col-span-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#C69A57]">
              <Calculator className="h-4 w-4" aria-hidden="true" />
              Rango orientativo estimado
            </div>

            <p className="mt-5 font-display text-3xl font-bold leading-tight tabular-nums sm:text-4xl">
              {formatEur(estimate.low)} – {formatEur(estimate.high)}
            </p>
            <p className="mt-1 text-xs font-medium text-[#C69A57]">{ivaLabel}</p>

            <dl className="mt-5 space-y-2.5 border-y border-white/15 py-5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Tipo</dt>
                <dd className="text-right font-semibold">{config.label}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Superficie</dt>
                <dd className="font-semibold tabular-nums">{area} m²</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Acabados</dt>
                <dd className="font-semibold">{QUALITY_MULTIPLIERS[quality].label}</dd>
              </div>
              {activeExtrasList.length > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-white/75">Extras</dt>
                  <dd className="text-right font-semibold tabular-nums">
                    {activeExtrasList.length}{' '}
                    {activeExtrasList.length === 1 ? 'añadido' : 'añadidos'}
                  </dd>
                </div>
              )}
            </dl>

            {/* Desglose orientativo por partidas (base sin IVA) */}
            <div className="mt-5 border-b border-white/15 pb-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-white/70">
                Reparto orientativo por partidas (sin IVA)
              </p>
              <ul className="mt-3 space-y-2 text-xs">
                {estimate.breakdown.map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-3">
                    <span className="text-white/80">
                      {row.label} <span className="text-white/50">({row.pct}%)</span>
                    </span>
                    <span className="shrink-0 font-semibold text-white tabular-nums">
                      ~{formatEur(row.approxEur)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={handleContinue}
              className="mt-6 inline-flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 bg-[#C69A57] px-6 py-3.5 text-sm font-semibold text-[#0e1b2c] transition-colors hover:bg-[#d4ab6b]"
            >
              Solicitar presupuesto real con estos datos
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {whatsappEstimateUrl && (
              <a
                href={whatsappEstimateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center gap-2 border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white/18"
              >
                <MessageCircle className="h-4 w-4 shrink-0 text-[#4ade80]" aria-hidden="true" />
                Escribir por WhatsApp con esta estimación
              </a>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-3 inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 border border-white/20 px-4 py-2 text-xs font-semibold text-white/85 transition-colors hover:border-white/50 hover:text-white print:hidden"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Imprimir o guardar resumen en PDF
            </button>

            <div className="mt-5 flex items-start gap-2.5 text-xs leading-relaxed text-white/75">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C69A57]" aria-hidden="true" />
              <p>
                Esta cifra es únicamente una estimación orientativa y no constituye un presupuesto
                vinculante ni incluye licencias, proyectos técnicos o particularidades del inmueble.
                El presupuesto definitivo lo prepara la empresa colaboradora tras valorar el espacio
                real.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
