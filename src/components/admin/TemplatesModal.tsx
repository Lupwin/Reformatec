import { Loader2, RotateCcw, Save, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { saveAdminWaTemplates } from '../../services/adminSettingsStore';
import { useSiteConfig } from '../SiteConfigProvider';
import {
  getDefaultWaTemplates,
  saveWaTemplates,
  type WaTemplatesConfig,
} from './adminUtils';

interface TemplatesModalProps {
  templates: WaTemplatesConfig;
  canEditOps?: boolean;
  onSave: (next: WaTemplatesConfig) => void;
  onClose: () => void;
}

const TEMPLATE_FIELDS: { key: Exclude<keyof WaTemplatesConfig, 'senderName'>; label: string; hint: string }[] = [
  {
    key: 'firstContact',
    label: 'Primer contacto con el cliente',
    hint: 'Variables: {nombre}, {remitente}, {servicio}, {zona}, {ref}',
  },
  {
    key: 'followUp',
    label: 'Seguimiento tras presupuesto',
    hint: 'Variables: {nombre}, {remitente}, {servicio}, {zona}, {ref}',
  },
  {
    key: 'askPhotos',
    label: 'Pedir fotos o plano al cliente',
    hint: 'Variables: {nombre}, {remitente}, {servicio}, {zona}, {ref}',
  },
  {
    key: 'collabPitch',
    label: 'Enviar oportunidad a colaborador',
    hint: 'Variables: {contacto}, {remitente}, {servicio}, {zona}, {ref}',
  },
  {
    key: 'invoiceReminder',
    label: 'Recordatorio de factura / comisión',
    hint: 'Variables: {contacto}, {remitente}, {servicio}, {zona}, {ref}, {comision}, {factura}',
  },
];

export function TemplatesModal({
  templates,
  canEditOps = true,
  onSave,
  onClose,
}: TemplatesModalProps) {
  const { config } = useSiteConfig();
  const brandDefaults = getDefaultWaTemplates(config.brandName, config.businessMode);
  const [draft, setDraft] = useState<WaTemplatesConfig>(templates);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSave = async () => {
    setError(null);
    const cleaned: WaTemplatesConfig = {
      senderName: draft.senderName.trim() || brandDefaults.senderName,
      firstContact: draft.firstContact.trim() || brandDefaults.firstContact,
      followUp: draft.followUp.trim() || brandDefaults.followUp,
      askPhotos: draft.askPhotos.trim() || brandDefaults.askPhotos,
      collabPitch: draft.collabPitch.trim() || brandDefaults.collabPitch,
      invoiceReminder: draft.invoiceReminder.trim() || brandDefaults.invoiceReminder,
    };
    setSaving(true);
    try {
      await saveAdminWaTemplates(cleaned);
      saveWaTemplates(cleaned);
      onSave(cleaned);
      onClose();
    } catch {
      setError('No se pudieron guardar las plantillas en la base de datos. Revisa permisos o conexión.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Plantillas de WhatsApp"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/10 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#14263D]">Plantillas editables de WhatsApp</h2>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              Se sincronizan en Firestore para todo el equipo y en todos los dispositivos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar plantillas"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Nombre / firma del remitente ({'{remitente}'})
            </label>
            <input
              type="text"
              disabled={!canEditOps}
              value={draft.senderName}
              onChange={(e) => setDraft((p) => ({ ...p, senderName: e.target.value }))}
              placeholder={`Ej. María de ${config.brandName}`}
              className="w-full border border-[#14263D]/20 px-3 py-2 text-sm text-[#14263D] focus:border-[#005AA7] focus:outline-none disabled:bg-[#F5F6F7]"
            />
          </div>

          {TEMPLATE_FIELDS.map((field) => (
            <div key={field.key}>
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                <label className="text-xs font-semibold text-[#14263D]">{field.label}</label>
                <span className="text-[11px] text-[#5a6470]">{field.hint}</span>
              </div>
              <textarea
                rows={3}
                disabled={!canEditOps}
                value={draft[field.key]}
                onChange={(e) => setDraft((p) => ({ ...p, [field.key]: e.target.value }))}
                className="w-full resize-y border border-[#14263D]/20 px-3 py-2 text-xs leading-relaxed text-[#333333] focus:border-[#005AA7] focus:outline-none disabled:bg-[#F5F6F7]"
              />
            </div>
          ))}

          {error && (
            <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14263D]/10 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            disabled={!canEditOps || saving}
            onClick={() => setDraft(brandDefaults)}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#5a6470] hover:text-[#14263D] disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restablecer
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D] hover:bg-white/70"
            >
              Cancelar
            </button>
            {canEditOps && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Guardar plantillas
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
