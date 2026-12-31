import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  Palette,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { type ServiceZoneItem } from '../../config/site';
import {
  type CommissionConfig,
  COMMISSION_PAYMENT_METHOD_OPTIONS,
  type CommissionPaymentMethod,
  type CommissionTierRule,
  createTierId,
  DEFAULT_COMMISSION_CONFIG,
  DEFAULT_COMMISSION_TIERS,
} from '../../utils/commissions';
import {
  type BusinessMode,
  buildZoneSlug,
  createServiceZoneId,
  DEFAULT_EDITABLE_SITE_CONFIG,
  type EditableSiteConfig,
  isCatchAllZone,
  mergeSiteConfig,
  resetAdminSiteConfig,
  resolveZonePageSlug,
  sanitizeServiceZoneSlug,
  saveAdminSiteConfig,
} from '../../services/siteConfigStore';
import {
  fetchPrivateCommissionConfig,
  savePrivateCommissionConfig,
} from '../../services/adminSettingsStore';
import { useSiteConfig } from '../SiteConfigProvider';
import { AdminDataTools } from './AdminDataTools';
import { CalculatorPricingEditor } from './CalculatorPricingEditor';
import { getCalculatorConfigSizeInfo } from '../../utils/calculatorConfig';

export function SiteConfigView({
  actorEmail,
  actorRole,
  onNotify,
  onDataPurged,
  onOpenWhiteLabelWizard,
  onCommissionConfigSaved,
}: {
  actorEmail?: string;
  actorRole?: string;
  onNotify?: (msg: string) => void;
  onDataPurged?: () => void;
  onOpenWhiteLabelWizard?: () => void;
  onCommissionConfigSaved?: (cfg: CommissionConfig) => void;
}) {
  const { config, setConfigLocal, refreshConfig } = useSiteConfig();
  const [draft, setDraft] = useState<EditableSiteConfig>(config);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneNote, setNewZoneNote] = useState('');
  const [newZoneRegion, setNewZoneRegion] = useState<ServiceZoneItem['region']>('otros');
  const [newZoneSlug, setNewZoneSlug] = useState('');
  const [checklistOpen, setChecklistOpen] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    let active = true;
    void fetchPrivateCommissionConfig(config.commissionConfig).then((privateCfg) => {
      if (!active) return;
      setDraft((prev) => ({ ...prev, commissionConfig: privateCfg }));
    });
    return () => {
      active = false;
    };
  }, [config.commissionConfig]);

  const handleAddZone = () => {
    const cleanName = newZoneName.trim().slice(0, 80);
    if (!cleanName) return;
    const explicitSlug = sanitizeServiceZoneSlug(newZoneSlug);
    const autoSlug =
      explicitSlug ||
      (!isCatchAllZone({ name: cleanName, region: newZoneRegion })
        ? buildZoneSlug(cleanName) || undefined
        : undefined);
    const nextItem: ServiceZoneItem = {
      id: createServiceZoneId(cleanName),
      name: cleanName,
      note: newZoneNote.trim().slice(0, 120) || 'Consultar disponibilidad',
      region: newZoneRegion,
      ...(autoSlug ? { slug: autoSlug } : {}),
    };
    setDraft((prev) => ({
      ...prev,
      serviceZones: [...prev.serviceZones, nextItem],
    }));
    setNewZoneName('');
    setNewZoneNote('');
    setNewZoneSlug('');
    setFeedback(null);
  };

  const handleUpdateZone = (
    id: string,
    patch: Partial<Pick<ServiceZoneItem, 'name' | 'note' | 'region' | 'slug'>>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      serviceZones: prev.serviceZones.map((z) => {
        if (z.id !== id) return z;
        const next: ServiceZoneItem = { ...z, ...patch };
        if ('slug' in patch) {
          const cleanSlug = sanitizeServiceZoneSlug(patch.slug);
          if (cleanSlug) {
            next.slug = cleanSlug;
          } else {
            delete next.slug;
          }
        }
        return next;
      }),
    }));
    setFeedback(null);
  };

  const handleRemoveZone = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      serviceZones: prev.serviceZones.filter((z) => z.id !== id),
    }));
    setFeedback(null);
  };

  const updateField = <K extends keyof EditableSiteConfig>(
    key: K,
    value: EditableSiteConfig[K],
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setFeedback(null);
  };

  const updateCommissionTier = (id: string, patch: Partial<CommissionTierRule>) => {
    setDraft((prev) => ({
      ...prev,
      commissionConfig: {
        ...prev.commissionConfig,
        tiers: prev.commissionConfig.tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
    }));
    setFeedback(null);
  };

  const handleAddCommissionTier = () => {
    const tiers = draft.commissionConfig.tiers;
    const last = tiers[tiers.length - 1];
    const nextMin = last && last.maxAmount !== null ? last.maxAmount + 1 : 0;
    const newTier: CommissionTierRule = {
      id: createTierId(),
      label: `Tramo ${tiers.length + 1}`,
      minAmount: nextMin,
      maxAmount: null,
      fixedFee: 125,
      variablePercent: 5,
      negotiated: false,
    };
    setDraft((prev) => ({
      ...prev,
      commissionConfig: {
        ...prev.commissionConfig,
        tiers: [...prev.commissionConfig.tiers, newTier],
      },
    }));
    setFeedback(null);
  };

  const handleRemoveCommissionTier = (id: string) => {
    setDraft((prev) => {
      if (prev.commissionConfig.tiers.length <= 1) return prev;
      return {
        ...prev,
        commissionConfig: {
          ...prev.commissionConfig,
          tiers: prev.commissionConfig.tiers.filter((t) => t.id !== id),
        },
      };
    });
    setFeedback(null);
  };

  const handleToggleAllowedPaymentMethod = (method: CommissionPaymentMethod) => {
    setDraft((prev) => {
      const current = prev.commissionConfig.allowedPaymentMethods;
      const exists = current.includes(method);
      const next = exists ? current.filter((m) => m !== method) : [...current, method];
      return {
        ...prev,
        commissionConfig: {
          ...prev.commissionConfig,
          allowedPaymentMethods: next.length > 0 ? next : ['transferencia'],
        },
      };
    });
    setFeedback(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const sizeInfo = getCalculatorConfigSizeInfo(draft.calculatorConfig);
    if (sizeInfo.isOverLimit) {
      setFeedback({
        type: 'err',
        text: `La configuración de la calculadora (${sizeInfo.length}/${sizeInfo.max} car.) supera el límite permitido. Reduce ciudades, extras o descripciones antes de guardar.`,
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await Promise.all([
        saveAdminSiteConfig(draft),
        savePrivateCommissionConfig(draft.commissionConfig),
      ]);
      onCommissionConfigSaved?.(draft.commissionConfig);
      setConfigLocal(draft);
      await refreshConfig();
      const msg = 'Configuración de la web guardada y publicada.';
      setFeedback({ type: 'ok', text: msg });
      onNotify?.(msg);
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` ${err.message}` : '';
      setFeedback({
        type: 'err',
        text:
          detail.includes('límite seguro')
            ? detail.trim()
            : 'No se pudo guardar la configuración. Revisa colores hex (#RRGGBB) y URLs (https:// o /ruta).',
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
        calculatorConfigJson:
          typeof parsed.calculatorConfigJson === 'string'
            ? parsed.calculatorConfigJson
            : parsed.calculatorConfig
              ? JSON.stringify(parsed.calculatorConfig)
              : undefined,
        serviceZonesJson:
          typeof parsed.serviceZonesJson === 'string'
            ? parsed.serviceZonesJson
            : Array.isArray(parsed.serviceZones)
              ? JSON.stringify(parsed.serviceZones)
              : undefined,
        trackingConfigJson:
          typeof parsed.trackingConfigJson === 'string'
            ? parsed.trackingConfigJson
            : parsed.tracking
              ? JSON.stringify(parsed.tracking)
              : undefined,
        commissionConfigJson:
          typeof parsed.commissionConfigJson === 'string'
            ? parsed.commissionConfigJson
            : parsed.commissionConfig
              ? JSON.stringify(parsed.commissionConfig)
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
          {onOpenWhiteLabelWizard && (
            <button
              type="button"
              onClick={onOpenWhiteLabelWizard}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#C69A57]/60 bg-[#faf7f1] px-3 py-2 text-xs font-semibold text-[#8a6328] hover:bg-[#f2e8d4]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Asistente marca blanca (5 pasos)
            </button>
          )}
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
                placeholder="Madrid, Alicante, Málaga y toda España"
                className={inputClass}
              />
              <p className="mt-1 text-[11px] text-[#5a6470]">
                Se muestra como título en <strong>Zonas</strong>:{' '}
                <em className="text-[#14263D]">
                  {/^reformas\s+en\s+/i.test(draft.serviceArea.trim())
                    ? draft.serviceArea.trim()
                    : `Reformas en ${draft.serviceArea.trim() || 'Madrid, Alicante, Málaga y otras provincias'}`}
                </em>
              </p>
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
            <div className="sm:col-span-2 mt-1 border-t border-[#14263D]/10 pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6470]">
                Datos adicionales para generación automática de contratos
              </p>
              <p className="mt-0.5 text-[10px] text-[#5a6470]">
                Estos campos se autorrellenan en los contratos marco y acuerdos por proyecto. No
                dupliques tus datos manualmente en cada plantilla.
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Representante legal
              </label>
              <input
                type="text"
                value={draft.legalRepName}
                onChange={(e) => updateField('legalRepName', e.target.value)}
                placeholder="Nombre completo del firmante"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Cargo del representante
              </label>
              <input
                type="text"
                value={draft.legalRepRole}
                onChange={(e) => updateField('legalRepRole', e.target.value)}
                placeholder="Ej. Administrador único / Titular"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                DNI/NIE representante (opcional)
              </label>
              <input
                type="text"
                value={draft.legalRepId}
                onChange={(e) => updateField('legalRepId', e.target.value)}
                placeholder="Solo si es necesario en contrato"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Email facturación / notificaciones
              </label>
              <input
                type="email"
                value={draft.legalBillingEmail}
                onChange={(e) => updateField('legalBillingEmail', e.target.value)}
                placeholder="administracion@tu-dominio.es"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Dirección fiscal contractual (si difiere del domicilio anterior)
              </label>
              <input
                type="text"
                value={draft.legalFiscalAddress}
                onChange={(e) => updateField('legalFiscalAddress', e.target.value)}
                placeholder="Calle, número, CP, municipio"
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Datos registrales (si es sociedad)
              </label>
              <input
                type="text"
                value={draft.legalRegistryData}
                onChange={(e) => updateField('legalRegistryData', e.target.value)}
                placeholder="Ej. Registro Mercantil de Madrid, Tomo..., Folio..., Hoja..."
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 mt-1 border-t border-[#C69A57]/40 bg-[#faf7f1] p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#8a6328]">
                Mis impuestos habituales (facturación e IRPF)
              </p>
              <p className="mt-0.5 text-[10px] text-[#5a4218]">
                Se aplican por defecto al emitir facturas nuevas, en los desgloses de Facturación y
                al calcular IVA en cobros del colaborador.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    IVA facturas (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={
                      draft.commissionConfig.defaultVatRate ??
                      DEFAULT_COMMISSION_CONFIG.defaultVatRate
                    }
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        commissionConfig: {
                          ...prev.commissionConfig,
                          defaultVatRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        },
                      }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                  <div className="mt-1 flex gap-1">
                    {[21, 10, 0].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            commissionConfig: {
                              ...prev.commissionConfig,
                              defaultVatRate: v,
                            },
                          }))
                        }
                        className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          (draft.commissionConfig.defaultVatRate ?? 21) === v
                            ? 'border-[#14263D] bg-[#14263D] text-white'
                            : 'border-[#14263D]/20 bg-white text-[#5a6470]'
                        }`}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    IRPF habitual (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={draft.commissionConfig.defaultIrpfRate ?? 0}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        commissionConfig: {
                          ...prev.commissionConfig,
                          defaultIrpfRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        },
                      }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                  <div className="mt-1 flex gap-1">
                    {[0, 7, 15].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            commissionConfig: {
                              ...prev.commissionConfig,
                              defaultIrpfRate: v,
                            },
                          }))
                        }
                        className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                          (draft.commissionConfig.defaultIrpfRate ?? 0) === v
                            ? 'border-[#005AA7] bg-[#005AA7] text-white'
                            : 'border-[#14263D]/20 bg-white text-[#5a6470]'
                        }`}
                      >
                        {v}%
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    IVA reducido obra (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={draft.commissionConfig.defaultWorkReducedVatRate ?? 10}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        commissionConfig: {
                          ...prev.commissionConfig,
                          defaultWorkReducedVatRate: Math.min(
                            100,
                            Math.max(0, Number(e.target.value) || 0),
                          ),
                        },
                      }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                  <p className="mt-1 text-[10px] text-[#5a4218]">
                    Usado en el botón ÷1,{draft.commissionConfig.defaultWorkReducedVatRate ?? 10} de
                    cobros.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Calculator rates & editable parameters */}
        <CalculatorPricingEditor
          rates={draft.calculatorRates}
          advanced={draft.calculatorConfig}
          onChangeRates={(next) => updateField('calculatorRates', next)}
          onChangeAdvanced={(next) => updateField('calculatorConfig', next)}
          inputClass={inputClass}
          sectionClass={sectionClass}
        />
      </div>

      {/* Editable service zones */}
      <section className={sectionClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#a67c3c]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
                8. Zonas de servicio editables ({draft.serviceZones.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5a6470]">
                Añade o quita provincias y municipios. Cada zona nueva crea automáticamente su propia
                página (por ejemplo <code className="font-mono text-[#14263D]">/reformas-sevilla</code>)
                y aparece en <strong>Zonas</strong>, la portada y el pie de página al guardar.
              </p>
            </div>
          </div>
        </div>

        {/* Add new zone inline */}
        <div className="grid grid-cols-1 gap-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
              Nombre de la zona
            </label>
            <input
              type="text"
              value={newZoneName}
              onChange={(e) => setNewZoneName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddZone();
                }
              }}
              placeholder="Ej. Málaga"
              maxLength={80}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
              Descripción corta
            </label>
            <input
              type="text"
              value={newZoneNote}
              onChange={(e) => setNewZoneNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddZone();
                }
              }}
              placeholder="Ej. Capital y Costa del Sol"
              maxLength={120}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Grupo</label>
            <select
              value={newZoneRegion}
              onChange={(e) => setNewZoneRegion(e.target.value as ServiceZoneItem['region'])}
              className={inputClass}
            >
              <option value="madrid">Com. de Madrid</option>
              <option value="levante">Com. Valenciana</option>
              <option value="malaga">Provincia de Málaga</option>
              <option value="otros">Otras ubicaciones</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
              Ruta (automática si vacía)
            </label>
            <input
              type="text"
              value={newZoneSlug}
              onChange={(e) => setNewZoneSlug(e.target.value)}
              placeholder={
                newZoneName.trim() && !isCatchAllZone({ name: newZoneName, region: newZoneRegion })
                  ? buildZoneSlug(newZoneName) || '/reformas-...'
                  : '/reformas-...'
              }
              maxLength={120}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={handleAddZone}
              disabled={!newZoneName.trim()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir zona
            </button>
          </div>
        </div>

        {/* Existing zones list */}
        {draft.serviceZones.length === 0 ? (
          <p className="border border-dashed border-[#14263D]/20 px-4 py-5 text-center text-xs text-[#5a6470]">
            No hay zonas añadidas. Añade tu primera provincia o municipio arriba.
          </p>
        ) : (
          <div className="divide-y divide-[#14263D]/10 border border-[#14263D]/12">
            {draft.serviceZones.map((zone) => {
              const resolvedSlug = resolveZonePageSlug(zone);
              return (
              <div
                key={zone.id}
                className="grid grid-cols-1 gap-2 bg-white p-3 sm:grid-cols-12 sm:items-center"
              >
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={zone.name}
                    onChange={(e) => handleUpdateZone(zone.id, { name: e.target.value })}
                    aria-label={`Nombre de zona ${zone.name}`}
                    maxLength={80}
                    className={`${inputClass} font-semibold`}
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={zone.note}
                    onChange={(e) => handleUpdateZone(zone.id, { note: e.target.value })}
                    aria-label={`Descripción de zona ${zone.name}`}
                    placeholder="Descripción corta"
                    maxLength={120}
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    value={zone.region}
                    onChange={(e) =>
                      handleUpdateZone(zone.id, {
                        region: e.target.value as ServiceZoneItem['region'],
                      })
                    }
                    aria-label={`Grupo de zona ${zone.name}`}
                    className={inputClass}
                  >
                    <option value="madrid">Com. de Madrid</option>
                    <option value="levante">Com. Valenciana</option>
                    <option value="malaga">Provincia de Málaga</option>
                    <option value="otros">Otras ubicaciones</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="text"
                    value={zone.slug || ''}
                    onChange={(e) => handleUpdateZone(zone.id, { slug: e.target.value })}
                    aria-label={`Ruta de zona ${zone.name}`}
                    placeholder={resolvedSlug || 'Contacto (sin ruta fija)'}
                    maxLength={120}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div className="flex justify-end gap-1.5 sm:col-span-1">
                  {resolvedSlug && (
                    <a
                      href={resolvedSlug}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Abrir página ${resolvedSlug}`}
                      aria-label={`Abrir página de ${zone.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center border border-[#14263D]/20 text-[#14263D] hover:bg-[#F5F6F7]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveZone(zone.id)}
                    aria-label={`Eliminar zona ${zone.name}`}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#9b1c1c]/25 text-[#9b1c1c] hover:bg-[#fef2f2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Google Ads / GA4 tracking with consent banner */}
      <section className={sectionClass}>
        <div className="flex items-start gap-2">
          <BarChart3 className="mt-0.5 h-4 w-4 shrink-0 text-[#a67c3c]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
              9. Analítica y Google Ads (con aviso de cookies legal)
            </h3>
            <p className="mt-0.5 text-[11px] text-[#5a6470]">
              Opcional. Mientras estos campos estén vacíos no se carga ningún script externo ni
              aparece banner de cookies. Si rellenas tu ID, el aviso de cookies se activará
              automáticamente y las etiquetas solo funcionarán cuando el usuario pulse{' '}
              <strong>Aceptar medición</strong>.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Google Analytics 4 (ID medición)
            </label>
            <input
              type="text"
              value={draft.tracking.gaMeasurementId}
              onChange={(e) =>
                updateField('tracking', {
                  ...draft.tracking,
                  gaMeasurementId: e.target.value.trim(),
                })
              }
              placeholder="G-XXXXXXXXXX"
              maxLength={30}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Google Ads (ID cuenta)
            </label>
            <input
              type="text"
              value={draft.tracking.googleAdsId}
              onChange={(e) =>
                updateField('tracking', {
                  ...draft.tracking,
                  googleAdsId: e.target.value.trim(),
                })
              }
              placeholder="AW-123456789"
              maxLength={30}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Etiqueta de conversión (lead)
            </label>
            <input
              type="text"
              value={draft.tracking.googleAdsConversionLabel}
              onChange={(e) =>
                updateField('tracking', {
                  ...draft.tracking,
                  googleAdsConversionLabel: e.target.value.trim(),
                })
              }
              placeholder="AbCdEfGhIjKlMnOp"
              maxLength={60}
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>
        <p className="text-[11px] text-[#5a6470]">
          Al enviar el formulario de presupuesto correctamente, se dispara el evento{' '}
          <code className="font-mono text-[#14263D]">generate_lead</code> en GA4 y la conversión en
          Google Ads (si rellenas ambos campos de Ads).
        </p>
      </section>

      {/* Hybrid commission tiers & billing compliance */}
      <section className={sectionClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Receipt className="mt-0.5 h-4 w-4 shrink-0 text-[#a67c3c]" />
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
                10. Política económica y tabla de tramos (comisión híbrida)
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5a6470]">
                Define los tramos por presupuesto aceptado sin IVA (fijo único en el 1er cobro del
                colaborador + % variable sobre cada cobro real). Cambiar estos valores{' '}
                <strong>no altera proyectos pasados</strong>, ya que cada solicitud guarda una copia
                congelada de sus condiciones.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  commissionConfig: {
                    ...prev.commissionConfig,
                    tiers: DEFAULT_COMMISSION_TIERS.map((t) => ({ ...t })),
                  },
                }))
              }
              className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              Restaurar tramos base
            </button>
            <button
              type="button"
              onClick={handleAddCommissionTier}
              className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
            >
              <Plus className="h-3.5 w-3.5" />
              Añadir tramo
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#14263D]/12">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-[#F5F6F7] text-[10px] font-bold uppercase tracking-wide text-[#5a6470]">
              <tr>
                <th className="px-3 py-2">Nombre del tramo</th>
                <th className="px-3 py-2">Desde (€ sin IVA)</th>
                <th className="px-3 py-2">Hasta (€ · vacío = sin límite)</th>
                <th className="px-3 py-2">Fijo (€)</th>
                <th className="px-3 py-2">Variable (%)</th>
                <th className="px-3 py-2">Negociado</th>
                <th className="px-3 py-2 text-right">Quitar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14263D]/10">
              {draft.commissionConfig.tiers.map((tier) => (
                <tr key={tier.id} className="bg-white">
                  <td className="px-2 py-2">
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) => updateCommissionTier(tier.id, { label: e.target.value })}
                      className={inputClass}
                      maxLength={80}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={tier.minAmount}
                      onChange={(e) =>
                        updateCommissionTier(tier.id, {
                          minAmount: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={tier.maxAmount === null ? '' : tier.maxAmount}
                      placeholder="Sin límite"
                      onChange={(e) =>
                        updateCommissionTier(tier.id, {
                          maxAmount:
                            e.target.value.trim() === ''
                              ? null
                              : Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={tier.fixedFee}
                      onChange={(e) =>
                        updateCommissionTier(tier.id, {
                          fixedFee: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={tier.variablePercent}
                      onChange={(e) =>
                        updateCommissionTier(tier.id, {
                          variablePercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </td>
                  <td className="px-3 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={Boolean(tier.negotiated)}
                      onChange={(e) =>
                        updateCommissionTier(tier.id, { negotiated: e.target.checked })
                      }
                      className="h-4 w-4 accent-[#14263D]"
                      aria-label={`Marcar ${tier.label} como negociado`}
                    />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      disabled={draft.commissionConfig.tiers.length <= 1}
                      onClick={() => handleRemoveCommissionTier(tier.id)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center border border-[#9b1c1c]/25 text-[#9b1c1c] hover:bg-[#fef2f2] disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`Eliminar ${tier.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[#14263D]/10 pt-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              IVA habitual de facturación (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={draft.commissionConfig.defaultVatRate ?? DEFAULT_COMMISSION_CONFIG.defaultVatRate}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  commissionConfig: {
                    ...prev.commissionConfig,
                    defaultVatRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  },
                }))
              }
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Alerta de límite en efectivo (€)
            </label>
            <input
              type="number"
              min={0}
              step="50"
              value={draft.commissionConfig.cashLimitEur}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  commissionConfig: {
                    ...prev.commissionConfig,
                    cashLimitEur: Math.max(0, Number(e.target.value) || 0),
                  },
                }))
              }
              className={`${inputClass} tabular-nums`}
            />
            <p className="mt-1 text-[10px] text-[#5a6470]">
              En España el límite general para pagos en efectivo con empresario es 1.000 €.
            </p>
          </div>
          <div className="border border-[#14263D]/12 bg-[#faf7f1] p-3 text-[11px] text-[#5a4218]">
            <p className="font-bold text-[#14263D]">Facturación obligatoria</p>
            <p className="mt-0.5 leading-relaxed">
              Toda comisión comercial de intermediación se emite con factura. El medio de pago
              (transferencia, tarjeta, Bizum o efectivo &lt; {draft.commissionConfig.cashLimitEur} €)
              no exime de facturar.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#14263D]">Medios de pago admitidos</p>
          <div className="flex flex-wrap gap-3">
            {COMMISSION_PAYMENT_METHOD_OPTIONS.filter((m) => m.value !== 'otro').map((opt) => (
              <label
                key={opt.value}
                className="flex cursor-pointer items-center gap-2 border border-[#14263D]/15 bg-[#F5F6F7] px-3 py-1.5 text-xs font-semibold text-[#14263D]"
              >
                <input
                  type="checkbox"
                  checked={draft.commissionConfig.allowedPaymentMethods.includes(opt.value)}
                  onChange={() => handleToggleAllowedPaymentMethod(opt.value)}
                  className="h-3.5 w-3.5 accent-[#14263D]"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>
      </section>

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

    <AdminDataTools
      actorEmail={actorEmail}
      actorRole={actorRole}
      onNotify={onNotify}
      onDataPurged={onDataPurged}
    />

    <section className="mt-5 border border-[#14263D]/12 bg-white">
      <button
        type="button"
        onClick={() => setChecklistOpen((v) => !v)}
        aria-expanded={checklistOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[#F5F6F7]/60"
      >
        <div className="flex items-center gap-2.5">
          <ClipboardList className="h-4 w-4 shrink-0 text-[#a67c3c]" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-[#5a6470]">
              Checklist de entrega para nueva empresa (marca blanca)
            </p>
            <p className="text-[11px] text-[#5a6470]">
              Pasos rápidos para clonar esta web a un cliente en pocos minutos
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#5a6470] transition-transform ${
            checklistOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {checklistOpen && (
        <ol className="space-y-2.5 border-t border-[#14263D]/10 px-5 py-4 text-xs leading-relaxed text-[#333333]">
          <li>
            <strong>1. Marca y modelo legal:</strong> pulsa <em>Importar JSON</em> (o edita marca,
            logo, colores, zonas y datos legales) y selecciona <em>Empresa de reformas directa</em>{' '}
            si la empresa ejecuta sus propias obras (desactiva también «Colaboradores» en el
            apartado 4).
          </li>
          <li>
            <strong>2. Dominio y correo en Vercel:</strong> conecta el dominio del cliente y
            configura sus variables SMTP (<code className="font-mono">SMTP_HOST</code>,{' '}
            <code className="font-mono">SMTP_USER</code>,{' '}
            <code className="font-mono">SMTP_PASS</code>,{' '}
            <code className="font-mono">CONTACT_EMAIL</code>) junto a{' '}
            <code className="font-mono">VITE_CONTACT_EMAIL</code> y{' '}
            <code className="font-mono">VITE_WHATSAPP_NUMBER</code>.
          </li>
          <li>
            <strong>3. Firebase del cliente:</strong> añade el dominio en{' '}
            <em>Firebase → Authentication → Settings → Authorized domains</em> y da de alta el correo
            administrador del cliente en la colección <code className="font-mono">admins</code>.
          </li>
          <li>
            <strong>4. Analítica y campañas (opcional):</strong> pega los IDs de GA4 y Google Ads en
            el apartado 9; el banner de cookies legal se activará automáticamente.
          </li>
          <li>
            <strong>5. Puesta a cero:</strong> usa las herramientas inferiores para fijar el número
            inicial de referencia (por ejemplo <code className="font-mono">1</code>) y borrar los
            registros de prueba antes de entregar.
          </li>
        </ol>
      )}
    </section>
    </>
  );
}
