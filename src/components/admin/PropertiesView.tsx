import { Building2, Download, Edit3, Home, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  type ClientAccountRecord,
  CLIENT_ACCOUNT_TYPE_LABELS,
} from '../../services/clientAccountsStore';
import { getLeadTotalQuote, type LeadRecord } from '../../services/leadsStore';
import {
  PROPERTY_STATUS_LABELS,
  PROPERTY_STATUS_OPTIONS,
  PROPERTY_STATUS_STYLES,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPE_OPTIONS,
  type PropertyRecord,
  type PropertyStatus,
  type PropertyType,
} from '../../services/propertiesStore';
import { downloadCsv } from '../../utils/csv';
import { formatEur, isLeadWon, slugifyBrandPrefix } from './adminUtils';

interface PropertiesViewProps {
  properties: PropertyRecord[];
  accounts: ClientAccountRecord[];
  leads: LeadRecord[];
  brandName: string;
  onAddProperty: () => void;
  onEditProperty: (property: PropertyRecord) => void;
  onCreateProjectForProperty: (property: PropertyRecord) => void;
  onOpenLead: (lead: LeadRecord) => void;
}

export function PropertiesView({
  properties,
  accounts,
  leads,
  brandName,
  onAddProperty,
  onEditProperty,
  onCreateProjectForProperty,
  onOpenLead,
}: PropertiesViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'todos' | PropertyType>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | PropertyStatus>('todos');

  const accountById = useMemo(() => {
    const map = new Map<string, ClientAccountRecord>();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const leadsByProperty = useMemo(() => {
    const map = new Map<string, LeadRecord[]>();
    for (const l of leads) {
      if (!l.propertyId) continue;
      const list = map.get(l.propertyId) || [];
      list.push(l);
      map.set(l.propertyId, list);
    }
    return map;
  }, [leads]);

  const kpis = useMemo(() => {
    let homes = 0;
    let commercial = 0;
    let buildings = 0;
    for (const p of properties) {
      if (p.propertyType === 'vivienda' || p.propertyType === 'apartamento') homes += 1;
      else if (
        p.propertyType === 'local' ||
        p.propertyType === 'oficina' ||
        p.propertyType === 'nave'
      ) {
        commercial += 1;
      } else if (p.propertyType === 'edificio' || p.propertyType === 'comunidad') buildings += 1;
    }
    return { total: properties.length, homes, commercial, buildings };
  }, [properties]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return properties.filter((p) => {
      if (typeFilter !== 'todos' && p.propertyType !== typeFilter) return false;
      if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
      if (q) {
        const linkedAcc = p.clientAccountId ? accountById.get(p.clientAccountId) : undefined;
        const hay = [
          p.propertyCode,
          p.label,
          p.address || '',
          p.city,
          p.province || '',
          p.cadastralRef || '',
          p.clientName || '',
          linkedAcc?.displayName || '',
          p.ownerName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, typeFilter, statusFilter, search, accountById]);

  const handleExport = () => {
    const headers = [
      'Código',
      'Nombre',
      'Tipo',
      'Dirección',
      'Localidad',
      'Provincia',
      'CP',
      'Superficie m2',
      'Ref catastral',
      'Cuenta gestora',
      'Propietario real',
      'Estado',
      'Proyectos vinculados',
      'Total contratado EUR',
    ];
    const rows = filtered.map((p) => {
      const pLeads = leadsByProperty.get(p.id) || [];
      const contracted = pLeads
        .filter(isLeadWon)
        .reduce((s, l) => s + (getLeadTotalQuote(l) || 0), 0);
      const acc = p.clientAccountId ? accountById.get(p.clientAccountId) : undefined;
      return [
        p.propertyCode,
        p.label,
        PROPERTY_TYPE_LABELS[p.propertyType],
        p.address || '',
        p.city,
        p.province || '',
        p.postalCode || '',
        p.surfaceM2 ?? '',
        p.cadastralRef || '',
        acc?.displayName || p.clientName || '',
        p.ownerName || '',
        PROPERTY_STATUS_LABELS[p.status],
        pLeads.length,
        contracted || '',
      ];
    });
    downloadCsv(
      `${slugifyBrandPrefix(brandName)}-inmuebles-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows,
    );
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border border-[#14263D]/12 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Inmuebles registrados
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">{kpis.total}</p>
        </div>
        <div className="border border-[#005AA7]/25 bg-[#f4f8fc] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#005AA7]">
            Viviendas y apartamentos
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#005AA7]">{kpis.homes}</p>
        </div>
        <div className="border border-[#14263D]/20 bg-[#eef2f6] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#14263D]">
            Locales / oficinas / naves
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">{kpis.commercial}</p>
        </div>
        <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
            Edificios y comunidades
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">{kpis.buildings}</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white p-4">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5a6470]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar código, dirección, ciudad, cuenta, propietario..."
              className="w-full border border-[#14263D]/20 py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'todos' | PropertyType)}
            className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
          >
            <option value="todos">Tipo: todos</option>
            {PROPERTY_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {PROPERTY_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'todos' | PropertyStatus)}
            className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
          >
            <option value="todos">Estado: todos</option>
            {PROPERTY_STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {PROPERTY_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={filtered.length === 0}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={onAddProperty}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo inmueble
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
            <tr>
              <th className="px-4 py-3">Código / Inmueble</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Ubicación</th>
              <th className="px-4 py-3">Cuenta / Propietario</th>
              <th className="px-4 py-3 text-center">Proyectos</th>
              <th className="px-4 py-3 text-right">Contratado</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#14263D]/10">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-[#5a6470]">
                  <Home className="mx-auto mb-2 h-6 w-6 text-[#94a0ad]" />
                  No hay inmuebles registrados todavía. Puedes añadir viviendas, locales o
                  comunidades aquí o directamente desde la ficha de un cliente o solicitud.
                </td>
              </tr>
            ) : (
              filtered.map((prop) => {
                const linkedAcc = prop.clientAccountId
                  ? accountById.get(prop.clientAccountId)
                  : undefined;
                const propLeads = leadsByProperty.get(prop.id) || [];
                const contractedTotal = propLeads
                  .filter(isLeadWon)
                  .reduce((s, l) => s + (getLeadTotalQuote(l) || 0), 0);
                return (
                  <tr key={prop.id} className="transition-colors hover:bg-[#F5F6F7]">
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px] font-bold text-[#005AA7]">
                        {prop.propertyCode}
                      </div>
                      <div className="font-semibold text-[#14263D]">{prop.label}</div>
                      {typeof prop.surfaceM2 === 'number' && (
                        <div className="text-[11px] text-[#5a6470]">{prop.surfaceM2} m²</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#333333]">
                      {PROPERTY_TYPE_LABELS[prop.propertyType]}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#14263D]">{prop.city}</div>
                      <div className="text-[11px] text-[#5a6470]">
                        {prop.address || prop.province || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {linkedAcc ? (
                        <div>
                          <div className="inline-flex items-center gap-1 font-semibold text-[#14263D]">
                            <Building2 className="h-3 w-3 text-[#005AA7]" />
                            {linkedAcc.displayName}
                          </div>
                          <div className="text-[10px] text-[#5a6470]">
                            {CLIENT_ACCOUNT_TYPE_LABELS[linkedAcc.accountType]}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[#333333]">{prop.clientName || '—'}</div>
                      )}
                      {prop.ownerName && (
                        <div className="text-[10px] text-[#8a6328]">
                          Prop.: {prop.ownerName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {propLeads.length === 0 ? (
                        <span className="text-[#94a0ad]">0</span>
                      ) : (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-bold tabular-nums text-[#14263D]">
                            {propLeads.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenLead(propLeads[0])}
                            className="cursor-pointer font-mono text-[10px] text-[#005AA7] hover:underline"
                          >
                            Ver {propLeads[0].referenceId}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                      {contractedTotal > 0 ? formatEur(contractedTotal) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${PROPERTY_STATUS_STYLES[prop.status]}`}
                      >
                        {PROPERTY_STATUS_LABELS[prop.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditProperty(prop)}
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onCreateProjectForProperty(prop)}
                          className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                        >
                          <Plus className="h-3 w-3" />
                          Reforma
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
