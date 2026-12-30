import { AlertTriangle, ChevronDown, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ALL_REFORM_KINDS,
  type CalculatorAdvancedConfig,
  type CalculatorExtraConfig,
  type CalculatorRatesMap,
  cloneDefaultCalculatorConfig,
  createCalculatorItemId,
  DEFAULT_CALCULATOR_EXTRAS,
  DEFAULT_CALCULATOR_RATES,
  DEFAULT_QUALITY_MULTIPLIERS,
  DEFAULT_RAW_LOCAL_MULTIPLIER,
  DEFAULT_SURFACE_SCALE,
  DEFAULT_TERRITORY_FACTORS,
  type ExtraPricingMode,
  getCalculatorConfigSizeInfo,
  type QualityTier,
  type ReformKind,
  type TerritoryConfidence,
} from '../../utils/calculatorConfig';

const RATE_ROWS: { key: ReformKind; label: string; short: string }[] = [
  { key: 'integral', label: 'Reforma integral', short: 'Integral' },
  { key: 'cocina', label: 'Cocina', short: 'Cocina' },
  { key: 'bano', label: 'Baño', short: 'Baño' },
  { key: 'local', label: 'Local / oficina', short: 'Local' },
];

const TIER_COLS: { key: QualityTier; label: string }[] = [
  { key: 'funcional', label: 'Funcional' },
  { key: 'media', label: 'Gama media' },
  { key: 'alta', label: 'Gama alta' },
];

interface CalculatorPricingEditorProps {
  rates: CalculatorRatesMap;
  advanced: CalculatorAdvancedConfig;
  onChangeRates: (next: CalculatorRatesMap) => void;
  onChangeAdvanced: (next: CalculatorAdvancedConfig) => void;
  inputClass: string;
  sectionClass: string;
}

