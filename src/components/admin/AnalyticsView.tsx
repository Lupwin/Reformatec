import { BarChart3, Star, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  getLeadAccruedCommission,
  getLeadTotalQuote,
  type LeadRecord,
  parseCollabPayments,
  sumCollabPayments,
} from '../../services/leadsStore';
import { formatEur, isLeadWon } from './adminUtils';

interface AnalyticsViewProps {
  leads: LeadRecord[];
  collaborators: CollaboratorRecord[];
}

export function AnalyticsView({ leads, collaborators }: AnalyticsViewProps) {
  const [granularity, setGranularity] = useState<'mes' | 'trimestre'>('mes');

  // 1. Conversion funnel
  const funnel = useMemo(() => {
    const total = leads.length;
    const searching = leads.filter(
      (l) => l.status === 'buscando_colaborador' || l.status === 'presupuestado' || isLeadWon(l),
    ).length;
    const quoted = leads.filter(
      (l) => l.status === 'presupuestado' || isLeadWon(l) || (l.quoteAmount || 0) > 0,
    ).length;
    const won = leads.filter((l) => isLeadWon(l)).length;
    const paid = leads.filter(
      (l) => l.commissionStatus === 'cobrada' || l.commissionStatus === 'facturada',
    ).length;
    return [
      { label: 'Solicitudes recibidas', value: total, color: '#14263D' },
      { label: 'En búsqueda / asignadas', value: searching, color: '#1e3a5f' },
      { label: 'Presupuestadas', value: quoted, color: '#005AA7' },
      { label: 'Obras ganadas', value: won, color: '#C69A57' },
      { label: 'Comisión fact./cobrada', value: paid, color: '#15803d' },
    ];
  }, [leads]);

  // 2. Three distinct magnitudes over time (Contracted vs Collab Paid vs Reformatec Net)
  const timelineSeries = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; contracted: number; collabCollected: number; reformatec: number }
    >();

    for (const l of leads) {
      const d = l.createdAt || new Date();
      const y = d.getFullYear();
      const m = d.getMonth();
      const q = Math.floor(m / 3) + 1;
      const key = granularity === 'mes' ? `${y}-${String(m + 1).padStart(2, '0')}` : `${y}-T${q}`;
      const label =
        granularity === 'mes'
          ? new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit' }).format(d)
          : `T${q} ${String(y).slice(-2)}`;

      const row = map.get(key) || { key, label, contracted: 0, collabCollected: 0, reformatec: 0 };
      if (isLeadWon(l)) {
        row.contracted += getLeadTotalQuote(l) || 0;
      }
      const collabPaid = sumCollabPayments(parseCollabPayments(l.collabPaymentsJson));
      row.collabCollected += collabPaid;
      const comm = getLeadAccruedCommission(l);
      row.reformatec += comm - (l.acquisitionCost || 0);
      map.set(key, row);
    }

    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-8);
  }, [leads, granularity]);

  const maxTimelineVal = useMemo(
    () =>
      Math.max(
        1,
        ...timelineSeries.map((r) => Math.max(r.contracted, r.collabCollected, Math.abs(r.reformatec))),
      ),
    [timelineSeries],
  );

  // Totals for 3 magnitudes KPIs
  const totals = useMemo(() => {
    let contracted = 0;
    let collabCollected = 0;
    let grossComm = 0;
    let cac = 0;
    for (const l of leads) {
      if (isLeadWon(l)) contracted += getLeadTotalQuote(l) || 0;
      collabCollected += sumCollabPayments(parseCollabPayments(l.collabPaymentsJson));
      grossComm += getLeadAccruedCommission(l);
      cac += l.acquisitionCost || 0;
    }
    return { contracted, collabCollected, grossComm, cac, net: grossComm - cac };
  }, [leads]);

  // 3. Profitability by channel/source
  const bySource = useMemo(() => {
    const map = new Map<
      string,
      { source: string; count: number; won: number; comm: number; cac: number }
    >();
    for (const l of leads) {
      const src = (l.source || 'Web directa').trim() || 'Web directa';
      const row = map.get(src) || { source: src, count: 0, won: 0, comm: 0, cac: 0 };
      row.count += 1;
      if (isLeadWon(l)) row.won += 1;
      row.comm += getLeadAccruedCommission(l);
      row.cac += l.acquisitionCost || 0;
      map.set(src, row);
    }
    return Array.from(map.values()).sort((a, b) => b.comm - b.cac - (a.comm - a.cac));
  }, [leads]);

  // 4. Ranking by collaborator
  const collabRanking = useMemo(() => {
    return collaborators
      .map((c) => {
        const assigned = leads.filter(
          (l) => l.collaboratorId === c.id || (l.collaboratorName && l.collaboratorName === c.companyName),
        );
        const won = assigned.filter((l) => isLeadWon(l));
        const comm = assigned.reduce((s, l) => s + getLeadAccruedCommission(l), 0);
        const quote = won.reduce((s, l) => s + (getLeadTotalQuote(l) || 0), 0);
        return {
          id: c.id,
          name: c.companyName,
          assigned: assigned.length,
          won: won.length,
          quote,
          comm,
          rating: c.avgRating,
          reviews: c.reviewsCount || 0,
        };
      })
      .filter((r) => r.assigned > 0 || (r.reviews || 0) > 0)
      .sort((a, b) => b.comm - a.comm)
      .slice(0, 12);
  }, [collaborators, leads]);

  // 5. Ranking by zone
  const byZone = useMemo(() => {
    const map = new Map<string, { zone: string; count: number; won: number; quote: number }>();
    for (const l of leads) {
      const z = (l.location || 'Sin zona').trim();
      const row = map.get(z) || { zone: z, count: 0, won: 0, quote: 0 };
      row.count += 1;
      if (isLeadWon(l)) {
        row.won += 1;
        row.quote += getLeadTotalQuote(l) || 0;
      }
      map.set(z, row);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 10);
  }, [leads]);

  const maxFunnel = Math.max(1, funnel[0]?.value || 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#14263D]">
            <BarChart3 className="h-5 w-5 text-[#005AA7]" />
            Analítica ejecutiva y rentabilidad real
          </h2>
          <p className="text-xs text-[#5a6470]">
            Separación estricta entre valor contratado, cobrado por colaborador e ingreso neto
            Reformatec descontando captación (CAC).
          </p>
        </div>
        <div className="flex border border-[#14263D]/20 bg-white">
          <button
            type="button"
            onClick={() => setGranularity('mes')}
            className={`cursor-pointer px-3 py-1.5 text-xs font-semibold ${
              granularity === 'mes' ? 'bg-[#14263D] text-white' : 'text-[#14263D]'
            }`}
          >
            Mensual
          </button>
          <button
            type="button"
            onClick={() => setGranularity('trimestre')}
            className={`cursor-pointer px-3 py-1.5 text-xs font-semibold ${
              granularity === 'trimestre' ? 'bg-[#14263D] text-white' : 'text-[#14263D]'
            }`}
          >
            Trimestral
          </button>
        </div>
      </div>

      {/* 3 separated magnitudes KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            1. Reforma contratada (sin IVA)
          </p>
          <p className="mt-1 text-xl font-bold text-[#14263D] tabular-nums">
            {formatEur(totals.contracted)}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            2. Cobrado por colaboradores
          </p>
          <p className="mt-1 text-xl font-bold text-[#005AA7] tabular-nums">
            {formatEur(totals.collabCollected)}
          </p>
        </div>
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            3. Comisión Reformatec bruta
          </p>
          <p className="mt-1 text-xl font-bold text-[#8a6328] tabular-nums">
            {formatEur(totals.grossComm)}
          </p>
        </div>
        <div className="border border-[#15803d]/25 bg-[#f4fbf6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#15803d]">
            Margen neto (comisión − CAC)
          </p>
          <p className="mt-1 text-xl font-bold text-[#15803d] tabular-nums">
            {formatEur(totals.net)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#15803d]/80 tabular-nums">
            Coste captación: {formatEur(totals.cac)}
          </p>
        </div>
      </div>

      {/* Funnel + 3-magnitude bar chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="border border-[#14263D]/12 bg-white p-5">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-[#14263D]">
            <TrendingUp className="h-4 w-4 text-[#C69A57]" />
            Embudo de conversión
          </h3>
          <div className="space-y-3">
            {funnel.map((step, i) => {
              const pct = Math.round((step.value / maxFunnel) * 100);
              const prevVal = i > 0 ? funnel[i - 1].value : step.value;
              const stepConv = prevVal > 0 ? Math.round((step.value / prevVal) * 100) : 0;
              return (
                <div key={step.label}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#14263D]">{step.label}</span>
                    <span className="tabular-nums text-[#5a6470]">
                      <strong className="text-[#14263D]">{step.value}</strong> ({pct}%
                      {i > 0 ? ` · paso ${stepConv}%` : ''})
                    </span>
                  </div>
                  <div className="h-4 w-full bg-[#F5F6F7]">
                    <div
                      className="h-full transition-all"
                      style={{ width: `${Math.max(step.value > 0 ? 3 : 0, pct)}%`, backgroundColor: step.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="border border-[#14263D]/12 bg-white p-5">
          <h3 className="mb-2 text-sm font-bold text-[#14263D]">
            Evolución de las 3 magnitudes ({granularity})
          </h3>
          <div className="mb-3 flex flex-wrap gap-3 text-[11px] text-[#5a6470]">
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-2.5 bg-[#14263D]" /> Contratado
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-2.5 bg-[#005AA7]" /> Cobrado colab.
            </span>
            <span className="inline-flex items-center gap-1">
              <i className="inline-block h-2.5 w-2.5 bg-[#C69A57]" /> Neto Reformatec
            </span>
          </div>
          {timelineSeries.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#5a6470]">Sin datos suficientes.</p>
          ) : (
            <div className="overflow-x-auto">
              <svg viewBox="0 0 460 190" className="h-48 w-full min-w-[340px]" role="img" aria-label="Evolución de importes">
                <line x1="20" y1="155" x2="450" y2="155" stroke="#d9dfe6" strokeWidth="1" />
                {timelineSeries.map((item, idx) => {
                  const slotW = 420 / timelineSeries.length;
                  const gx = 24 + idx * slotW;
                  const bw = Math.min(12, (slotW - 10) / 3);
                  const h1 = Math.max(2, (item.contracted / maxTimelineVal) * 130);
                  const h2 = Math.max(2, (item.collabCollected / maxTimelineVal) * 130);
                  const h3 = Math.max(2, (Math.max(0, item.reformatec) / maxTimelineVal) * 130);
                  return (
                    <g key={item.key}>
                      <rect x={gx} y={155 - h1} width={bw} height={h1} fill="#14263D">
                        <title>{`${item.label} Contratado: ${formatEur(item.contracted)}`}</title>
                      </rect>
                      <rect x={gx + bw + 2} y={155 - h2} width={bw} height={h2} fill="#005AA7">
                        <title>{`${item.label} Cobrado colab.: ${formatEur(item.collabCollected)}`}</title>
                      </rect>
                      <rect x={gx + (bw + 2) * 2} y={155 - h3} width={bw} height={h3} fill="#C69A57">
                        <title>{`${item.label} Neto Reformatec: ${formatEur(item.reformatec)}`}</title>
                      </rect>
                      <text
                        x={gx + bw * 1.5}
                        y="174"
                        textAnchor="middle"
                        fontSize="9"
                        fill="#5a6470"
                      >
                        {item.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Channel profitability + Collaborator ranking */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="border border-[#14263D]/12 bg-white p-5">
          <h3 className="mb-3 text-sm font-bold text-[#14263D]">Rentabilidad por canal / origen</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#14263D]/12 text-[11px] uppercase text-[#5a6470]">
                <tr>
                  <th className="py-2 pr-2">Canal</th>
                  <th className="py-2 pr-2 text-right">Leads</th>
                  <th className="py-2 pr-2 text-right">Ganadas</th>
                  <th className="py-2 pr-2 text-right">CAC</th>
                  <th className="py-2 text-right">Margen neto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/8">
                {bySource.map((r) => (
                  <tr key={r.source}>
                    <td className="py-2 pr-2 font-semibold text-[#14263D]">{r.source}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.count}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{r.won}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-[#5a6470]">
                      {formatEur(r.cac)}
                    </td>
                    <td className="py-2 text-right font-bold tabular-nums text-[#15803d]">
                      {formatEur(r.comm - r.cac)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-[#14263D]/12 bg-white p-5">
          <h3 className="mb-3 text-sm font-bold text-[#14263D]">Ranking de colaboradores</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#14263D]/12 text-[11px] uppercase text-[#5a6470]">
                <tr>
                  <th className="py-2 pr-2">Empresa</th>
                  <th className="py-2 pr-2 text-right">Obras</th>
                  <th className="py-2 pr-2 text-right">Cierre</th>
                  <th className="py-2 pr-2 text-right">Valoración</th>
                  <th className="py-2 text-right">Comisión</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/8">
                {collabRanking.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#5a6470]">
                      Sin actividad asignada aún.
                    </td>
                  </tr>
                ) : (
                  collabRanking.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-2 font-semibold text-[#14263D]">{r.name}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {r.won}/{r.assigned}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {r.assigned > 0 ? `${Math.round((r.won / r.assigned) * 100)}%` : '—'}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {typeof r.rating === 'number' && r.rating > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#8a6328]">
                            <Star className="h-3 w-3 fill-[#C69A57] text-[#C69A57]" />
                            {r.rating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-[#5a6470]">—</span>
                        )}
                      </td>
                      <td className="py-2 text-right font-bold tabular-nums text-[#14263D]">
                        {formatEur(r.comm)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Zones summary */}
      <div className="border border-[#14263D]/12 bg-white p-5">
        <h3 className="mb-3 text-sm font-bold text-[#14263D]">Actividad por localidad / zona</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {byZone.map((z) => (
            <div key={z.zone} className="border border-[#14263D]/10 bg-[#F5F6F7] p-3 text-xs">
              <p className="truncate font-bold text-[#14263D]">{z.zone}</p>
              <p className="mt-1 text-[#5a6470] tabular-nums">
                {z.count} leads · {z.won} ganadas
              </p>
              <p className="mt-0.5 font-semibold text-[#005AA7] tabular-nums">
                {formatEur(z.quote)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
