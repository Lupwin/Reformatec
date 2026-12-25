import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Euro,
} from 'lucide-react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  COMMISSION_STATUS_LABELS,
  getTodayMadridIso,
  type LeadRecord,
} from '../../services/leadsStore';
import {
  formatEur,
  formatShortDate,
  getInsuranceStatus,
  isLeadWon,
  isStaleNewLead,
} from './adminUtils';

interface AgendaViewProps {
  leads: LeadRecord[];
  collaborators: CollaboratorRecord[];
  onOpenLead: (lead: LeadRecord) => void;
  onOpenCollab: (collab: CollaboratorRecord) => void;
}

export function AgendaView({
  leads,
  collaborators,
  onOpenLead,
  onOpenCollab,
}: AgendaViewProps) {
  const todayIso = getTodayMadridIso();

  const staleNewLeads = leads
    .filter((l) => isStaleNewLead(l))
    .sort((a, b) => (a.createdAt?.getTime() || 0) - (b.createdAt?.getTime() || 0));

  const dueLeadFollowUps = leads
    .filter(
      (l) =>
        Boolean(l.nextFollowUpDate) &&
        l.nextFollowUpDate! <= todayIso &&
        l.status !== 'cerrado',
    )
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  const dueCollabFollowUps = collaborators
    .filter(
      (c) =>
        Boolean(c.nextFollowUpDate) &&
        c.nextFollowUpDate! <= todayIso &&
        c.status !== 'descartado',
    )
    .sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

  const pendingCommissions = leads
    .filter(
      (l) =>
        isLeadWon(l) &&
        typeof l.commissionAmount === 'number' &&
        l.commissionAmount > 0 &&
        l.commissionStatus !== 'cobrada',
    )
    .sort((a, b) => (b.commissionAmount || 0) - (a.commissionAmount || 0));

  const insuranceAlerts = collaborators
    .filter((c) => c.status !== 'descartado')
    .map((c) => ({ collab: c, status: getInsuranceStatus(c) }))
    .filter((item) => item.status.state === 'expired' || item.status.state === 'expiring')
    .sort((a, b) => (a.status.daysLeft ?? 0) - (b.status.daysLeft ?? 0));

  const totalPendingCommissionAmount = pendingCommissions.reduce(
    (sum, l) => sum + (l.commissionAmount || 0),
    0,
  );

  const totalTasks =
    staleNewLeads.length +
    dueLeadFollowUps.length +
    dueCollabFollowUps.length +
    pendingCommissions.length +
    insuranceAlerts.length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Nuevas +48h sin gestión
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              staleNewLeads.length > 0 ? 'text-[#9b1c1c]' : 'text-[#14263D]'
            }`}
          >
            {staleNewLeads.length}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Seguimientos clientes hoy
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {dueLeadFollowUps.length}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Seguimientos colaboradores
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {dueCollabFollowUps.length}
          </p>
        </div>
        <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
            Comisiones por facturar/cobrar
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
            {formatEur(totalPendingCommissionAmount)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8a6328]">
            {pendingCommissions.length}{' '}
            {pendingCommissions.length === 1 ? 'obra ganada' : 'obras ganadas'}
          </p>
        </div>
      </div>

      {totalTasks === 0 && (
        <div className="flex flex-col items-center justify-center border border-[#15803d]/25 bg-[#f4fbf6] px-6 py-12 text-center">
          <CheckCircle2 className="h-8 w-8 text-[#15803d]" />
          <p className="mt-3 text-base font-bold text-[#14263D]">Todo al día por hoy</p>
          <p className="mt-1 max-w-md text-xs text-[#5a6470]">
            No hay solicitudes nuevas con más de 48h, seguimientos vencidos ni comisiones pendientes de cobro entre los registros cargados.
          </p>
        </div>
      )}

      {staleNewLeads.length > 0 && (
        <section className="border border-[#9b1c1c]/25 bg-white">
          <div className="flex items-center justify-between border-b border-[#9b1c1c]/15 bg-[#fef2f2] px-5 py-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#9b1c1c]" />
              <h3 className="text-sm font-bold text-[#9b1c1c]">
                Prioridad alta: solicitudes nuevas con más de 48h ({staleNewLeads.length})
              </h3>
            </div>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {staleNewLeads.map((lead) => (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#14263D]">
                        {lead.referenceId}
                      </span>
                      <span className="text-sm font-semibold text-[#14263D]">{lead.name}</span>
                      <span className="text-xs text-[#5a6470]">· {lead.serviceType}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                      {lead.location} · Entró el {formatShortDate(lead.createdAt)} · {lead.phone}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3">
            <CalendarClock className="h-4 w-4 text-[#005AA7]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Seguimientos de clientes ({dueLeadFollowUps.length})
            </h3>
          </div>
          {dueLeadFollowUps.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#5a6470]">
              Sin seguimientos vencidos o programados para hoy ({todayIso}).
            </p>
          ) : (
            <ul className="divide-y divide-[#14263D]/10">
              {dueLeadFollowUps.map((lead) => (
                <li key={lead.id}>
                  <button
                    type="button"
                    onClick={() => onOpenLead(lead)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#005AA7]">
                          {lead.nextFollowUpDate}
                        </span>
                        <span className="text-sm font-semibold text-[#14263D]">{lead.name}</span>
                        {lead.nextFollowUpDate && lead.nextFollowUpDate < todayIso && (
                          <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                            Vencido
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                        {lead.referenceId} · {lead.serviceType} · {lead.location}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#F5F6F7] px-5 py-3">
            <Building2 className="h-4 w-4 text-[#C69A57]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Seguimientos de colaboradores ({dueCollabFollowUps.length})
            </h3>
          </div>
          {dueCollabFollowUps.length === 0 ? (
            <p className="px-5 py-6 text-xs text-[#5a6470]">
              Sin seguimientos de empresas o autónomos pendientes para hoy.
            </p>
          ) : (
            <ul className="divide-y divide-[#14263D]/10">
              {dueCollabFollowUps.map((collab) => (
                <li key={collab.id}>
                  <button
                    type="button"
                    onClick={() => onOpenCollab(collab)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#8a6328]">
                          {collab.nextFollowUpDate}
                        </span>
                        <span className="text-sm font-semibold text-[#14263D]">
                          {collab.companyName}
                        </span>
                        {collab.nextFollowUpDate && collab.nextFollowUpDate < todayIso && (
                          <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                            Vencido
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                        {collab.contactName} · {collab.provinces}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {pendingCommissions.length > 0 && (
        <section className="border border-[#14263D]/12 bg-white">
          <div className="flex items-center gap-2 border-b border-[#14263D]/10 bg-[#faf7f1] px-5 py-3">
            <Euro className="h-4 w-4 text-[#8a6328]" />
            <h3 className="text-sm font-bold text-[#14263D]">
              Comisiones ganadas pendientes de facturar o cobrar ({pendingCommissions.length})
            </h3>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {pendingCommissions.map((lead) => (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => onOpenLead(lead)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#14263D]">
                        {lead.referenceId}
                      </span>
                      <span className="text-sm font-semibold text-[#14263D]">
                        {lead.collaboratorName || 'Sin colaborador asignado'}
                      </span>
                      <span className="border border-[#C69A57]/40 bg-[#faf7f1] px-2 py-0.5 text-[11px] font-semibold text-[#8a6328]">
                        {lead.commissionStatus
                          ? COMMISSION_STATUS_LABELS[lead.commissionStatus]
                          : 'Pendiente'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#5a6470]">
                      Cliente: {lead.name} · {lead.serviceType}
                      {lead.invoiceNumber ? ` · Factura: ${lead.invoiceNumber}` : ' · Sin nº factura'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-bold tabular-nums text-[#14263D]">
                      {formatEur(lead.commissionAmount)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#5a6470]" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {insuranceAlerts.length > 0 && (
        <section className="border border-[#9b1c1c]/25 bg-white">
          <div className="flex items-center gap-2 border-b border-[#9b1c1c]/15 bg-[#fef2f2] px-5 py-3">
            <AlertTriangle className="h-4 w-4 text-[#9b1c1c]" />
            <h3 className="text-sm font-bold text-[#9b1c1c]">
              Seguros de Responsabilidad Civil vencidos o próximos a vencer ({insuranceAlerts.length})
            </h3>
          </div>
          <ul className="divide-y divide-[#14263D]/10">
            {insuranceAlerts.map(({ collab, status }) => (
              <li key={collab.id}>
                <button
                  type="button"
                  onClick={() => onOpenCollab(collab)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-[#F5F6F7]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#14263D]">
                        {collab.companyName}
                      </span>
                      <span
                        className={`border px-2 py-0.5 text-[11px] font-semibold ${
                          status.state === 'expired'
                            ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                            : 'border-[#C69A57]/45 bg-[#faf7f1] text-[#8a6328]'
                        }`}
                      >
                        {status.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#5a6470]">
                      {collab.contactName} · {collab.phone} · Vence: {collab.insuranceExpiryDate}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#5a6470]" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
