import { Home, Loader2, Save, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  CLIENT_ACCOUNT_TYPE_LABELS,
  type ClientAccountRecord,
} from '../../services/clientAccountsStore';
import {
  createAdminProperty,
  deleteAdminProperty,
  generateNextPropertyCode,
  PROPERTY_STATUS_LABELS,
  PROPERTY_STATUS_OPTIONS,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPE_OPTIONS,
  type PropertyRecord,
  type PropertyStatus,
  type PropertyType,
  updateAdminProperty,
} from '../../services/propertiesStore';

interface PropertyModalProps {
  existingProperties: PropertyRecord[];
  accounts: ClientAccountRecord[];
  property?: PropertyRecord | null;
  prefill?: {
    clientAccountId?: string;
    clientGroupKey?: string;
    clientName?: string;
    city?: string;
    ownerName?: string;
  };
  adminEmail: string;
  onSaved: (saved: { id: string; propertyCode: string; label: string; city: string }) => void;
  onDeleted?: (propertyId: string) => void;
  onClose: () => void;
}

export function PropertyModal({
  existingProperties,
  accounts,
  property,
  prefill,
  adminEmail,
  onSaved,
  onDeleted,
  onClose,
}: PropertyModalProps) {
  const isEditing = Boolean(property);

  const [label, setLabel] = useState(property?.label || '');
  const [propertyType, setPropertyType] = useState<PropertyType>(
    property?.propertyType || 'vivienda',
  );
  const [status, setStatus] = useState<PropertyStatus>(property?.status || 'activo');
  const [address, setAddress] = useState(property?.address || '');
  const [city, setCity] = useState(property?.city || prefill?.city || '');
  const [province, setProvince] = useState(property?.province || '');
  const [postalCode, setPostalCode] = useState(property?.postalCode || '');
  const [cadastralRef, setCadastralRef] = useState(property?.cadastralRef || '');
  const [surfaceM2, setSurfaceM2] = useState(
    typeof property?.surfaceM2 === 'number' ? String(property.surfaceM2) : '',
  );
  const [clientAccountId, setClientAccountId] = useState(
    property?.clientAccountId || prefill?.clientAccountId || '',
  );
  const [clientName, setClientName] = useState(
    property?.clientName || prefill?.clientName || '',
  );
  const [ownerName, setOwnerName] = useState(
    property?.ownerName || prefill?.ownerName || '',
  );
  const [ownerContact, setOwnerContact] = useState(property?.ownerContact || '');
  const [accessNotes, setAccessNotes] = useState(property?.accessNotes || '');

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleAccountSelect = (accId: string) => {
    setClientAccountId(accId);
    const found = accounts.find((a) => a.id === accId);
    if (found) setClientName(found.displayName);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (label.trim().length < 2) {
      setError('Indica un nombre identificador para el inmueble (mín. 2 caracteres).');
      return;
    }
    if (city.trim().length < 2) {
      setError('Indica la localidad o municipio del inmueble.');
      return;
    }
    const parsedSurface = surfaceM2.trim() ? Number(surfaceM2.replace(',', '.')) : undefined;
    if (
      parsedSurface !== undefined &&
      (!Number.isFinite(parsedSurface) || parsedSurface <= 0 || parsedSurface > 100000)
    ) {
      setError('Introduce una superficie válida en m².');
      return;
    }

    const linkedAccount = accounts.find((a) => a.id === clientAccountId);
    const finalGroupKey =
      linkedAccount?.clientGroupKey || property?.clientGroupKey || prefill?.clientGroupKey;
    const finalClientName =
      linkedAccount?.displayName || clientName.trim() || property?.clientName || prefill?.clientName;

    setSaving(true);
    try {
      if (isEditing && property) {
        await updateAdminProperty(property.id, {
          label: label.trim(),
          propertyType,
          status,
          address: address.trim(),
          city: city.trim(),
          province: province.trim(),
          postalCode: postalCode.trim(),
          cadastralRef: cadastralRef.trim(),
          surfaceM2: parsedSurface ?? null,
          clientAccountId: clientAccountId || null,
          clientGroupKey: finalGroupKey || '',
          clientName: finalClientName || '',
          ownerName: ownerName.trim(),
          ownerContact: ownerContact.trim(),
          accessNotes: accessNotes.trim(),
        });
        onSaved({
          id: property.id,
          propertyCode: property.propertyCode,
          label: label.trim(),
          city: city.trim(),
        });
      } else {
        const propertyCode = generateNextPropertyCode(existingProperties);
        const created = await createAdminProperty({
          propertyCode,
          label: label.trim(),
          propertyType,
          status,
          address: address.trim() || undefined,
          city: city.trim(),
          province: province.trim() || undefined,
          postalCode: postalCode.trim() || undefined,
          cadastralRef: cadastralRef.trim() || undefined,
          surfaceM2: parsedSurface,
          clientAccountId: clientAccountId || undefined,
          clientGroupKey: finalGroupKey || undefined,
          clientName: finalClientName || undefined,
          ownerName: ownerName.trim() || undefined,
          ownerContact: ownerContact.trim() || undefined,
          accessNotes: accessNotes.trim() || undefined,
          createdBy: adminEmail || 'admin',
        });
        onSaved({
          id: created.id,
          propertyCode: created.propertyCode,
          label: label.trim(),
          city: city.trim(),
        });
      }
    } catch {
      setError('No se pudo guardar el inmueble.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!property) return;
    setSaving(true);
    try {
      await deleteAdminProperty(property.id);
      onDeleted?.(property.id);
    } catch {
      setError('No se pudo eliminar el inmueble.');
      setSaving(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Editar inmueble' : 'Registrar inmueble'}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Home className="h-5 w-5 text-[#005AA7]" />
            <div>
              <h2 className="text-base font-bold text-[#14263D]">
                {isEditing ? `Editar inmueble · ${property?.propertyCode}` : 'Nuevo inmueble'}
              </h2>
              <p className="text-[11px] text-[#5a6470]">
                Vivienda, piso, local comercial, oficina, nave, edificio o comunidad vinculada a
                múltiples reformas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="cursor-pointer border border-[#14263D]/15 p-1.5 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Nombre / identificador del inmueble *
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ej. Vivienda Colmenar, Piso Alcalá 42 3ºA, Comunidad Sol"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Tipo *</label>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value as PropertyType)}
              className={inputClass}
            >
              {PROPERTY_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {PROPERTY_TYPE_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as PropertyStatus)}
              className={inputClass}
            >
              {PROPERTY_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {PROPERTY_STATUS_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Dirección</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle, número, piso/puerta"
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Localidad *</label>
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Provincia</label>
            <input
              type="text"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Código postal
            </label>
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Superficie (m²)
            </label>
            <input
              type="number"
              min={1}
              max={100000}
              step="0.5"
              value={surfaceM2}
              onChange={(e) => setSurfaceM2(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Referencia catastral (opcional)
            </label>
            <input
              type="text"
              value={cadastralRef}
              onChange={(e) => setCadastralRef(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="sm:col-span-2 space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
              Vinculación cliente / propiedad
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Cuenta gestora / cliente registrado
                </label>
                <select
                  value={clientAccountId}
                  onChange={(e) => handleAccountSelect(e.target.value)}
                  className={inputClass}
                >
                  <option value="">
                    {clientName
                      ? `Sin cuenta formal (${clientName})`
                      : '— Sin vincular a cuenta formal —'}
                  </option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountNumber} · {acc.displayName} ({CLIENT_ACCOUNT_TYPE_LABELS[acc.accountType]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Titular / propietario real (si difiere)
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Ej. en inmobiliaria o comunidad"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Contacto propietario
                </label>
                <input
                  type="text"
                  value={ownerContact}
                  onChange={(e) => setOwnerContact(e.target.value)}
                  placeholder="Teléfono o email"
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Notas de acceso / comunidad / horarios
            </label>
            <textarea
              rows={2}
              value={accessNotes}
              onChange={(e) => setAccessNotes(e.target.value)}
              placeholder="Conserje, llaves en inmobiliaria, normativa de ruidos..."
              className={`${inputClass} resize-y`}
            />
          </div>

          {error && (
            <p className="sm:col-span-2 border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <div>
            {isEditing && onDeleted && (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete()}
                    className="cursor-pointer bg-[#9b1c1c] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Confirmar baja
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D]"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#9b1c1c]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#9b1c1c] hover:bg-[#fef2f2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </button>
              )
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              {isEditing ? 'Guardar inmueble' : 'Registrar inmueble'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
