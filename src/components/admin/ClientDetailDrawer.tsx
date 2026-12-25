import { ChevronRight, Mail, MessageCircle, Phone, Plus, X } from 'lucide-react';
import { useEffect } from 'react';
import { LEAD_STATUS_LABELS, type LeadRecord } from '../../services/leadsStore';
import {
  type ClientGroup,
  formatEur,
  formatPhoneForWa,
  formatShortDate,
  isLeadLost,
  LEAD_LOST_STYLE,
  LEAD_STATUS_STYLES,
} from './adminUtils';

interface ClientDetailDrawerProps {
  client: ClientGroup;
  onOpenLead: (lead: LeadRecord) => void;
  onOpenRepeat: (client: ClientGroup) => void;
  onClose: () => void;
}

export function ClientDetailDrawer({
  client,
  onOpenLead,
  onOpenRepeat,
  onClose,
}: ClientDetailDrawerProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sortedLeads = [...client.leads].sort(
    (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Historial de cliente ${client.name}`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-[#14263D]">{client.name}</h2>
            <p className="text-xs text-[#5a6470]">
              {client.location} · {client.leads.length}{' '}
              {client.leads.length === 1 ? 'solicitud' : 'solicitudes'}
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
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${client.phone}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Phone className="h-3.5 w-3.5" />
              {client.phone}
            </a>
            <a
              href={`mailto:${client.email}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Mail className="h-3.5 w-3.5" />
              {client.email}
            </a>
            <a
              href={`https://wa.me/${formatPhoneForWa(client.phone)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-1.5 text-xs font-semibold text-[#15803d]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </a>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">Reformas</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
                {client.leads.length}
              </p>
            </div>
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#5a6470]">Presupuestado</p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#14263D]">
                {formatEur(client.totalQuoted)}
              </p>
            </div>
            <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-3">
              <p className="text-[10px] font-semibold uppercase text-[#8a6328]">Comisión conf.</p>
              <p className="mt-1 text-base font-bold tabular-nums text-[#14263D]">
                {formatEur(client.totalCommissionConfirmed)}
              </p>
            </div>
          </div>

          <section className="border border-[#14263D]/12">
            <div className="border-b border-[#14263D]/10 bg-[#F5F6F7] px-4 py-2.5 text-xs font-bold text-[#14263D]">
              Historial completo de solicitudes
            </div>
            <ul className="divide-y divide-[#14263D]/10">
              {sortedLeads.map((lead) => {
                const lost = isLeadLost(lead);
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
                        </div>
                        <p className="mt-1 text-xs font-semibold text-[#14263D]">
                          {lead.serviceType} · {lead.location}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5a6470]">
                          {formatShortDate(lead.createdAt)}
                          {lead.collaboratorName ? ` · ${lead.collaboratorName}` : ''}
                          {typeof lead.quoteAmount === 'number'
                            ? ` · ${formatEur(lead.quoteAmount)}`
                            : ''}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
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
            Nueva reforma para este cliente
          </button>
        </div>
      </div>
    </div>
  );
}
