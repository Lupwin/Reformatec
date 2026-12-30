import {
  ArrowRight,
  Calculator,
  Check,
  Copy,
  Download,
  Info,
  MapPin,
  MessageCircle,
  Printer,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { useSiteConfig } from '../components/SiteConfigProvider';
import { type ServiceOption } from '../config/site';
import {
  calculateReformEstimate,
  matchTerritoryByQuery,
  type QualityTier,
  type ReformKind,
} from '../utils/calculatorConfig';
import { CONTRACT_LOGO_URL } from '../utils/contractTemplates';

interface EstimatorPrefill {
  service: ServiceOption;
  budget: string;
  surfaceM2: string;
  location?: string;
  description: string;
}

interface CalculatorPageProps {
  onNavigate: (path: string) => void;
  onUseEstimate: (prefill: EstimatorPrefill) => void;
}

const REFORM_META: Record<
  ReformKind,
  {
    label: string;
    service: ServiceOption;
    defaultArea: number;
    minArea: number;
    maxArea: number;
  }
> = {
  integral: {
    label: 'Reforma integral de vivienda',
    service: 'Reforma integral',
    defaultArea: 80,
    minArea: 25,
    maxArea: 300,
  },
  cocina: {
    label: 'Reforma de cocina',
    service: 'Cocina',
    defaultArea: 12,
    minArea: 4,
    maxArea: 60,
  },
  bano: {
    label: 'Reforma de baño',
    service: 'Baño',
    defaultArea: 6,
    minArea: 2,
    maxArea: 30,
  },
  local: {
    label: 'Acondicionamiento de local / oficina',
    service: 'Local comercial',
    defaultArea: 90,
    minArea: 20,
    maxArea: 500,
  },
};

const QUALITY_LABELS: Record<QualityTier, { label: string; note: string }> = {
  funcional: {
    label: 'Funcional / estándar',
    note: 'Materiales prácticos y duraderos con excelente relación calidad-precio.',
  },
  media: {
    label: 'Gama media',
    note: 'Acabados actuales, carpintería cuidada y buen equilibrio de calidades (referencia base).',
  },
  alta: {
    label: 'Gama alta',
    note: 'Materiales premium, soluciones a medida y mayor detalle de diseño.',
  },
};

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

type IvaMode = 'none' | '10' | '21';

export function CalculatorPage({ onNavigate, onUseEstimate }: CalculatorPageProps) {
  const { config: siteConfig } = useSiteConfig();
  const advanced = siteConfig.calculatorConfig;
  const territories = advanced.territories;

  const [kind, setKind] = useState<ReformKind>('integral');
  const [area, setArea] = useState<number>(REFORM_META.integral.defaultArea);
  const [quality, setQuality] = useState<QualityTier>('media');
  const [isRawLocal, setIsRawLocal] = useState<boolean>(false);
  const [territoryId, setTerritoryId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'nacional';
    const zonaParam = new URLSearchParams(window.location.search).get('zona');
    return matchTerritoryByQuery(zonaParam, territories)?.id ?? 'nacional';
  });
  const [selectedExtras, setSelectedExtras] = useState<string[]>([]);
  const [extraQuantities, setExtraQuantities] = useState<Record<string, number>>({});
  const [ivaMode, setIvaMode] = useState<IvaMode>('none');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Re-sync if remote siteConfig finishes loading after initial mount and URL specifies ?zona=
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const zonaParam = new URLSearchParams(window.location.search).get('zona');
    if (!zonaParam) return;
    const matched = matchTerritoryByQuery(zonaParam, territories);
    if (matched) setTerritoryId(matched.id);
  }, [territories]);

  const meta = REFORM_META[kind];
  const rates = siteConfig.calculatorRates[kind];

  const selectedTerritory = useMemo(
    () =>
      territories.find((t) => t.id === territoryId) ??
      territories[0] ?? {
        id: 'nacional',
        name: 'Media nacional (España)',
        factor: 1.0,
        priority: 1 as const,
        confidence: 'alta' as const,
      },
    [territories, territoryId],
  );

  const priority1Territories = useMemo(
    () => territories.filter((t) => t.priority === 1),
    [territories],
  );
  const priority2Territories = useMemo(
    () => territories.filter((t) => t.priority === 2),
    [territories],
  );

  const availableExtras = useMemo(
    () => advanced.extras.filter((extra) => extra.appliesTo.includes(kind)),
    [advanced.extras, kind],
  );

  const handleKindChange = (next: ReformKind) => {
    setKind(next);
    setArea(REFORM_META[next].defaultArea);
    if (next !== 'local') setIsRawLocal(false);
    setSelectedExtras((prev) =>
      prev.filter((id) =>
        advanced.extras.some((item) => item.id === id && item.appliesTo.includes(next)),
      ),
    );
  };

  const toggleExtra = (id: string) => {
    setSelectedExtras((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const setExtraUnitQty = (id: string, value: number, maxUnits = 200) => {
    const clean = Math.min(maxUnits, Math.max(1, Math.round(value) || 1));
    setExtraQuantities((prev) => ({ ...prev, [id]: clean }));
  };

  const activeExtrasList = useMemo(
    () => availableExtras.filter((extra) => selectedExtras.includes(extra.id)),
    [availableExtras, selectedExtras],
  );

  const estimate = useMemo(
    () =>
      calculateReformEstimate({
        kind,
        area,
        quality,
        rates,
        advanced,
        territoryFactor: selectedTerritory.factor,
        activeExtras: activeExtrasList,
        extraQuantities,
        isRawLocal,
        ivaMode,
      }),
    [
      kind,
      area,
      quality,
      rates,
      advanced,
      selectedTerritory.factor,
      activeExtrasList,
      extraQuantities,
      isRawLocal,
      ivaMode,
    ],
  );

  const ivaLabel =
    ivaMode === '10'
      ? 'con IVA reducido orientativo 10%'
      : ivaMode === '21'
        ? 'con IVA general 21%'
        : 'sin IVA';

  const budgetOption = useMemo(
    () => mapToBudgetOption(estimate.baseLow, estimate.baseHigh),
    [estimate.baseLow, estimate.baseHigh],
  );

  const summaryText = useMemo(() => {
    const rawNote = kind === 'local' && isRawLocal ? ' (local entregado en bruto)' : '';
    const extrasText =
      activeExtrasList.length > 0
        ? ` Extras seleccionados: ${activeExtrasList
            .map((item) => {
              if (item.mode === 'per_unit') {
                const qty = extraQuantities[item.id] ?? item.defaultUnits ?? 1;
                return `${item.label} (${qty} ${item.unitLabel || 'ud'})`;
              }
              return item.label;
            })
            .join(', ')}.`
        : '';
    return `Estimación orientativa consultada en la web: ${meta.label}${rawNote} de aprox. ${area} m² en ${selectedTerritory.name}, acabados "${QUALITY_LABELS[quality].label}" (rango orientativo ${formatEur(estimate.low)} – ${formatEur(estimate.high)} ${ivaLabel}).${extrasText} `;
  }, [
    activeExtrasList,
    area,
    estimate.high,
    estimate.low,
    extraQuantities,
    isRawLocal,
    ivaLabel,
    kind,
    meta.label,
    quality,
    selectedTerritory.name,
  ]);

  const handleContinue = () => {
    const prefillLocation =
      selectedTerritory.id !== 'nacional' ? selectedTerritory.name : undefined;
    onUseEstimate({
      service: meta.service,
      budget: budgetOption,
      surfaceM2: String(area),
      location: prefillLocation,
      description: summaryText,
    });
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(
        `${summaryText.trim()}\nPrecios orientativos: pueden variar según la cotización real del colaborador.`,
      );
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const { downloadCalculatorSummaryPdf } = await import('../utils/calculatorSummaryPdf');
      const formattedExtras = activeExtrasList.map((item) => {
        if (item.mode === 'per_unit') {
          const qty = extraQuantities[item.id] ?? item.defaultUnits ?? 1;
          return `${item.label} (${qty} ${item.unitLabel || 'ud'})`;
        }
        return item.label;
      });
      await downloadCalculatorSummaryPdf({
        brandName: siteConfig.brandName,
        logoUrl: CONTRACT_LOGO_URL,
        reformLabel: meta.label,
        isRawLocal: kind === 'local' && isRawLocal,
        zoneName: selectedTerritory.name,
        areaM2: area,
        qualityLabel: QUALITY_LABELS[quality].label,
        ivaLabel,
        rangeText: `${formatEur(estimate.low)} – ${formatEur(estimate.high)}`,
        extras: formattedExtras,
        contactEmail: siteConfig.contactEmail,
        whatsappDisplay: siteConfig.whatsappDisplay,
      });
    } finally {
      setDownloadingPdf(false);
    }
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
        subtitle="Ajusta el tipo de trabajo, la ciudad o zona, los metros cuadrados, los acabados y los posibles extras para hacerte una idea inicial antes de solicitar una valoración real."
        onNavigate={onNavigate}
      />

      <section className="bg-[#F5F6F7] py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] grid-cols-1 gap-8 px-5 sm:px-8 lg:grid-cols-12 lg:items-start lg:gap-10 lg:px-10">
          {/* Controls */}
          <div className="space-y-8 border border-[#14263D]/12 bg-white p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div>
              <p className="text-sm font-bold text-[#14263D]">1. ¿Qué quieres reformar?</p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(Object.keys(REFORM_META) as ReformKind[]).map((key) => {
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
                      {REFORM_META[key].label}
                    </button>
                  );
                })}
              </div>

              {kind === 'local' && (
                <label className="mt-3 flex cursor-pointer items-start gap-3 border border-[#14263D]/15 bg-[#faf7f1] p-3.5 text-xs">
                  <input
                    type="checkbox"
                    checked={isRawLocal}
                    onChange={(e) => setIsRawLocal(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#14263D]"
                  />
                  <span>
                    <span className="block font-bold text-[#14263D]">
                      El local está en bruto (sin acondicionar)
                    </span>
                    <span className="mt-0.5 block leading-relaxed text-[#5a6470]">
                      Aplica un recargo orientativo (+
                      {Math.round((advanced.rawLocalMultiplier - 1) * 100)} %) por acometidas,
                      solera, aseos adaptados y escaparate. Requiere proyecto de actividad y
                      presupuesto a medida.
                    </span>
                  </span>
                </label>
              )}
            </div>

            <div>
              <label
                htmlFor="calc-territory"
                className="flex items-center gap-1.5 text-sm font-bold text-[#14263D]"
              >
                <MapPin className="h-4 w-4 text-[#C69A57]" aria-hidden="true" />
                2. Ciudad o zona de la obra
              </label>
              <select
                id="calc-territory"
                value={selectedTerritory.id}
                onChange={(e) => setTerritoryId(e.target.value)}
                className="mt-3 w-full border border-[#14263D]/25 bg-white px-4 py-3 text-sm font-medium text-[#14263D] focus:border-[#005AA7] focus:outline-none focus:ring-2 focus:ring-[#005AA7]/20"
              >
                {priority1Territories.length > 0 && (
                  <optgroup label="Referencia nacional y zonas principales">
                    {priority1Territories.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {priority2Territories.length > 0 && (
                  <optgroup label="Otras capitales y provincias">
                    {priority2Territories.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {selectedTerritory.confidence === 'estimada' && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#5a6470]">
                  Para esta zona se aplica una estimación territorial inicial que se afina en la
                  cotización real de nuestros colaboradores.
                </p>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label htmlFor="calc-area" className="text-sm font-bold text-[#14263D]">
                  3. Superficie aproximada
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="calc-area-number"
                    type="number"
                    inputMode="numeric"
                    min={meta.minArea}
                    max={meta.maxArea}
                    value={area}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setArea(Math.min(meta.maxArea, Math.max(meta.minArea, Math.round(val))));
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
                min={meta.minArea}
                max={meta.maxArea}
                step={1}
                value={area}
                onChange={(e) => setArea(Number(e.target.value))}
                className="mt-4 h-2 w-full cursor-pointer appearance-none bg-[#14263D]/15 accent-[#C69A57]"
              />
              <div className="mt-1.5 flex justify-between text-xs text-[#5a6470] tabular-nums">
                <span>{meta.minArea} m²</span>
                <span>{meta.maxArea} m²</span>
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-[#14263D]">4. Nivel de acabados</p>
              <div className="mt-3 space-y-2.5">
                {(['funcional', 'media', 'alta'] as QualityTier[]).map((tier) => {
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
                        {QUALITY_LABELS[tier].label}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#5a6470]">
                        {QUALITY_LABELS[tier].note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {availableExtras.length > 0 && (
              <div>
                <p className="text-sm font-bold text-[#14263D]">
                  5. Extras frecuentes <span className="font-normal text-[#5a6470]">(opcional)</span>
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {availableExtras.map((extra) => {
                    const checked = selectedExtras.includes(extra.id);
                    const qty = extraQuantities[extra.id] ?? extra.defaultUnits ?? 1;
                    return (
                      <div
                        key={extra.id}
                        className={`border transition-colors ${
                          checked
                            ? 'border-[#C69A57] bg-[#faf7f1]'
                            : 'border-[#14263D]/15 bg-white hover:bg-[#F5F6F7]'
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={checked}
                          onClick={() => toggleExtra(extra.id)}
                          className="flex w-full cursor-pointer items-start gap-3 p-3.5 text-left"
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
                            {extra.note && (
                              <span className="mt-0.5 block text-[11px] leading-snug text-[#5a6470]">
                                {extra.note}
                              </span>
                            )}
                          </span>
                        </button>
                        {checked && extra.mode === 'per_unit' && (
                          <div className="flex items-center justify-between gap-2 border-t border-[#C69A57]/30 px-3.5 py-2 text-xs">
                            <span className="text-[#5a6470]">
                              Cantidad ({extra.unitLabel || 'ud'}):
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={extra.maxUnits ?? 200}
                              value={qty}
                              onChange={(e) =>
                                setExtraUnitQty(
                                  extra.id,
                                  Number(e.target.value),
                                  extra.maxUnits ?? 200,
                                )
                              }
                              aria-label={`Cantidad para ${extra.label}`}
                              className="w-16 border border-[#14263D]/25 bg-white px-2 py-1 text-right text-xs font-semibold tabular-nums focus:border-[#005AA7] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-sm font-bold text-[#14263D]">
                {availableExtras.length > 0 ? '6.' : '5.'} Orientación fiscal (IVA){' '}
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
                *Desde el 1 de diciembre de 2026 (RDL 29/2026), el IVA reducido del 10 % solo aplica
                a reformas de vivienda habitual, comunidades de propietarios o viviendas destinadas
                al alquiler habitual cuando se cumplen los cuatro requisitos a la vez: antigüedad
                &gt; 2 años, materiales aportados por la empresa ≤ 40 % de la base sin IVA y{' '}
                <strong>pago exclusivo por medios bancarios</strong> (tarjeta, transferencia, cheque
                nominativo o ingreso en cuenta). Si se paga en efectivo, tributa al 21 %.
              </p>
            </div>
          </div>

          {/* Result card */}
          <div className="border-t-4 border-[#C69A57] bg-[#14263D] p-7 text-white sm:p-9 lg:sticky lg:top-[90px] lg:col-span-5">
            <div className="mb-5 hidden items-center gap-3 border-b border-white/15 pb-4 print:flex">
              <img
                src={CONTRACT_LOGO_URL}
                alt={siteConfig.brandName}
                className="h-10 w-auto object-contain"
              />
              <div>
                <p className="font-display text-base font-bold uppercase tracking-wide text-white">
                  {siteConfig.brandName}
                </p>
                <p className="text-[10px] uppercase tracking-wider text-[#C69A57]">
                  Estimación orientativa de reforma
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#C69A57]">
              <Calculator className="h-4 w-4" aria-hidden="true" />
              Rango orientativo estimado
            </div>

            <p className="mt-5 font-display text-3xl font-bold leading-tight tabular-nums sm:text-4xl">
              {formatEur(estimate.low)} – {formatEur(estimate.high)}
            </p>
            <p className="mt-1 text-xs font-medium text-[#C69A57]">{ivaLabel}</p>
            <p className="mt-2.5 text-xs leading-relaxed text-white/80">
              Precios orientativos: pueden variar respecto a la cotización facilitada o desarrollada
              por nuestros colaboradores.
            </p>

            <dl className="mt-5 space-y-2.5 border-y border-white/15 py-5 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Tipo</dt>
                <dd className="text-right font-semibold">
                  {meta.label}
                  {kind === 'local' && isRawLocal ? ' · En bruto' : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Zona</dt>
                <dd className="text-right font-semibold">{selectedTerritory.name}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Superficie</dt>
                <dd className="font-semibold tabular-nums">{area} m²</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-white/75">Acabados</dt>
                <dd className="font-semibold">{QUALITY_LABELS[quality].label}</dd>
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

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 print:hidden">
              <button
                type="button"
                onClick={() => void handleDownloadPdf()}
                disabled={downloadingPdf}
                className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 border border-white/25 bg-white/5 px-3 py-2 text-xs font-semibold text-white/95 transition-colors hover:border-[#C69A57] hover:bg-white/15 disabled:cursor-wait disabled:opacity-70"
              >
                <Download className="h-3.5 w-3.5 shrink-0 text-[#C69A57]" aria-hidden="true" />
                {downloadingPdf ? 'Generando PDF…' : 'Descargar PDF'}
              </button>
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 border border-white/25 bg-white/5 px-3 py-2 text-xs font-semibold text-white/95 transition-colors hover:border-white/60 hover:bg-white/15"
              >
                {copiedSummary ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-[#4ade80]" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                {copiedSummary ? 'Resumen copiado' : 'Copiar resumen'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-2 inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 px-4 py-1.5 text-[11px] font-medium text-white/70 transition-colors hover:text-white print:hidden"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Imprimir vista
            </button>

            <div className="mt-5 flex items-start gap-2.5 text-xs leading-relaxed text-white/75">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#C69A57]" aria-hidden="true" />
              <p>
                Los precios mostrados en esta calculadora son únicamente orientativos y pueden sufrir
                cambios respecto a las cotizaciones finales facilitadas o desarrolladas por
                nuestros colaboradores tras valorar cada caso real. No constituyen un presupuesto
                vinculante ni incluyen licencias, proyectos técnicos, electrodomésticos ni
                mobiliario suelto.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
