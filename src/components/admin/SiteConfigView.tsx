import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Palette,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import {
  type BusinessMode,
  type CalculatorRatesMap,
  DEFAULT_EDITABLE_SITE_CONFIG,
  type EditableSiteConfig,
  mergeSiteConfig,
  resetAdminSiteConfig,
  saveAdminSiteConfig,
} from '../../services/siteConfigStore';
import { useSiteConfig } from '../SiteConfigProvider';
import { AdminDataTools } from './AdminDataTools';

const RATE_ROWS: { key: keyof CalculatorRatesMap; label: string }[] = [
  { key: 'integral', label: 'Reforma integral' },
  { key: 'cocina', label: 'Cocina' },
  { key: 'bano', label: 'Baño' },
  { key: 'local', label: 'Local / oficina' },
];

export function SiteConfigView({
  onNotify,
  onDataPurged,
}: {
  onNotify?: (msg: string) => void;
  onDataPurged?: () => void;
}) {
  const { config, setConfigLocal, refreshConfig } = useSiteConfig();
  const [draft, setDraft] = useState<EditableSiteConfig>(config);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const updateField = <K extends keyof EditableSiteConfig>(
    key: K,
    value: EditableSiteConfig[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setFeedback(null);
  };

  const updateRate = (
    category: keyof CalculatorRatesMap,
    field: 'minM2' | 'maxM2' | 'baseMin' | 'baseMax',
    raw: string,
  ) => {
    const num = Math.max(0, Math.round(Number(raw) || 0));
    setDraft((prev) => ({
      ...prev,
      calculatorRates: {
        ...prev.calculatorRates,
        [category]: {
          ...prev.calculatorRates[category],
          [field]: num,
        },
      },
    }));
    setFeedback(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await saveAdminSiteConfig(draft);
      setConfigLocal(draft);
      await refreshConfig();
      const msg = 'Configuración de la web guardada y publicada.';
      setFeedback({ type: 'ok', text: msg });
      onNotify?.(msg);
    } catch {
      setFeedback({
        type: 'err',
        text: 'No se pudo guardar la configuración. Revisa colores hex (#RRGGBB) y URLs (https:// o /ruta).',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (draft.brandName || 'web').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `config-web-${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: 'ok', text: 'Archivo JSON exportado para clonar en otra empresa.' });
  };

  const handleImportJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const normalized: Record<string, unknown> = {
        ...parsed,
        calculatorRatesJson:
          typeof parsed.calculatorRatesJson === 'string'
            ? parsed.calculatorRatesJson
            : parsed.calculatorRates
              ? JSON.stringify(parsed.calculatorRates)
              : undefined,
      };
      const merged = mergeSiteConfig(normalized);
      setDraft(merged);
      setFeedback({
        type: 'ok',
        text: 'JSON importado en el editor. Revisa los datos y pulsa "Guardar y publicar".',
      });
    } catch {
      setFeedback({ type: 'err', text: 'El archivo JSON no es válido.' });
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setFeedback(null);
    try {
      await resetAdminSiteConfig();
      setDraft(DEFAULT_EDITABLE_SITE_CONFIG);
      setConfigLocal(DEFAULT_EDITABLE_SITE_CONFIG);
      setConfirmReset(false);
      const msg = 'Configuración restablecida a los valores originales.';
      setFeedback({ type: 'ok', text: msg });
      onNotify?.(msg);
    } catch {
      setFeedback({ type: 'err', text: 'No se pudo restablecer la configuración.' });
    } finally {
      setResetting(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';
  const sectionClass = 'space-y-4 border border-[#14263D]/12 bg-white p-5';

  return (
    <>
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#14263D]/12 bg-white p-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#14263D]">
            <Palette className="h-4 w-4 text-[#C69A57]" />
            Editor de web y marca (marca blanca)
          </h2>
          <p className="mt-0.5 text-xs text-[#5a6470]">
            Personaliza marca, colores, textos, tarifas, datos legales y módulos visibles sin tocar
            código. Exporta e importa JSON para vender o clonar la web a otras empresas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar JSON
          </button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]">
            <Upload className="h-3.5 w-3.5" />
            Importar JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleImportJson(e)}
              className="hidden"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Guardar y publicar
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
              : 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Identity & business mode */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            1. Identidad y modelo de negocio
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Nombre de marca</label>
              <input
                type="text"
                required
                value={draft.brandName}
                onChange={(e) => updateField('brandName', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Modelo legal</label>
              <select
                value={draft.businessMode}
                onChange={(e) => updateField('businessMode', e.target.value as BusinessMode)}
                className={inputClass}
              >
                <option value="intermediacion">Intermediación comercial</option>
                <option value="ejecucion_directa">Empresa de reformas directa</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Eslogan corto</label>
              <input
                type="text"
                value={draft.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                URL del logotipo (https:// o /ruta)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={draft.logoUrl}
                  onChange={(e) => updateField('logoUrl', e.target.value)}
                  className={inputClass}
                  placeholder="/assets/logo.png o https://..."
                />
                {draft.logoUrl && (
                  <img
                    src={draft.logoUrl}
                    alt="Vista previa logo"
                    className="h-9 w-auto shrink-0 border border-[#14263D]/15 bg-[#F5F6F7] p-1"
                  />
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Descripción en pie de página
              </label>
              <textarea
                rows={2}
                value={draft.footerDescription}
                onChange={(e) => updateField('footerDescription', e.target.value)}
                className={`${inputClass} resize-y`}
              />
            </div>
          </div>
        </section>

        {/* Contact & Zones */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            2. Contacto y zonas de servicio
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                WhatsApp (solo dígitos con prefijo)
              </label>
              <input
                type="text"
                value={draft.whatsappNumber}
                onChange={(e) => updateField('whatsappNumber', e.target.value.replace(/\D/g, ''))}
                placeholder="34600000000"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Teléfono visible
              </label>
              <input
                type="text"
                value={draft.whatsappDisplay}
                onChange={(e) => updateField('whatsappDisplay', e.target.value)}
                placeholder="+34 600 000 000"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Email de contacto
              </label>
              <input
                type="email"
                value={draft.contactEmail}
                onChange={(e) => updateField('contactEmail', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Usuario Instagram (sin @)
              </label>
              <input
                type="text"
                value={draft.instagramHandle}
                onChange={(e) => updateField('instagramHandle', e.target.value.replace(/^@/, ''))}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Zonas / ámbito de servicio
              </label>
              <input
                type="text"
                value={draft.serviceArea}
                onChange={(e) => updateField('serviceArea', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Horario / promesa de respuesta
              </label>
              <input
                type="text"
                value={draft.schedule}
                onChange={(e) => updateField('schedule', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Brand colors */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            3. Colores de marca (aplicación en vivo)
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(
              [
                { key: 'primaryColor', label: 'Color principal' },
                { key: 'accentColor', label: 'Color acento' },
                { key: 'goldColor', label: 'Color destacado' },
              ] as const
            ).map((item) => (
              <div key={item.key}>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  {item.label}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(draft[item.key]) ? draft[item.key] : '#14263D'}
                    onChange={(e) => updateField(item.key, e.target.value)}
                    className="h-9 w-10 shrink-0 cursor-pointer border border-[#14263D]/20 bg-white p-0.5"
                  />
                  <input
                    type="text"
                    value={draft[item.key]}
                    onChange={(e) => updateField(item.key, e.target.value)}
                    className={`${inputClass} font-mono`}
                    maxLength={7}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex overflow-hidden border border-[#14263D]/15 text-[11px] font-bold">
            <div
              className="flex-1 px-3 py-2 text-center text-white"
              style={{ backgroundColor: draft.primaryColor }}
            >
              Principal
            </div>
            <div
              className="flex-1 px-3 py-2 text-center text-white"
              style={{ backgroundColor: draft.accentColor }}
            >
              Acento
            </div>
            <div
              className="flex-1 px-3 py-2 text-center text-[#14263D]"
              style={{ backgroundColor: draft.goldColor }}
            >
              Destacado
            </div>
          </div>
        </section>

        {/* Visible modules */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            4. Módulos visibles en la web pública
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {(
              [
                { key: 'showCalculator', label: 'Calculadora de presupuesto' },
                { key: 'showCollaborators', label: 'Sección / alta de colaboradores' },
                { key: 'showStatusLookup', label: 'Consulta de estado por código' },
                { key: 'showWhatsApp', label: 'Botón flotante de WhatsApp' },
              ] as const
            ).map((mod) => (
              <label
                key={mod.key}
                className="flex cursor-pointer items-center gap-2.5 border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2.5 text-xs font-semibold text-[#14263D]"
              >
                <input
                  type="checkbox"
                  checked={draft[mod.key]}
                  onChange={(e) => updateField(mod.key, e.target.checked)}
                  className="h-4 w-4 accent-[#14263D]"
                />
                {mod.label}
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[#5a6470]">
            Ideal para empresas de reformas propias: desactiva &quot;Colaboradores&quot; y selecciona
            &quot;Empresa de reformas directa&quot; en el modelo legal.
          </p>
        </section>

        {/* Home & CTA texts */}
        <section className={`${sectionClass} lg:col-span-2`}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            5. Textos de portada (Home) y llamada a la acción
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Titular principal (Hero H1)
              </label>
              <input
                type="text"
                value={draft.heroTitle}
                onChange={(e) => updateField('heroTitle', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Subtítulo de portada
              </label>
              <textarea
                rows={2}
                value={draft.heroSubtitle}
                onChange={(e) => updateField('heroSubtitle', e.target.value)}
                className={`${inputClass} resize-y`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Botón principal (Hero)
              </label>
              <input
                type="text"
                value={draft.heroPrimaryCta}
                onChange={(e) => updateField('heroPrimaryCta', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Botón secundario (Hero)
              </label>
              <input
                type="text"
                value={draft.heroSecondaryCta}
                onChange={(e) => updateField('heroSecondaryCta', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Ventajas rápidas (una por línea)
              </label>
              <textarea
                rows={3}
                value={draft.heroBullets}
                onChange={(e) => updateField('heroBullets', e.target.value)}
                className={`${inputClass} resize-y`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Etiqueta bloque intro
              </label>
              <input
                type="text"
                value={draft.homeIntroEyebrow}
                onChange={(e) => updateField('homeIntroEyebrow', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Título bloque intro
              </label>
              <input
                type="text"
                value={draft.homeIntroTitle}
                onChange={(e) => updateField('homeIntroTitle', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Texto bloque intro
              </label>
              <textarea
                rows={2}
                value={draft.homeIntroBody}
                onChange={(e) => updateField('homeIntroBody', e.target.value)}
                className={`${inputClass} resize-y`}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Nota aclaratoria bajo el texto intro
              </label>
              <input
                type="text"
                value={draft.homeIntroNote}
                onChange={(e) => updateField('homeIntroNote', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Título banner final (CTA)
              </label>
              <input
                type="text"
                value={draft.ctaTitle}
                onChange={(e) => updateField('ctaTitle', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Subtítulo banner final (CTA)
              </label>
              <input
                type="text"
                value={draft.ctaSubtitle}
                onChange={(e) => updateField('ctaSubtitle', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Legal owner info */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            6. Datos legales del titular
          </h3>
          <p className="text-[11px] text-[#5a6470]">
            Estos datos se muestran automáticamente en el Aviso legal, Política de privacidad y en
            la <em>Información básica sobre protección de datos</em> de los formularios de clientes y
            colaboradores.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Nombre o razón social
              </label>
              <input
                type="text"
                value={draft.legalOwnerName}
                onChange={(e) => updateField('legalOwnerName', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">NIF / NIE / CIF</label>
              <input
                type="text"
                value={draft.legalOwnerId}
                onChange={(e) => updateField('legalOwnerId', e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Ciudad / país</label>
              <input
                type="text"
                value={draft.legalOwnerCity}
                onChange={(e) => updateField('legalOwnerCity', e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Domicilio fiscal (opcional hasta alta)
              </label>
              <input
                type="text"
                value={draft.legalOwnerAddress}
                onChange={(e) => updateField('legalOwnerAddress', e.target.value)}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        {/* Calculator rates */}
        <section className={sectionClass}>
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
            7. Tarifas de la calculadora (€/m² y mínimos)
          </h3>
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
                  const vals = draft.calculatorRates[row.key];
                  return (
                    <tr key={row.key}>
                      <td className="py-2 pr-2 font-semibold text-[#14263D]">{row.label}</td>
                      {(['minM2', 'maxM2', 'baseMin', 'baseMax'] as const).map((field) => (
                        <td key={field} className="px-1 py-2">
                          <input
                            type="number"
                            min={0}
                            step={field.startsWith('base') ? 100 : 10}
                            value={vals[field]}
                            onChange={(e) => updateRate(row.key, field, e.target.value)}
                            className="w-20 border border-[#14263D]/20 bg-white px-2 py-1 text-xs tabular-nums focus:border-[#005AA7] focus:outline-none"
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Footer reset & save */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#14263D]/12 bg-white px-5 py-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#9b1c1c] hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer valores por defecto
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[#9b1c1c]">
              ¿Seguro? Se borrará la personalización publicada.
            </span>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1 font-semibold text-[#14263D]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleReset()}
              className="inline-flex cursor-pointer items-center gap-1 bg-[#9b1c1c] px-2.5 py-1 font-semibold text-white disabled:opacity-60"
            >
              {resetting && <Loader2 className="h-3 w-3 animate-spin" />}
              Confirmar
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Guardar y publicar cambios
        </button>
      </div>
    </form>

    <AdminDataTools onNotify={onNotify} onDataPurged={onDataPurged} />
    </>
  );
}
