import { Building2, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import type { LeadRecord } from '../../services/leadsStore';
import { formatEur } from './adminUtils';

export interface CollaboratorBillingSummaryRow {
  key: string;
  name: string;
  wonCount: number;
  accrued: number;
  invoiced: number;
  collected: number;
  pendingToInvoice: number;
  legacyCash: number;
  leads: LeadRecord[];
}

interface BillingCollaboratorSummaryProps {
  rows: CollaboratorBillingSummaryRow[];
  periodLabel: string;
  expanded: boolean;
  onToggleExpanded: () => void;
  onOpenLead: (lead: LeadRecord) => void;
}

const INITIAL_VISIBLE_LEADS = 5;

export function BillingCollaboratorSummary({
  rows,
  periodLabel,
  expanded,
  onToggleExpanded,
  onOpenLead,
}: BillingCollaboratorSummaryProps) {
  const [expandedCollabKeys, setExpandedCollabKeys] = useState<Record<string, boolean>>({});

  const toggleCollabLeads = (key: string) => {
    setExpandedCollabKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="border border-[#14263D]/12 bg-white">
      <button
        type="button"
        onClick={onToggleExpanded}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left hover:bg-[#F5F6F7]"
      >
        <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#14263D]">
          <Building2 className="h-4 w-4 text-[#005AA7]" />
          Resumen agrupado por colaborador · {periodLabel} ({rows.length})
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#5a6470] transition-transform ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>
      {expanded && (
        <div className="overflow-x-auto border-t border-[#14263D]/10">
          {rows.length === 0 ? (
            <p className="px-4 py-5 text-xs text-[#5a6470]">
              No hay operaciones por colaborador en {periodLabel}.
            </p>
          ) : (
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-[#14263D]/10 bg-[#F5F6F7] text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                <tr>
                  <th className="px-4 py-2.5">Colaborador</th>
                  <th className="px-4 py-2.5 text-center">Obras</th>
                  <th className="px-4 py-2.5 text-right">Devengada</th>
                  <th className="px-4 py-2.5 text-right">Facturada</th>
                  <th className="px-4 py-2.5 text-right">Cobrada</th>
                  <th className="px-4 py-2.5 text-right">Pend. facturar</th>
                  <th className="px-4 py-2.5 text-right">Histórico s/f</th>
                  <th className="px-4 py-2.5">Proyectos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/10">
                {rows.map((c) => {
                  const isRowExpanded = Boolean(expandedCollabKeys[c.key]);
                  const visibleLeads = isRowExpanded
                    ? c.leads
                    : c.leads.slice(0, INITIAL_VISIBLE_LEADS);
                  const hiddenCount = Math.max(0, c.leads.length - INITIAL_VISIBLE_LEADS);

                  return (
                    <tr key={c.key} className="hover:bg-[#F5F6F7]">
                      <td className="px-4 py-2.5 font-semibold text-[#14263D]">{c.name}</td>
                      <td className="px-4 py-2.5 text-center tabular-nums">{c.wonCount}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#8a6328]">
                        {formatEur(c.accrued)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#005AA7]">
                        {formatEur(c.invoiced)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#15803d]">
                        {formatEur(c.collected)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-[#8a6328]">
                        {formatEur(c.pendingToInvoice)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#9b1c1c]">
                        {c.legacyCash > 0 ? formatEur(c.legacyCash) : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {visibleLeads.map((l) => (
                            <button
                              key={l.id}
                              type="button"
                              onClick={() => onOpenLead(l)}
                              className="cursor-pointer border border-[#14263D]/15 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#005AA7] hover:bg-[#e6f0fa]"
                            >
                              {l.referenceId}
                            </button>
                          ))}
                          {hiddenCount > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleCollabLeads(c.key)}
                              className="cursor-pointer border border-[#005AA7]/25 bg-[#f0f7fd] px-1.5 py-0.5 text-[10px] font-semibold text-[#005AA7] hover:bg-[#e0effc]"
                            >
                              {isRowExpanded ? 'Mostrar menos' : `+${hiddenCount} más`}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
