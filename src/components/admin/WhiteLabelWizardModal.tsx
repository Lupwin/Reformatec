import { CheckCircle2, ChevronLeft, ChevronRight, Download, Loader2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import {
  type AdminOperationalSettings,
  saveAdminOperationalSettings,
  savePrivateCommissionConfig,
} from '../../services/adminSettingsStore';
import {
  type EditableSiteConfig,
  saveAdminSiteConfig,
} from '../../services/siteConfigStore';
import { type CommissionConfig } from '../../utils/commissions';
import { useSiteConfig } from '../SiteConfigProvider';

interface WhiteLabelWizardModalProps {
  settings: AdminOperationalSettings;
  onSettingsSaved: (next: AdminOperationalSettings) => void;
  onCommissionConfigSaved?: (cfg: CommissionConfig) => void;
  onClose: () => void;
}

const STEPS = [
  '1. Marca y colores',
  '2. Datos fiscales y facturación',
  '3. Alertas y cumplimiento',
  '4. Plantillas email y WhatsApp',
  '5. Resumen y exportación',
];

export function WhiteLabelWizardModal({
  settings,
  onSettingsSaved,
  onCommissionConfigSaved,
  onClose,
}: WhiteLabelWizardModalProps) {
  const { config, setConfigLocal } = useSiteConfig();
  const [step, setStep] = useState(0);
  const [siteDraft, setSiteDraft] = useState<EditableSiteConfig>(config);
  const [opsDraft, setOpsDraft] = useState<AdminOperationalSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSaveAll = async () => {
    setSaving(true);
    setError(null);
    try {
      await Promise.all([
        saveAdminSiteConfig(siteDraft),
        saveAdminOperationalSettings(opsDraft),
        savePrivateCommissionConfig(siteDraft.commissionConfig),
      ]);
      onCommissionConfigSaved?.(siteDraft.commissionConfig);
      setConfigLocal(siteDraft);
      onSettingsSaved(opsDraft);
      onClose();
    } catch {
      setError('No se pudo guardar la configuración. Verifica permisos de administración.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportPreset = () => {
    const preset = {
      exportedAt: new Date().toISOString(),
      brandName: siteDraft.brandName,
      siteConfig: siteDraft,
      operationalSettings: opsDraft,
    };
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `marca_blanca_${siteDraft.brandName.toLowerCase().replace(/[^a-z0-9]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Asistente de puesta en marcha marca blanca"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 bg-[#14263D] px-6 py-4 text-white">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Sparkles className="h-5 w-5 text-[#C69A57]" />
              Asistente de puesta en marcha (Marca blanca)
            </h2>
            <p className="text-[11px] text-white/75">
              Configura identidad, series de factura, políticas y plantillas de email/WhatsApp en 5 pasos.
            </p>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer p-1 text-white/80 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="flex flex-wrap border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2 text-[11px] font-semibold">
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(i)}
              className={`cursor-pointer px-2.5 py-1 ${
                step === i ? 'bg-[#14263D] text-white' : 'text-[#5a6470] hover:text-[#14263D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Nombre de marca</label>
                <input
                  value={siteDraft.brandName}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, brandName: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Email de contacto</label>
                <input
                  value={siteDraft.contactEmail}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, contactEmail: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Eslogan / tagline</label>
                <input
                  value={siteDraft.tagline}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, tagline: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Color primario</label>
                <input
                  type="color"
                  value={siteDraft.primaryColor}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, primaryColor: e.target.value }))}
                  className="h-9 w-full cursor-pointer border border-[#14263D]/20"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Color acento</label>
                <input
                  type="color"
                  value={siteDraft.accentColor}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, accentColor: e.target.value }))}
                  className="h-9 w-full cursor-pointer border border-[#14263D]/20"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Titular / Razón social</label>
                <input
                  value={siteDraft.legalOwnerName}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, legalOwnerName: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">NIF / CIF</label>
                <input
                  value={siteDraft.legalOwnerId}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, legalOwnerId: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Dirección fiscal</label>
                <input
                  value={siteDraft.legalFiscalAddress}
                  onChange={(e) => setSiteDraft((p) => ({ ...p, legalFiscalAddress: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Prefijo factura ordinaria</label>
                <input
                  value={opsDraft.invoicePrefix}
                  onChange={(e) => setOpsDraft((p) => ({ ...p, invoicePrefix: e.target.value }))}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Prefijo rectificativa</label>
                <input
                  value={opsDraft.rectificativePrefix}
                  onChange={(e) => setOpsDraft((p) => ({ ...p, rectificativePrefix: e.target.value }))}
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Próximo nº factura</label>
                <input
                  type="number"
                  min={1}
                  value={opsDraft.nextInvoiceSeq}
                  onChange={(e) =>
                    setOpsDraft((p) => ({ ...p, nextInvoiceSeq: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Días vencimiento factura</label>
                <input
                  type="number"
                  min={1}
                  value={opsDraft.paymentDueDays}
                  onChange={(e) =>
                    setOpsDraft((p) => ({ ...p, paymentDueDays: Math.max(1, Number(e.target.value) || 15) }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">IVA habitual facturas (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={siteDraft.commissionConfig.defaultVatRate ?? 21}
                  onChange={(e) =>
                    setSiteDraft((p) => ({
                      ...p,
                      commissionConfig: {
                        ...p.commissionConfig,
                        defaultVatRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Retención IRPF habitual (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={siteDraft.commissionConfig.defaultIrpfRate ?? 0}
                  onChange={(e) =>
                    setSiteDraft((p) => ({
                      ...p,
                      commissionConfig: {
                        ...p.commissionConfig,
                        defaultIrpfRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      },
                    }))
                  }
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">Pie legal de factura PDF</label>
                <textarea
                  rows={2}
                  value={opsDraft.defaultFooterNote}
                  onChange={(e) => setOpsDraft((p) => ({ ...p, defaultFooterNote: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Alerta de solicitud nueva sin asignar (horas)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={opsDraft.staleLeadHours}
                    onChange={(e) =>
                      setOpsDraft((p) => ({ ...p, staleLeadHours: Math.max(1, Number(e.target.value) || 48) }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Alerta presupuesto sin respuesta (días)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={opsDraft.quoteFollowUpDays}
                    onChange={(e) =>
                      setOpsDraft((p) => ({
                        ...p,
                        quoteFollowUpDays: Math.max(1, Number(e.target.value) || 7),
                      }))
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 border border-[#C69A57]/45 bg-[#faf4e8] p-4 text-xs text-[#14263D]">
                <input
                  type="checkbox"
                  checked={opsDraft.blockUnverifiedCollabAssignment}
                  onChange={(e) =>
                    setOpsDraft((p) => ({ ...p, blockUnverifiedCollabAssignment: e.target.checked }))
                  }
                  className="mt-0.5 accent-[#14263D]"
                />
                <span>
                  <strong>Bloqueo de asignación documental:</strong> impedir asignar obras nuevas a
                  colaboradores que tengan documentación obligatoria caducada (semáforo rojo).
                </span>
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Dominio público para enlaces de firma y portal
                </label>
                <input
                  type="url"
                  placeholder="https://www.reformatec.com"
                  value={opsDraft.publicBaseUrl}
                  onChange={(e) => setOpsDraft((p) => ({ ...p, publicBaseUrl: e.target.value }))}
                  className={inputClass}
                />
                <p className="mt-1 text-[11px] text-[#5a6470]">
                  Todos los enlaces de firma online (<code>/aprobar</code>), estado (<code>/estado</code>)
                  y portal (<code>/portal</code>) usarán este dominio público para que cualquier destinatario
                  pueda abrirlos sin entrar en Google.
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-xs text-[#5a6470]">
                Plantillas almacenadas de forma privada en Firestore para todo el equipo. Variables:
                {' {nombre}, {marca}, {ref}, {servicio}, {zona}, {factura}, {total}, {enlace}'}.
              </p>
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Asunto email factura
                  </label>
                  <input
                    value={opsDraft.emailTemplates.invoiceSubject}
                    onChange={(e) =>
                      setOpsDraft((p) => ({
                        ...p,
                        emailTemplates: { ...p.emailTemplates, invoiceSubject: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Cuerpo email factura
                  </label>
                  <textarea
                    rows={3}
                    value={opsDraft.emailTemplates.invoiceBody}
                    onChange={(e) =>
                      setOpsDraft((p) => ({
                        ...p,
                        emailTemplates: { ...p.emailTemplates, invoiceBody: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Cuerpo email aprobación / firma online
                  </label>
                  <textarea
                    rows={3}
                    value={opsDraft.emailTemplates.approvalBody}
                    onChange={(e) =>
                      setOpsDraft((p) => ({
                        ...p,
                        emailTemplates: { ...p.emailTemplates, approvalBody: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                    Cuerpo email encuesta de satisfacción
                  </label>
                  <textarea
                    rows={2}
                    value={opsDraft.emailTemplates.surveyBody}
                    onChange={(e) =>
                      setOpsDraft((p) => ({
                        ...p,
                        emailTemplates: { ...p.emailTemplates, surveyBody: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="border border-[#15803d]/30 bg-[#f4fbf6] p-4 text-xs text-[#15803d]">
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4" />
                  Configuración lista para guardar y desplegar
                </p>
                <ul className="mt-2 space-y-1 text-[#14263D]">
                  <li>• Marca: <strong>{siteDraft.brandName}</strong></li>
                  <li>• Titular fiscal: <strong>{siteDraft.legalOwnerName || 'Sin definir'}</strong> ({siteDraft.legalOwnerId || '—'})</li>
                  <li>• Series de factura: <strong>{opsDraft.invoicePrefix}-AAAA-NNNN</strong> / <strong>{opsDraft.rectificativePrefix}-AAAA-NNNN</strong></li>
                  <li>• Bloqueo documental rojo: <strong>{opsDraft.blockUnverifiedCollabAssignment ? 'Activado' : 'Solo aviso'}</strong></li>
                  <li>• Dominio público enlaces: <strong>{opsDraft.publicBaseUrl}</strong></li>
                  <li>• Alertas: leads &gt; {opsDraft.staleLeadHours} h · presupuestos &gt; {opsDraft.quoteFollowUpDays} días</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={handleExportPreset}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-4 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar preset marca blanca (JSON)
              </button>
            </div>
          )}

          {error && (
            <p className="mt-4 border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#14263D] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Anterior
          </button>
          <div className="flex items-center gap-2">
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white"
              >
                Siguiente <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAll()}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-[#15803d] px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Guardar todo
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
