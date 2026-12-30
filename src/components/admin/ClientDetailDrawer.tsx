import {
  Building2,
  ChevronRight,
  Edit3,
  Home,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import {
  CLIENT_ACCOUNT_STATUS_LABELS,
  CLIENT_ACCOUNT_TYPE_LABELS,
  CLIENT_ACCOUNT_TYPE_STYLES,
  type ClientAccountRecord,
  isB2BAccountType,
  parseAccountContacts,
} from '../../services/clientAccountsStore';
import {
  getLeadTotalQuote,
  LEAD_STATUS_LABELS,
  type LeadRecord,
} from '../../services/leadsStore';
import {
  PROPERTY_STATUS_LABELS,
  PROPERTY_STATUS_STYLES,
  PROPERTY_TYPE_LABELS,
  type PropertyRecord,
} from '../../services/propertiesStore';
import {
  type CommercialProtectionRecord,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_STYLES,
  CONTRACT_TYPE_SHORT_LABELS,
  type ContractRecord,
  formatDateEsShort,
  getEffectiveProtectionStatus,
  PROTECTION_STATUS_LABELS,
  PROTECTION_STATUS_STYLES,
} from '../../utils/contractTemplates';
import {
  type ClientGroup,
  formatEur,
  formatPhoneForWa,
  formatShortDate,
  isLeadLost,
  isLeadWon,
  LEAD_LOST_STYLE,
  LEAD_STATUS_STYLES,
} from './adminUtils';

interface ClientDetailDrawerProps {
  client: ClientGroup;
  account?: ClientAccountRecord | null;
  properties?: PropertyRecord[];
  contracts?: ContractRecord[];
  protections?: CommercialProtectionRecord[];
  onOpenLead: (lead: LeadRecord) => void;
  onOpenContract?: (contract: ContractRecord) => void;
  onOpenRepeat: (client: ClientGroup) => void;
  onCreateAccount?: (client: ClientGroup) => void;
  onEditAccount?: (account: ClientAccountRecord) => void;
  onAddProperty?: (client: ClientGroup, account?: ClientAccountRecord | null) => void;
  onEditProperty?: (property: PropertyRecord) => void;
  onCreateProjectForProperty?: (property: PropertyRecord, client: ClientGroup) => void;
  onClose: () => void;
}

export function ClientDetailDrawer({
  client,
  account,
  properties = [],
  contracts = [],
  protections = [],
  onOpenLead,
  onOpenContract,
  onOpenRepeat,
  onCreateAccount,
  onEditAccount,
  onAddProperty,
  onEditProperty,
  onCreateProjectForProperty,
  onClose,
}: ClientDetailDrawerProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sortedLeads = useMemo(
    () =>
      [...client.leads].sort(
        (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0),
      ),
    [client.leads],
  );

  const contacts = useMemo(() => parseAccountContacts(account?.contactsJson), [account?.contactsJson]);

  const clientProperties = useMemo(() => {
    const propIdsFromLeads = new Set(client.leads.map((l) => l.propertyId).filter(Boolean));
    return properties.filter(
      (p) =>
        (account && p.clientAccountId === account.id) ||
        (p.clientGroupKey && p.clientGroupKey === client.key) ||
        propIdsFromLeads.has(p.id),
    );
  }, [properties, account, client.key, client.leads]);

  const previousCollaborators = useMemo(() => {
    const map = new Map<string, { name: string; projects: number; won: number }>();
    for (const l of client.leads) {
      const colName = l.collaboratorName?.trim();
      if (!colName) continue;
      const key = colName.toLowerCase();
      const prev = map.get(key) || { name: colName, projects: 0, won: 0 };
      prev.projects += 1;
      if (isLeadWon(l)) prev.won += 1;
      map.set(key, prev);
    }
    return Array.from(map.values()).sort((a, b) => b.won - a.won || b.projects - a.projects);
  }, [client.leads]);

  const propertyLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of clientProperties) map.set(p.id, `${p.propertyCode} · ${p.label}`);
    return map;
  }, [clientProperties]);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Historial de cliente ${client.name}`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-bold text-[#14263D]">
                {account?.displayName || client.name}
              </h2>
              {account ? (
                <span
                  className={`border px-2 py-0.5 text-[10px] font-bold ${CLIENT_ACCOUNT_TYPE_STYLES[account.accountType]}`}
                >
                  {CLIENT_ACCOUNT_TYPE_LABELS[account.accountType]}
                </span>
              ) : (
                <span className="border border-[#14263D]/15 bg-[#F5F6F7] px-2 py-0.5 text-[10px] font-semibold text-[#5a6470]">
                  Particular (sin ficha formal)
                </span>
              )}
              {client.leads.length >= 2 && (
                <span className="border border-[#15803d]/30 bg-[#f4fbf6] px-2 py-0.5 text-[10px] font-bold text-[#15803d]">
                  Recurrente
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#5a6470]">
              {account?.accountNumber ? `${account.accountNumber} · ` : ''}
              {account?.location || client.location} · {client.leads.length}{' '}
              {client.leads.length === 1 ? 'proyecto/solicitud' : 'proyectos/solicitudes'}
              {clientProperties.length > 0
                ? ` · ${clientProperties.length} ${clientProperties.length === 1 ? 'inmueble' : 'inmuebles'}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial cliente"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick contact & account button */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(account?.primaryPhone || client.phone) && (
                <a
                  href={`tel:${account?.primaryPhone || client.phone}`}
                  className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {account?.primaryPhone || client.phone}
                </a>
              )}
              {(account?.primaryEmail || client.email) && (
                <a
                  href={`mailto:${account?.primaryEmail || client.email}`}
                  className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {account?.primaryEmail || client.email}
                </a>
              )}
              {(account?.primaryPhone || client.phone) && (
                <a
                  href={`https://wa.me/${formatPhoneForWa(account?.primaryPhone || client.phone)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-1.5 text-xs font-semibold text-[#15803d]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
            </div>

            {account && onEditAccount ? (
              <button
                type="button"
                onClick={() => onEditAccount(account)}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/30 bg-[#e6f0fa] px-3 py-1.5 text-xs font-semibold text-[#005AA7] hover:bg-[#d8e8f8]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editar cuenta
              </button>
            ) : (
              onCreateAccount && (
                <button
                  type="button"
                  onClick={() => onCreateAccount(client)}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/30 bg-[#e6f0fa] px-3 py-1.5 text-xs font-semibold text-[#005AA7] hover:bg-[#d8e8f8]"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Formalizar cuenta / B2B
                </button>
              )
            )}
          </div>

          {/* Account fiscal & contacts card (when formal account exists) */}
          {account && (
            <section className="space-y-3 border border-[#14263D]/12 bg-[#F5F6F7] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#14263D]">
                  <Building2 className="h-3.5 w-3.5 text-[#005AA7]" />
                  Datos de cuenta {isB2BAccountType(account.accountType) ? 'profesional' : 'particular'}
                </span>
                <span className="border border-[#14263D]/15 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#5a6470]">
                  Estado: {CLIENT_ACCOUNT_STATUS_LABELS[account.status]}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-[10px] uppercase text-[#5a6470]">Razón social / Fiscal</span>
                  <p className="font-semibold text-[#14263D]">{account.legalName || '—'}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-[#5a6470]">CIF / NIF</span>
                  <p className="font-mono font-semibold text-[#14263D]">{account.taxId || '—'}</p>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] uppercase text-[#5a6470]">Dirección facturación</span>
                  <p className="text-[#333333]">{account.billingAddress || '—'}</p>
                </div>
              </div>
              {contacts.length > 0 && (
                <div className="border-t border-[#14263D]/10 pt-2.5">
                  <p className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#14263D]">
                    <Users className="h-3 w-3 text-[#005AA7]" />
                    Personas de contacto ({contacts.length})
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {contacts.map((c) => (
                      <div key={c.id} className="border border-[#14263D]/10 bg-white px-2.5 py-2">
                        <div className="font-semibold text-[#14263D]">{c.name}</div>
                        <div className="text-[10px] font-medium text-[#005AA7]">{c.role}</div>
                        <div className="text-[10px] text-[#5a6470]">
                          {[c.phone, c.email].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {account.notes && (
                <p className="border-t border-[#14263D]/10 pt-2 text-[11px] italic text-[#5a6470]">
                  {account.notes}
                </p>
              )}
            </section>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">
                Presupuestado
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#14263D]">
                {formatEur(client.totalQuoted)}
              </p>
            </div>
            <div className="border border-[#14263D]/20 bg-[#eef2f6] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#14263D]">
                Contratado
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#14263D]">
                {formatEur(client.totalContracted)}
              </p>
              <p className="text-[9px] text-[#5a6470]">+ ampliaciones aprob.</p>
            </div>
            <div className="border border-[#005AA7]/25 bg-[#f4f8fc] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#005AA7]">
                Cobrado colab.
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#005AA7]">
                {formatEur(client.totalCollabCollected)}
              </p>
            </div>
            <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#8a6328]">
                Comisión gen.
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#14263D]">
                {formatEur(client.totalCommissionConfirmed)}
              </p>
              <p className="text-[9px] tabular-nums text-[#8a6328]">
                Dev.: {formatEur(client.totalAccruedCommission)}
              </p>
            </div>
          </div>

          {/* Properties section */}
          <section className="border border-[#14263D]/12">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14263D]">
                <Home className="h-3.5 w-3.5 text-[#005AA7]" />
                Inmuebles registrados ({clientProperties.length})
              </span>
              {onAddProperty && (
                <button
                  type="button"
                  onClick={() => onAddProperty(client, account)}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#e5e9ee]"
                >
                  <Plus className="h-3 w-3" />
                  Nuevo inmueble
                </button>
              )}
            </div>
            {clientProperties.length === 0 ? (
              <p className="px-4 py-3 text-xs text-[#5a6470]">
                Todavía no hay inmuebles diferenciados para este cliente. Crea uno si va a reformar
                varias viviendas, locales o comunidades.
              </p>
            ) : (
              <ul className="divide-y divide-[#14263D]/10">
                {clientProperties.map((prop) => {
                  const pLeads = client.leads.filter((l) => l.propertyId === prop.id);
                  const contracted = pLeads
                    .filter(isLeadWon)
                    .reduce((s, l) => s + (getLeadTotalQuote(l) || 0), 0);
                  return (
                    <li
                      key={prop.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#005AA7]">
                            {prop.propertyCode}
                          </span>
                          <span className="font-semibold text-[#14263D]">{prop.label}</span>
                          <span
                            className={`border px-1.5 py-0.5 text-[9px] font-semibold ${PROPERTY_STATUS_STYLES[prop.status]}`}
                          >
                            {PROPERTY_STATUS_LABELS[prop.status]}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#5a6470]">
                          {PROPERTY_TYPE_LABELS[prop.propertyType]} · {prop.city}
                          {prop.address ? ` (${prop.address})` : ''}
                          {pLeads.length > 0 ? ` · ${pLeads.length} obra(s)` : ''}
                          {contracted > 0 ? ` · ${formatEur(contracted)}` : ''}
                        </p>
                        {prop.ownerName && (
                          <p className="text-[10px] text-[#8a6328]">
                            Propietario: {prop.ownerName}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {onEditProperty && (
                          <button
                            type="button"
                            onClick={() => onEditProperty(prop)}
                            className="cursor-pointer border border-[#14263D]/20 bg-white px-2 py-1 text-[10px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                          >
                            Editar
                          </button>
                        )}
                        {onCreateProjectForProperty && (
                          <button
                            type="button"
                            onClick={() => onCreateProjectForProperty(prop, client)}
                            className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#1e3756]"
                          >
                            <Plus className="h-3 w-3" />
                            Reforma
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Previous collaborators (informational only) */}
          {previousCollaborators.length > 0 && (
            <section className="border border-[#C69A57]/35 bg-[#faf7f1] px-4 py-3 text-xs">
              <p className="font-bold text-[#8a6328]">
                Colaboradores que ya trabajaron con este cliente
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {previousCollaborators.map((pc) => (
                  <span
                    key={pc.name}
                    className="border border-[#C69A57]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D]"
                  >
                    {pc.name}{' '}
                    <span className="font-normal text-[#5a6470]">
                      ({pc.won} gan. / {pc.projects} proy.)
                    </span>
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-[#5a4218]">
                Referencia comercial: asignar el mismo colaborador en un proyecto nuevo requiere su
                propia aceptación, condiciones económicas y documentación contractual.
              </p>
            </section>
          )}

          {/* Projects history */}
          <section className="border border-[#14263D]/12">
            <div className="border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5 text-xs font-bold text-[#14263D]">
              Historial completo de solicitudes y proyectos ({sortedLeads.length})
            </div>
            <ul className="divide-y divide-[#14263D]/10">
              {sortedLeads.map((lead) => {
                const lost = isLeadLost(lead);
                const totalQuote = getLeadTotalQuote(lead);
                const propTag =
                  (lead.propertyId && propertyLabelById.get(lead.propertyId)) || lead.propertyLabel;
                return (
                  <li key={lead.id}>
                    <button
                      type="button"
                      onClick={() => onOpenLead(lead)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#005AA7]">
                            {lead.referenceId}
                          </span>
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                              lost ? LEAD_LOST_STYLE : LEAD_STATUS_STYLES[lead.status]
                            }`}
                          >
                            {lost ? 'Perdida' : LEAD_STATUS_LABELS[lead.status]}
                          </span>
                          {propTag && (
                            <span className="inline-flex items-center gap-1 border border-[#005AA7]/25 bg-[#f4f8fc] px-1.5 py-0.5 text-[10px] font-medium text-[#005AA7]">
                              <Home className="h-2.5 w-2.5" />
                              {propTag}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[#14263D]">
                          {lead.serviceType} · {lead.location}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5a6470]">
                          {formatShortDate(lead.createdAt)}
                          {lead.collaboratorName ? ` · ${lead.collaboratorName}` : ''}
                          {typeof totalQuote === 'number' ? ` · ${formatEur(totalQuote)}` : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Contracts & Commercial Protection */}
          {(() => {
            const leadRefs = new Set(client.leads.map((l) => l.referenceId));
            const clientContracts = contracts.filter(
              (c) =>
                (c.clientGroupKey && c.clientGroupKey === client.key) ||
                (c.leadReference && leadRefs.has(c.leadReference)),
            );
            const clientProtections = protections.filter(
              (p) =>
                (p.clientGroupKey && p.clientGroupKey === client.key) ||
                (p.leadReference && leadRefs.has(p.leadReference)),
            );
            if (clientContracts.length === 0 && clientProtections.length === 0) return null;
            return (
              <section className="space-y-2 border border-[#14263D]/12">
                <div className="border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5 text-xs font-bold text-[#14263D]">
                  Documentos contractuales y protección comercial (
                  {clientContracts.length + clientProtections.length})
                </div>
                <div className="space-y-1.5 px-4 py-3 text-xs">
                  {clientContracts.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onOpenContract?.(c)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 border border-[#14263D]/10 bg-white px-3 py-2 text-left hover:bg-[#F5F6F7]"
                    >
                      <span className="truncate">
                        <strong className="font-mono text-[#005AA7]">{c.contractNumber}</strong> ·{' '}
                        {CONTRACT_TYPE_SHORT_LABELS[c.type]}
                      </span>
                      <span
                        className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-semibold ${CONTRACT_STATUS_STYLES[c.status]}`}
                      >
                        {CONTRACT_STATUS_LABELS[c.status]}
                      </span>
                    </button>
                  ))}
                  {clientProtections.map((p) => {
                    const st = getEffectiveProtectionStatus(p);
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 border border-[#005AA7]/20 bg-[#f4f8fc] px-3 py-2"
                      >
                        <span className="truncate">
                          <strong className="font-mono text-[#005AA7]">{p.protectionNumber}</strong>{' '}
                          · {p.collaboratorName} · hasta {formatDateEsShort(p.endDate)}
                        </span>
                        <span
                          className={`shrink-0 border px-1.5 py-0.5 text-[10px] font-semibold ${PROTECTION_STATUS_STYLES[st]}`}
                        >
                          {PROTECTION_STATUS_LABELS[st]}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })()}
        </div>

        <div className="flex justify-between gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => onOpenRepeat(client)}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva reforma independiente
          </button>
        </div>
      </div>
    </div>
  );
}
