import { Home, Info, Loader2, Plus, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { BUDGET_OPTIONS, SERVICE_OPTIONS, TIMELINE_OPTIONS } from '../../config/site';
import { createLeadWithSequentialRef, updateAdminLead } from '../../services/leadsStore';
import {
  PROPERTY_TYPE_LABELS,
  type PropertyRecord,
} from '../../services/propertiesStore';

interface RepeatLeadModalProps {
  initialClient: {
    name: string;
    phone: string;
    email: string;
    location: string;
    clientAccountId?: string;
    propertyId?: string;
    propertyLabel?: string;
  };
  properties?: PropertyRecord[];
  previousCollaborators?: string[];
  onCreated: (referenceId: string) => void;
  onClose: () => void;
}

export function RepeatLeadModal({
  initialClient,
  properties = [],
  previousCollaborators = [],
  onCreated,
  onClose,
}: RepeatLeadModalProps) {
  const [serviceType, setServiceType] = useState<string>(SERVICE_OPTIONS[0]);
  const [selectedPropertyId, setSelectedPropertyId] = useState(initialClient.propertyId || '');
  const [location, setLocation] = useState(initialClient.location);
  const [surfaceM2, setSurfaceM2] = useState('');
  const [timeline, setTimeline] = useState<string>(TIMELINE_OPTIONS[1]);
  const [budget, setBudget] = useState<string>(BUDGET_OPTIONS[4]);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handlePropertyChange = (propId: string) => {
    setSelectedPropertyId(propId);
    const prop = properties.find((p) => p.id === propId);
    if (prop) {
      setLocation(prop.city);
      if (typeof prop.surfaceM2 === 'number') setSurfaceM2(String(prop.surfaceM2));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (location.trim().length < 2) {
      setError('Indica la localidad de la nueva reforma.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Describe brevemente el proyecto (mínimo 10 caracteres).');
      return;
    }
    const parsedSurface = surfaceM2.trim()
      ? Number(surfaceM2.replace(',', '.'))
      : undefined;
    if (
      parsedSurface !== undefined &&
      (!Number.isFinite(parsedSurface) || parsedSurface <= 0 || parsedSurface > 10000)
    ) {
      setError('Introduce una superficie válida en m².');
      return;
    }

    const chosenProp = properties.find((p) => p.id === selectedPropertyId);
    setSubmitting(true);
    try {
      const created = await createLeadWithSequentialRef({
        serviceType,
        location: location.trim(),
        surfaceM2: parsedSurface,
        timeline,
        budget,
        description: description.trim(),
        name: initialClient.name.trim(),
        phone: initialClient.phone.trim(),
        email: initialClient.email.trim(),
        privacyAccepted: true,
        source: 'Cliente recurrente (panel)',
      });
      if (initialClient.clientAccountId || chosenProp || initialClient.propertyLabel) {
        await updateAdminLead(created.leadId, {
          ...(initialClient.clientAccountId
            ? { clientAccountId: initialClient.clientAccountId }
            : {}),
          ...(chosenProp
            ? {
                propertyId: chosenProp.id,
                propertyLabel: `${chosenProp.propertyCode} · ${chosenProp.label}`,
              }
            : initialClient.propertyLabel
              ? { propertyLabel: initialClient.propertyLabel }
              : {}),
        });
      }
      onCreated(created.referenceId);
    } catch {
      setError('No se pudo crear la nueva solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-sm text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Nueva reforma para cliente existente"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-lg flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/10 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#14263D]">Nueva reforma independiente</h2>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              {initialClient.name} · {initialClient.phone} · {initialClient.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          {properties.length > 0 && (
            <div className="sm:col-span-2">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#14263D]">
                <Home className="h-3.5 w-3.5 text-[#005AA7]" />
                Inmueble asociado (opcional)
              </label>
              <select
                value={selectedPropertyId}
                onChange={(e) => handlePropertyChange(e.target.value)}
                className={inputClass}
              >
                <option value="">— Sin inmueble específico o crear después —</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.propertyCode} · {p.label} ({PROPERTY_TYPE_LABELS[p.propertyType]}, {p.city})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Tipo de reforma</label>
            <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className={inputClass}>
              {SERVICE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Localidad</label>
            <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Superficie (m²)</label>
            <input type="number" step="1" min={1} max={10000} value={surfaceM2} onChange={(e) => setSurfaceM2(e.target.value)} className={`${inputClass} tabular-nums`} placeholder="Opcional" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Inicio previsto</label>
            <select value={timeline} onChange={(e) => setTimeline(e.target.value)} className={inputClass}>
              {TIMELINE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Presupuesto orientativo</label>
            <select value={budget} onChange={(e) => setBudget(e.target.value)} className={inputClass}>
              {BUDGET_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Descripción del proyecto</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Qué necesita reformar en esta nueva ocasión..."
              className={`${inputClass} resize-y`}
            />
          </div>

          {previousCollaborators.length > 0 && (
            <div className="sm:col-span-2 border border-[#C69A57]/40 bg-[#faf7f1] p-3 text-[11px] text-[#5a4218]">
              <p className="flex items-center gap-1.5 font-bold text-[#8a6328]">
                <Info className="h-3.5 w-3.5 shrink-0" />
                Colaboradores anteriores: {previousCollaborators.join(', ')}
              </p>
              <p className="mt-1">
                Este encargo genera una nueva referencia independiente con su propio fijo y
                porcentaje variable. Si decides volver a contar con un colaborador previo, deberá
                confirmar disponibilidad, aceptación y condiciones propias para este proyecto.
              </p>
            </div>
          )}

          {error && (
            <p className="sm:col-span-2 text-xs font-medium text-[#9b1c1c]">{error}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#14263D]/10 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Crear proyecto
          </button>
        </div>
      </form>
    </div>
  );
}