export function CalculatorPricingEditor({
  rates,
  advanced,
  onChangeRates,
  onChangeAdvanced,
  inputClass,
  sectionClass,
}: CalculatorPricingEditorProps) {
  const [openPanel, setOpenPanel] = useState<'none' | 'quality' | 'scale' | 'territories' | 'extras'>('none');
  const sizeInfo = useMemo(() => getCalculatorConfigSizeInfo(advanced), [advanced]);
  const hasInvalidRates = useMemo(
    () =>
      RATE_ROWS.some((row) => {
        const v = rates[row.key];
        return v.maxM2 < v.minM2 || v.baseMax < v.baseMin;
      }),
    [rates],
  );
  const hasInvalidExtras = useMemo(
    () => advanced.extras.some((e) => e.max < e.min),
    [advanced.extras],
  );

  const togglePanel = (panel: 'quality' | 'scale' | 'territories' | 'extras') => {
    setOpenPanel((prev) => (prev === panel ? 'none' : panel));
  };

  const updateRate = (
    category: ReformKind,
    field: 'minM2' | 'maxM2' | 'baseMin' | 'baseMax',
    raw: string,
  ) => {
    const num = Math.max(0, Math.round(Number(raw) || 0));
    onChangeRates({
      ...rates,
      [category]: { ...rates[category], [field]: num },
    });
  };

  const updateMultiplier = (kind: ReformKind, tier: QualityTier, raw: string) => {
    const parsed = Number(raw);
    const val = Number.isFinite(parsed) ? Math.min(5, Math.max(0.2, Math.round(parsed * 100) / 100)) : 1;
    onChangeAdvanced({
      ...advanced,
      qualityMultipliers: {
        ...advanced.qualityMultipliers,
        [kind]: { ...advanced.qualityMultipliers[kind], [tier]: val },
      },
    });
  };

  const updateScaleBand = (
    id: string,
    patch: Partial<{ minM2: number; maxM2: number | null; factor: number }>,
  ) => {
    onChangeAdvanced({
      ...advanced,
      surfaceScale: advanced.surfaceScale.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    });
  };

  const addScaleBand = () => {
    const last = advanced.surfaceScale[advanced.surfaceScale.length - 1];
    const nextMin = last && last.maxM2 !== null ? last.maxM2 + 1 : 151;
    onChangeAdvanced({
      ...advanced,
      surfaceScale: [
        ...advanced.surfaceScale,
        { id: createCalculatorItemId('sc'), minM2: nextMin, maxM2: null, factor: 1.0 },
      ],
    });
  };

  const removeScaleBand = (id: string) => {
    if (advanced.surfaceScale.length <= 1) return;
    onChangeAdvanced({
      ...advanced,
      surfaceScale: advanced.surfaceScale.filter((b) => b.id !== id),
    });
  };

  const updateTerritory = (
    id: string,
    patch: Partial<{ name: string; factor: number; priority: 1 | 2; confidence: TerritoryConfidence }>,
  ) => {
    onChangeAdvanced({
      ...advanced,
      territories: advanced.territories.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  };

  const addTerritory = () => {
    onChangeAdvanced({
      ...advanced,
      territories: [
        ...advanced.territories,
        {
          id: createCalculatorItemId('z'),
          name: 'Nueva ciudad',
          factor: 1.0,
          priority: 2,
          confidence: 'estimada',
        },
      ],
    });
  };

  const removeTerritory = (id: string) => {
    if (advanced.territories.length <= 1) return;
    onChangeAdvanced({
      ...advanced,
      territories: advanced.territories.filter((t) => t.id !== id),
    });
  };

  const updateExtra = (id: string, patch: Partial<CalculatorExtraConfig>) => {
    onChangeAdvanced({
      ...advanced,
      extras: advanced.extras.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  };

  const toggleExtraKind = (id: string, kind: ReformKind) => {
    const target = advanced.extras.find((e) => e.id === id);
    if (!target) return;
    const exists = target.appliesTo.includes(kind);
    const nextApplies = exists
      ? target.appliesTo.filter((k) => k !== kind)
      : [...target.appliesTo, kind];
    if (nextApplies.length === 0) return;
    updateExtra(id, { appliesTo: nextApplies });
  };

  const addExtra = () => {
    onChangeAdvanced({
      ...advanced,
      extras: [
        ...advanced.extras,
        {
          id: createCalculatorItemId('ex'),
          label: 'Nuevo extra',
          note: 'Descripción orientativa',
          appliesTo: ['integral'],
          mode: 'flat',
          min: 1000,
          max: 2500,
          applyTerritory: true,
        },
      ],
    });
  };

  const removeExtra = (id: string) => {
    onChangeAdvanced({
      ...advanced,
      extras: advanced.extras.filter((e) => e.id !== id),
    });
  };

  const handleRestoreAllStudy = () => {
    onChangeRates({
      integral: { ...DEFAULT_CALCULATOR_RATES.integral },
      cocina: { ...DEFAULT_CALCULATOR_RATES.cocina },
      bano: { ...DEFAULT_CALCULATOR_RATES.bano },
      local: { ...DEFAULT_CALCULATOR_RATES.local },
    });
    onChangeAdvanced(cloneDefaultCalculatorConfig());
  };

  const accordionBtnClass =
    'flex w-full cursor-pointer items-center justify-between border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-left text-xs font-semibold text-[#14263D] transition-colors hover:bg-[#eef0f3]';

  return (
    <section className={sectionClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            7. Tarifas y parámetros de la calculadora (editables)
          </h3>
          <p className="mt-0.5 text-[11px] text-[#5a6470]">
            Base nacional en <strong>gama media sin IVA</strong> (multiplicador 1,00). Todos los
            parámetros de abajo se guardan en la web y puedes modificarlos cuando quieras.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRestoreAllStudy}
          className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
          title="Restaurar tarifas, multiplicadores, escala, zonas y extras del estudio de diciembre de 2026"
        >
          <RotateCcw className="h-3 w-3" />
          Restaurar estudio dic. 2026
        </button>
      </div>

      {/* Base rates table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#14263D]/12 text-[10px] font-semibold uppercase text-[#5a6470]">
            <tr>
              <th className="py-2 pr-2">Tipo</th>
              <th className="px-1 py-2">Mín €/m²</th>
              <th className="px-1 py-2">Máx €/m²</th>
              <th className="px-1 py-2">Base mín €</th>
              <th className="pl-1 py-2">Base máx €</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14263D]/10">
            {RATE_ROWS.map((row) => {
              const vals = rates[row.key];
              const m2Bad = vals.maxM2 < vals.minM2;
              const baseBad = vals.baseMax < vals.baseMin;
              return (
                <tr key={row.key}>
                  <td className="py-2 pr-2 font-semibold text-[#14263D]">{row.label}</td>
                  {(['minM2', 'maxM2', 'baseMin', 'baseMax'] as const).map((field) => {
                    const invalid =
                      (field === 'minM2' || field === 'maxM2') ? m2Bad : baseBad;
                    return (
                      <td key={field} className="px-1 py-2">
                        <input
                          type="number"
                          min={0}
                          step={field.startsWith('base') ? 100 : 10}
                          value={vals[field]}
                          onChange={(e) => updateRate(row.key, field, e.target.value)}
                          className={`w-20 border bg-white px-2 py-1 text-xs tabular-nums focus:outline-none ${
                            invalid
                              ? 'border-[#b42318] bg-[#fef2f2] focus:border-[#b42318]'
                              : 'border-[#14263D]/20 focus:border-[#005AA7]'
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasInvalidRates && (
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#b42318]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Revisa los campos en rojo: el valor máximo no puede ser menor que el mínimo.
        </p>
      )}

      {/* Raw local multiplier */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-xs">
        <span className="font-semibold text-[#14263D]">
          Factor «Local en bruto» (respecto a oficina/local renovado)
        </span>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={2.5}
            step={0.05}
            value={advanced.rawLocalMultiplier ?? DEFAULT_RAW_LOCAL_MULTIPLIER}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              const val = Number.isFinite(parsed)
                ? Math.min(2.5, Math.max(1.0, Math.round(parsed * 100) / 100))
                : DEFAULT_RAW_LOCAL_MULTIPLIER;
              onChangeAdvanced({ ...advanced, rawLocalMultiplier: val });
            }}
            className="w-20 border border-[#14263D]/20 bg-white px-2 py-1 text-xs tabular-nums focus:border-[#005AA7] focus:outline-none"
          />
          <span className="text-[11px] text-[#5a6470] tabular-nums">
            (+{Math.round(((advanced.rawLocalMultiplier ?? DEFAULT_RAW_LOCAL_MULTIPLIER) - 1) * 100)} %)
          </span>
        </div>
      </div>

      {/* Collapsible sub-editors */}
      <div className="space-y-2 pt-1">
        {/* 7A: Quality multipliers */}
        <div>
          <button type="button" onClick={() => togglePanel('quality')} className={accordionBtnClass}>
            <span>Multiplicadores por nivel de acabado (media = 1,00)</span>
            <ChevronDown
              className={`h-4 w-4 text-[#5a6470] transition-transform ${openPanel === 'quality' ? 'rotate-180' : ''}`}
            />
          </button>
          {openPanel === 'quality' && (
            <div className="border border-t-0 border-[#14263D]/12 bg-white p-3">
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChangeAdvanced({
                      ...advanced,
                      qualityMultipliers: {
                        integral: { ...DEFAULT_QUALITY_MULTIPLIERS.integral },
                        cocina: { ...DEFAULT_QUALITY_MULTIPLIERS.cocina },
                        bano: { ...DEFAULT_QUALITY_MULTIPLIERS.bano },
                        local: { ...DEFAULT_QUALITY_MULTIPLIERS.local },
                      },
                    })
                  }
                  className="cursor-pointer text-[11px] font-semibold text-[#005AA7] hover:underline"
                >
                  Restaurar multiplicadores
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#14263D]/10 text-[10px] font-semibold uppercase text-[#5a6470]">
                    <tr>
                      <th className="py-1.5 pr-2">Tipo</th>
                      {TIER_COLS.map((c) => (
                        <th key={c.key} className="px-1 py-1.5">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14263D]/10">
                    {RATE_ROWS.map((row) => (
                      <tr key={row.key}>
                        <td className="py-1.5 pr-2 font-semibold text-[#14263D]">{row.short}</td>
                        {TIER_COLS.map((col) => (
                          <td key={col.key} className="px-1 py-1.5">
                            <input
                              type="number"
                              min={0.2}
                              max={5}
                              step={0.01}
                              value={advanced.qualityMultipliers[row.key][col.key]}
                              onChange={(e) => updateMultiplier(row.key, col.key, e.target.value)}
                              className="w-20 border border-[#14263D]/20 bg-white px-2 py-1 text-xs tabular-nums focus:border-[#005AA7] focus:outline-none"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 7B: Surface scale curve */}
        <div>
          <button type="button" onClick={() => togglePanel('scale')} className={accordionBtnClass}>
            <span>
              Curva de escala por superficie · Integral ({advanced.surfaceScale.length} tramos)
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#5a6470] transition-transform ${openPanel === 'scale' ? 'rotate-180' : ''}`}
            />
          </button>
          {openPanel === 'scale' && (
            <div className="space-y-2 border border-t-0 border-[#14263D]/12 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#5a6470]">
                  Ajusta el €/m² en viviendas integrales pequeñas o grandes (ref. 80 m² = 1,00).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAdvanced({
                        ...advanced,
                        surfaceScale: DEFAULT_SURFACE_SCALE.map((b) => ({ ...b })),
                      })
                    }
                    className="cursor-pointer text-[11px] font-semibold text-[#005AA7] hover:underline"
                  >
                    Restaurar
                  </button>
                  <button
                    type="button"
                    onClick={addScaleBand}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                  >
                    <Plus className="h-3 w-3" />
                    Añadir
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#14263D]/10 text-[10px] font-semibold uppercase text-[#5a6470]">
                    <tr>
                      <th className="py-1.5 pr-2">Desde m²</th>
                      <th className="px-1 py-1.5">Hasta m² (vacío = sin límite)</th>
                      <th className="px-1 py-1.5">Factor</th>
                      <th className="py-1.5 text-right">Quitar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14263D]/10">
                    {advanced.surfaceScale.map((band) => (
                      <tr key={band.id}>
                        <td className="py-1.5 pr-2">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={band.minM2}
                            onChange={(e) =>
                              updateScaleBand(band.id, {
                                minM2: Math.max(0, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            className="w-20 border border-[#14263D]/20 px-2 py-1 text-xs tabular-nums"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            value={band.maxM2 === null ? '' : band.maxM2}
                            placeholder="Sin límite"
                            onChange={(e) =>
                              updateScaleBand(band.id, {
                                maxM2:
                                  e.target.value.trim() === ''
                                    ? null
                                    : Math.max(0, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            className="w-24 border border-[#14263D]/20 px-2 py-1 text-xs tabular-nums"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            type="number"
                            min={0.3}
                            max={3}
                            step={0.01}
                            value={band.factor}
                            onChange={(e) =>
                              updateScaleBand(band.id, {
                                factor: Math.min(3, Math.max(0.3, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-20 border border-[#14263D]/20 px-2 py-1 text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeScaleBand(band.id)}
                            disabled={advanced.surfaceScale.length <= 1}
                            className="cursor-pointer p-1 text-[#b42318] disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label="Eliminar tramo de superficie"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 7C: Territory factors */}
        <div>
          <button
            type="button"
            onClick={() => togglePanel('territories')}
            className={accordionBtnClass}
          >
            <span>
              Factores territoriales por ciudad / zona ({advanced.territories.length})
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[#5a6470] transition-transform ${openPanel === 'territories' ? 'rotate-180' : ''}`}
            />
          </button>
          {openPanel === 'territories' && (
            <div className="space-y-2 border border-t-0 border-[#14263D]/12 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#5a6470]">
                  Índice frente a la media nacional (1,00). Ej. Madrid 1,09 (+9 %), Valencia 0,95
                  (-5 %).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAdvanced({
                        ...advanced,
                        territories: DEFAULT_TERRITORY_FACTORS.map((t) => ({ ...t })),
                      })
                    }
                    className="cursor-pointer text-[11px] font-semibold text-[#005AA7] hover:underline"
                  >
                    Restaurar
                  </button>
                  <button
                    type="button"
                    onClick={addTerritory}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                  >
                    <Plus className="h-3 w-3" />
                    Añadir ciudad
                  </button>
                </div>
              </div>
              <div className="max-h-72 overflow-auto border border-[#14263D]/10">
                <table className="w-full min-w-[460px] text-left text-xs">
                  <thead className="sticky top-0 bg-[#F5F6F7] text-[10px] font-semibold uppercase text-[#5a6470]">
                    <tr>
                      <th className="px-2 py-1.5">Ciudad / zona</th>
                      <th className="px-1 py-1.5">Factor</th>
                      <th className="px-1 py-1.5">Grupo</th>
                      <th className="px-1 py-1.5">Fiabilidad</th>
                      <th className="px-2 py-1.5 text-right">Quitar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14263D]/10">
                    {advanced.territories.map((t) => (
                      <tr key={t.id}>
                        <td className="px-2 py-1">
                          <input
                            type="text"
                            maxLength={60}
                            value={t.name}
                            onChange={(e) => updateTerritory(t.id, { name: e.target.value })}
                            className="w-full min-w-[140px] border border-[#14263D]/20 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min={0.5}
                            max={2.5}
                            step={0.01}
                            value={t.factor}
                            onChange={(e) =>
                              updateTerritory(t.id, {
                                factor: Math.min(2.5, Math.max(0.5, Number(e.target.value) || 1)),
                              })
                            }
                            className="w-16 border border-[#14263D]/20 px-1.5 py-1 text-xs tabular-nums"
                          />
                        </td>
                        <td className="px-1 py-1">
                          <select
                            value={t.priority}
                            onChange={(e) =>
                              updateTerritory(t.id, {
                                priority: Number(e.target.value) === 2 ? 2 : 1,
                              })
                            }
                            className="border border-[#14263D]/20 bg-white px-1.5 py-1 text-xs"
                          >
                            <option value={1}>P1</option>
                            <option value={2}>P2</option>
                          </select>
                        </td>
                        <td className="px-1 py-1">
                          <select
                            value={t.confidence}
                            onChange={(e) =>
                              updateTerritory(t.id, {
                                confidence: e.target.value as TerritoryConfidence,
                              })
                            }
                            className="border border-[#14263D]/20 bg-white px-1.5 py-1 text-xs"
                          >
                            <option value="alta">Alta</option>
                            <option value="media">Media</option>
                            <option value="estimada">Estimada</option>
                          </select>
                        </td>
                        <td className="px-2 py-1 text-right">
                          <button
                            type="button"
                            onClick={() => removeTerritory(t.id)}
                            disabled={advanced.territories.length <= 1}
                            className="cursor-pointer p-1 text-[#b42318] disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label={`Eliminar ${t.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* 7D: Optional extras */}
        <div>
          <button type="button" onClick={() => togglePanel('extras')} className={accordionBtnClass}>
            <span>Extras opcionales de la calculadora ({advanced.extras.length})</span>
            <ChevronDown
              className={`h-4 w-4 text-[#5a6470] transition-transform ${openPanel === 'extras' ? 'rotate-180' : ''}`}
            />
          </button>
          {openPanel === 'extras' && (
            <div className="space-y-3 border border-t-0 border-[#14263D]/12 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#5a6470]">
                  Cada extra puede ser un importe <strong>fijo</strong> o en <strong>€/m²</strong>{' '}
                  (multiplicado por la superficie elegida).
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAdvanced({
                        ...advanced,
                        extras: DEFAULT_CALCULATOR_EXTRAS.map((e) => ({
                          ...e,
                          appliesTo: [...e.appliesTo],
                        })),
                      })
                    }
                    className="cursor-pointer text-[11px] font-semibold text-[#005AA7] hover:underline"
                  >
                    Restaurar
                  </button>
                  <button
                    type="button"
                    onClick={addExtra}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                  >
                    <Plus className="h-3 w-3" />
                    Añadir extra
                  </button>
                </div>
              </div>
              <div className="space-y-2.5">
                {advanced.extras.map((extra) => (
                  <div
                    key={extra.id}
                    className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-2.5 text-xs"
                  >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                      <input
                        type="text"
                        maxLength={80}
                        value={extra.label}
                        onChange={(e) => updateExtra(extra.id, { label: e.target.value })}
                        placeholder="Nombre del extra"
                        className={`${inputClass} sm:col-span-5`}
                      />
                      <select
                        value={extra.mode}
                        onChange={(e) => {
                          const nextMode = e.target.value as ExtraPricingMode;
                          updateExtra(extra.id, {
                            mode: nextMode,
                            ...(nextMode === 'per_unit'
                              ? {
                                  unitLabel: extra.unitLabel || 'ud',
                                  defaultUnits: extra.defaultUnits ?? 1,
                                  maxUnits: extra.maxUnits ?? 20,
                                }
                              : {}),
                          });
                        }}
                        className={`${inputClass} sm:col-span-2`}
                      >
                        <option value="flat">Fijo (€)</option>
                        <option value="per_m2">Por m² (€/m²)</option>
                        <option value="per_unit">Por unidad (€/ud)</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={extra.min}
                        onChange={(e) =>
                          updateExtra(extra.id, {
                            min: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        placeholder="Mín"
                        aria-label="Importe mínimo"
                        className={`${inputClass} tabular-nums sm:col-span-2 ${
                          extra.max < extra.min ? 'border-[#b42318] bg-[#fef2f2]' : ''
                        }`}
                      />
                      <input
                        type="number"
                        min={0}
                        value={extra.max}
                        onChange={(e) =>
                          updateExtra(extra.id, {
                            max: Math.max(0, Math.round(Number(e.target.value) || 0)),
                          })
                        }
                        placeholder="Máx"
                        aria-label="Importe máximo"
                        className={`${inputClass} tabular-nums sm:col-span-2 ${
                          extra.max < extra.min ? 'border-[#b42318] bg-[#fef2f2]' : ''
                        }`}
                      />
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => removeExtra(extra.id)}
                          className="cursor-pointer p-1 text-[#b42318]"
                          aria-label={`Eliminar ${extra.label}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {extra.mode === 'per_unit' && (
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <input
                          type="text"
                          maxLength={24}
                          value={extra.unitLabel || ''}
                          onChange={(e) => updateExtra(extra.id, { unitLabel: e.target.value })}
                          placeholder="Unidad (ej. ventanas)"
                          className={inputClass}
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={extra.defaultUnits ?? 1}
                          onChange={(e) =>
                            updateExtra(extra.id, {
                              defaultUnits: Math.max(1, Math.round(Number(e.target.value) || 1)),
                            })
                          }
                          placeholder="Defecto"
                          aria-label="Unidades por defecto"
                          className={`${inputClass} tabular-nums`}
                        />
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={extra.maxUnits ?? 20}
                          onChange={(e) =>
                            updateExtra(extra.id, {
                              maxUnits: Math.max(1, Math.round(Number(e.target.value) || 20)),
                            })
                          }
                          placeholder="Máx ud"
                          aria-label="Unidades máximas"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    )}
                    {extra.max < extra.min && (
                      <p className="text-[11px] font-semibold text-[#b42318]">
                        El máximo es inferior al mínimo en este extra.
                      </p>
                    )}
                    <input
                      type="text"
                      maxLength={140}
                      value={extra.note}
                      onChange={(e) => updateExtra(extra.id, { note: e.target.value })}
                      placeholder="Nota breve para el cliente"
                      className={inputClass}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#5a6470]">Aplica en:</span>
                        {ALL_REFORM_KINDS.map((k) => {
                          const label = RATE_ROWS.find((r) => r.key === k)?.short ?? k;
                          return (
                            <label key={k} className="inline-flex cursor-pointer items-center gap-1">
                              <input
                                type="checkbox"
                                checked={extra.appliesTo.includes(k)}
                                onChange={() => toggleExtraKind(extra.id, k)}
                                className="h-3.5 w-3.5 accent-[#14263D]"
                              />
                              <span>{label}</span>
                            </label>
                          );
                        })}
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[#14263D]">
                        <input
                          type="checkbox"
                          checked={extra.applyTerritory}
                          onChange={(e) =>
                            updateExtra(extra.id, { applyTerritory: e.target.checked })
                          }
                          className="h-3.5 w-3.5 accent-[#14263D]"
                        />
                        <span>Ajustar por zona</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              {hasInvalidExtras && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#b42318]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Corrige los extras marcados en rojo antes de guardar.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Firestore capacity guard indicator */}
      <div className="space-y-1 pt-1">
        <div className="flex items-center justify-between text-[10px] text-[#5a6470]">
          <span>Capacidad usada de la configuración de calculadora</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              sizeInfo.isOverLimit
                ? 'text-[#b42318]'
                : sizeInfo.ratio > 0.85
                  ? 'text-[#8a6328]'
                  : 'text-[#14263D]'
            }`}
          >
            {sizeInfo.length} / {sizeInfo.max} car.
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden bg-[#14263D]/10">
          <div
            className={`h-full transition-all ${
              sizeInfo.isOverLimit
                ? 'bg-[#b42318]'
                : sizeInfo.ratio > 0.85
                  ? 'bg-[#C69A57]'
                  : 'bg-[#005AA7]'
            }`}
            style={{ width: `${Math.round(sizeInfo.ratio * 100)}%` }}
          />
        </div>
        {sizeInfo.isOverLimit && (
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#b42318]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Límite superado: reduce ciudades, extras o descripciones para evitar perder cambios al
            guardar.
          </p>
        )}
      </div>
    </section>
  );
}
