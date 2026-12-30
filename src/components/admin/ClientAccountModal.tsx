import { Building2, Loader2, Plus, Save, Trash2, UserPlus, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import {
  type AccountContact,
  CLIENT_ACCOUNT_STATUS_LABELS,
  CLIENT_ACCOUNT_STATUS_OPTIONS,
  CLIENT_ACCOUNT_TYPE_LABELS,
  CLIENT_ACCOUNT_TYPE_OPTIONS,
  type ClientAccountRecord,
  type ClientAccountStatus,
  type ClientAccountType,
  createAccountContactId,
  createAdminClientAccount,
  deleteAdminClientAccount,
  generateNextAccountNumber,
  parseAccountContacts,
  serializeAccountContacts,
  updateAdminClientAccount,
} from '../../services/clientAccountsStore';

interface ClientAccountModalProps {
  existingAccounts: ClientAccountRecord[];
  account?: ClientAccountRecord | null;
  prefill?: {
    displayName?: string;
    primaryEmail?: string;
    primaryPhone?: string;
    location?: string;
    clientGroupKey?: string;
    accountType?: ClientAccountType;
  };
  adminEmail: string;
  onSaved: (savedAccount: { id: string; accountNumber: string; displayName: string }) => void;
  onDeleted?: (accountId: string) => void;
  onClose: () => void;
}

const CONTACT_ROLE_SUGGESTIONS = [
  'Propietario',
  'Director comercial',
  'Agente inmobiliario',
  'Administrador de fincas',
  'Presidente comunidad',
  'Responsable de mantenimiento',
  'Administración / Facturación',
  'Encargado',
];

export function ClientAccountModal({
  existingAccounts,
  account,
  prefill,
  adminEmail,
  onSaved,
  onDeleted,
  onClose,
}: ClientAccountModalProps) {
  const isEditing = Boolean(account);

  const [accountType, setAccountType] = useState<ClientAccountType>(
    account?.accountType || prefill?.accountType || 'particular',
  );
  const [status, setStatus] = useState<ClientAccountStatus>(account?.status || 'activa');
  const [displayName, setDisplayName] = useState(
    account?.displayName || prefill?.displayName || '',
  );
  const [legalName, setLegalName] = useState(account?.legalName || '');
  const [taxId, setTaxId] = useState(account?.taxId || '');
  const [billingAddress, setBillingAddress] = useState(account?.billingAddress || '');
  const [primaryEmail, setPrimaryEmail] = useState(
    account?.primaryEmail || prefill?.primaryEmail || '',
  );
  const [primaryPhone, setPrimaryPhone] = useState(
    account?.primaryPhone || prefill?.primaryPhone || '',
  );
  const [location, setLocation] = useState(account?.location || prefill?.location || '');
  const [notes, setNotes] = useState(account?.notes || '');
  const [contacts, setContacts] = useState<AccountContact[]>(() => {
    const parsed = parseAccountContacts(account?.contactsJson);
    if (parsed.length > 0) return parsed;
    if (!account && prefill?.displayName) {
      return [
        {
          id: createAccountContactId(),
          name: prefill.displayName,
          role: 'Contacto principal',
          phone: prefill.primaryPhone || undefined,
          email: prefill.primaryEmail || undefined,
        },
      ];
    }
    return [];
  });

  // New contact inline state
  const [newContactName, setNewContactName] = useState('');
  const [newContactRole, setNewContactRole] = useState('Director comercial');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactEmail, setNewContactEmail] = useState('');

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

  const handleAddContact = () => {
    if (!newContactName.trim()) {
      setError('Indica el nombre de la persona de contacto.');
      return;
    }
    setError(null);
    setContacts((prev) => [
      ...prev,
      {
        id: createAccountContactId(),
        name: newContactName.trim(),
        role: newContactRole.trim() || 'Contacto',
        phone: newContactPhone.trim() || undefined,
        email: newContactEmail.trim() || undefined,
      },
    ]);
    setNewContactName('');
    setNewContactPhone('');
    setNewContactEmail('');
  };

  const handleRemoveContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (displayName.trim().length < 2) {
      setError('El nombre de la cuenta o cliente debe tener al menos 2 caracteres.');
      return;
    }
    const cleanEmail = primaryEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Introduce un correo electrónico válido o déjalo vacío.');
      return;
    }

    setSaving(true);
    try {
      const contactsJson = serializeAccountContacts(contacts);
      if (isEditing && account) {
        await updateAdminClientAccount(account.id, {
          accountType,
          status,
          displayName: displayName.trim(),
          legalName: legalName.trim(),
          taxId: taxId.trim(),
          billingAddress: billingAddress.trim(),
          primaryEmail: cleanEmail,
          primaryPhone: primaryPhone.trim(),
          location: location.trim(),
          clientGroupKey: account.clientGroupKey || prefill?.clientGroupKey,
          contactsJson,
          notes: notes.trim(),
        });
        onSaved({
          id: account.id,
          accountNumber: account.accountNumber,
          displayName: displayName.trim(),
        });
      } else {
        const accountNumber = generateNextAccountNumber(existingAccounts);
        const created = await createAdminClientAccount({
          accountNumber,
          accountType,
          status,
          displayName: displayName.trim(),
          legalName: legalName.trim() || undefined,
          taxId: taxId.trim() || undefined,
          billingAddress: billingAddress.trim() || undefined,
          primaryEmail: cleanEmail || undefined,
          primaryPhone: primaryPhone.trim() || undefined,
          location: location.trim() || undefined,
          clientGroupKey: prefill?.clientGroupKey || undefined,
          contactsJson: contactsJson || undefined,
          notes: notes.trim() || undefined,
          createdBy: adminEmail || 'admin',
        });
        onSaved({
          id: created.id,
          accountNumber: created.accountNumber,
          displayName: displayName.trim(),
        });
      }
    } catch {
      setError('No se pudo guardar la cuenta de cliente.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!account) return;
    setSaving(true);
    try {
      await deleteAdminClientAccount(account.id);
      onDeleted?.(account.id);
    } catch {
      setError('No se pudo eliminar la cuenta.');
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
      aria-label={isEditing ? 'Editar cuenta de cliente' : 'Nueva cuenta de cliente o profesional'}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#005AA7]" />
            <div>
              <h2 className="text-base font-bold text-[#14263D]">
                {isEditing
                  ? `Editar cuenta · ${account?.accountNumber}`
                  : 'Nueva cuenta de cliente / profesional'}
              </h2>
              <p className="text-[11px] text-[#5a6470]">
                Admisión de particulares, inmobiliarias, administradores de fincas, comunidades,
                empresas e inversores.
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

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Tipo de cuenta *
              </label>
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as ClientAccountType)}
                className={inputClass}
              >
                {CLIENT_ACCOUNT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {CLIENT_ACCOUNT_TYPE_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ClientAccountStatus)}
                className={inputClass}
              >
                {CLIENT_ACCOUNT_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {CLIENT_ACCOUNT_STATUS_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Nombre visible / comercial *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Inmobiliaria Norte SL, Fincas Serrano, o nombre del particular"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Razón social / nombre fiscal
              </label>
              <input
                type="text"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">CIF / NIF</label>
              <input
                type="text"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                placeholder="B12345678 / 12345678A"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Email principal
              </label>
              <input
                type="email"
                value={primaryEmail}
                onChange={(e) => setPrimaryEmail(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Teléfono principal
              </label>
              <input
                type="text"
                value={primaryPhone}
                onChange={(e) => setPrimaryPhone(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Localidad / zona principal
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Dirección de facturación
              </label>
              <input
                type="text"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          {/* Multi-contacts section */}
          <div className="space-y-2.5 border border-[#14263D]/15 bg-[#F5F6F7] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14263D]">
                <UserPlus className="h-3.5 w-3.5 text-[#005AA7]" />
                Personas de contacto ({contacts.length})
              </span>
              <span className="text-[10px] text-[#5a6470]">
                Propietario, director comercial, agente, mantenimiento, administración...
              </span>
            </div>

            {contacts.length > 0 && (
              <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/10 bg-white">
                {contacts.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#14263D]">{c.name}</span>
                      <span className="ml-2 border border-[#14263D]/15 bg-[#F5F6F7] px-1.5 py-0.5 text-[10px] font-medium text-[#5a6470]">
                        {c.role}
                      </span>
                      <div className="text-[11px] text-[#5a6470]">
                        {[c.phone, c.email].filter(Boolean).join(' · ') || 'Sin teléfono/email'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveContact(c.id)}
                      className="cursor-pointer p-1 text-[#5a6470] hover:text-[#9b1c1c]"
                      aria-label={`Quitar contacto ${c.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                value={newContactName}
                onChange={(e) => setNewContactName(e.target.value)}
                placeholder="Nombre completo"
                className={inputClass}
              />
              <input
                type="text"
                list="account-contact-roles"
                value={newContactRole}
                onChange={(e) => setNewContactRole(e.target.value)}
                placeholder="Rol (ej. Agente inmobiliario)"
                className={inputClass}
              />
              <datalist id="account-contact-roles">
                {CONTACT_ROLE_SUGGESTIONS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
              <input
                type="text"
                value={newContactPhone}
                onChange={(e) => setNewContactPhone(e.target.value)}
                placeholder="Teléfono (opcional)"
                className={inputClass}
              />
              <div className="flex gap-2">
                <input
                  type="email"
                  value={newContactEmail}
                  onChange={(e) => setNewContactEmail(e.target.value)}
                  placeholder="Email (opcional)"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleAddContact}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#14263D]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#e5e9ee]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Notas internas de relación comercial
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Condiciones habituales, volumen estimado de reformas, observaciones de facturación..."
              className={`${inputClass} resize-y`}
            />
          </div>

          {error && (
            <p className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-3 py-2 text-xs font-semibold text-[#9b1c1c]">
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
                  Eliminar ficha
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
              {isEditing ? 'Guardar cambios' : 'Crear cuenta'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
