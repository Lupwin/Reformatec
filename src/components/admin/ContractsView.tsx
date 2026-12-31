import {
  AlertTriangle,
  Copy,
  Download,
  Edit3,
  FileText,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  deleteAdminContractTemplate,
  saveAdminContractTemplate,
  seedDefaultContractTemplates,
} from '../../services/contractsStore';
import { getTodayMadridIso, type LeadRecord } from '../../services/leadsStore';
import { downloadContractPdf } from '../../utils/contractPdf';
import {
  type CommercialProtectionRecord,
  CONTRACT_LOGO_URL,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_OPTIONS,
  CONTRACT_STATUS_STYLES,
  CONTRACT_TYPE_LABELS,
  CONTRACT_TYPE_OPTIONS,
  CONTRACT_TYPE_SHORT_LABELS,
  type ContractRecord,
  type ContractStatus,
  type ContractTemplateRecord,
  type ContractType,
  daysUntilIso,
  DEFAULT_TEMPLATES_SEED,
  formatDateEsShort,
  getEffectiveContractExpiryState,
  getEffectiveProtectionStatus,
  PROTECTION_STATUS_LABELS,
  PROTECTION_STATUS_STYLES,
} from '../../utils/contractTemplates';
import { useSiteConfig } from '../SiteConfigProvider';
import { CommercialProtectionModal } from './CommercialProtectionModal';
import { ContractTemplateEditorModal } from './ContractTemplateEditorModal';

interface ContractsViewProps {
  contracts: ContractRecord[];
  templates: ContractTemplateRecord[];
  protections: CommercialProtectionRecord[];
  collaborators: CollaboratorRecord[];
  leads: LeadRecord[];
  loading: boolean;
  adminEmail: string;
  onReload: () => Promise<void>;
  onOpenGenerator: (opts?: {
    type?: ContractType;
    collaboratorId?: string;
    leadId?: string;
  }) => void;
  onOpenContract: (contract: ContractRecord) => void;
  onToast: (msg: string) => void;
}

type ContractsSubTab = 'expedientes' | 'protecciones' | 'plantillas';

export function ContractsView({
  contracts,
  templates,
  protections,
  collaborators,
  leads,
  loading,
  adminEmail,
  onReload,
  onOpenGenerator,
  onOpenContract,
  onToast,
}: ContractsViewProps) {
  const { config: siteConfig } = useSiteConfig();
  const todayIso = useMemo(() => getTodayMadridIso(), []);

  const [subTab, setSubTab] = useState<ContractsSubTab>('expedientes');
  const [kpiFilter, setKpiFilter] = useState<
    'todos' | 'activos' | 'pendientes_firma' | 'por_vencer' | 'vencidos'
  >('todos');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'todos' | ContractType>('todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | ContractStatus>('todos');
  const [collabFilter, setCollabFilter] = useState('todos');

  const [protSearch, setProtSearch] = useState('');
  const [protFilter, setProtFilter] = useState<'todos' | 'activas_todas' | 'activa' | 'proxima_vencer' | 'vencida' | 'excluida_preexistente' | 'incidencia'>('todos');

  const [editingTemplate, setEditingTemplate] = useState<{
    template: ContractTemplateRecord | null;
    clone?: boolean;
  } | null>(null);
  const [editingProtection, setEditingProtection] = useState<{
    open: boolean;
    record: CommercialProtectionRecord | null;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // KPI metrics
  const kpis = useMemo(() => {
    let active = 0;
    let pendingSig = 0;
    let expiringSoon = 0;
    let expired = 0;
    let renewalsPending = 0;

    for (const c of contracts) {
      if (c.status === 'activo' || c.status === 'firmado_total' || c.status === 'renovado') {
        active += 1;
      }
      if (
        c.status === 'enviado' ||
        c.status === 'pendiente_firma' ||
        c.status === 'firmado_parcial'
      ) {
        pendingSig += 1;
      }
      const exp = getEffectiveContractExpiryState(c, todayIso);
      if (exp === 'expiring' || c.status === 'proximo_vencer') {
        expiringSoon += 1;
        if (c.autoRenew) renewalsPending += 1;
      } else if (exp === 'expired' || c.status === 'vencido') {
        expired += 1;
        if (c.autoRenew) renewalsPending += 1;
      }
    }

    let activeProtections = 0;
    let expiringProtections = 0;
    for (const p of protections) {
      const st = getEffectiveProtectionStatus(p, todayIso);
      if (st === 'activa') activeProtections += 1;
      if (st === 'proxima_vencer') {
        activeProtections += 1;
        expiringProtections += 1;
      }
    }

    return {
      total: contracts.length,
      active,
      pendingSig,
      expiringSoon,
      expired,
      renewalsPending,
      activeProtections,
      expiringProtections,
    };
  }, [contracts, protections, todayIso]);

  const filteredContracts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contracts.filter((c) => {
      if (kpiFilter !== 'todos') {
        const exp = getEffectiveContractExpiryState(c, todayIso);
        const isExpiring = exp === 'expiring' || c.status === 'proximo_vencer';
        const isExpired = !isExpiring && (exp === 'expired' || c.status === 'vencido');
        if (
          kpiFilter === 'activos' &&
          !(c.status === 'activo' || c.status === 'firmado_total' || c.status === 'renovado')
        ) {
          return false;
        }
        if (
          kpiFilter === 'pendientes_firma' &&
          !(
            c.status === 'enviado' ||
            c.status === 'pendiente_firma' ||
            c.status === 'firmado_parcial'
          )
        ) {
          return false;
        }
        if (kpiFilter === 'por_vencer' && !isExpiring) return false;
        if (kpiFilter === 'vencidos' && !isExpired) return false;
      }
      if (typeFilter !== 'todos' && c.type !== typeFilter) return false;
      if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
      if (collabFilter !== 'todos' && c.collaboratorId !== collabFilter) return false;
      if (!q) return true;
      return (
        c.contractNumber.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.collaboratorName || '').toLowerCase().includes(q) ||
        (c.clientName || '').toLowerCase().includes(q) ||
        (c.leadReference || '').toLowerCase().includes(q)
      );
    });
  }, [contracts, kpiFilter, typeFilter, statusFilter, collabFilter, search, todayIso]);

  const filteredProtections = useMemo(() => {
    const q = protSearch.trim().toLowerCase();
    return protections.filter((p) => {
      const st = getEffectiveProtectionStatus(p, todayIso);
      if (protFilter === 'activas_todas') {
        if (st !== 'activa' && st !== 'proxima_vencer') return false;
      } else if (protFilter !== 'todos' && st !== protFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.protectionNumber.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.collaboratorName.toLowerCase().includes(q) ||
        (p.leadReference || '').toLowerCase().includes(q) ||
        p.zoneOrProperty.toLowerCase().includes(q)
      );
    });
  }, [protections, protFilter, protSearch, todayIso]);

  const handleSeedTemplates = async () => {
    setSeeding(true);
    try {
      const count = await seedDefaultContractTemplates();
      await onReload();
      onToast(
        count > 0
          ? `Se cargaron ${count} plantillas base (pendientes de revisión jurídica).`
          : 'Las 4 plantillas base ya están registradas.',
      );
    } catch {
      onToast('No se pudieron inicializar las plantillas.');
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleTemplateActive = async (tpl: ContractTemplateRecord) => {
    try {
      await saveAdminContractTemplate(
        {
          code: tpl.code,
          name: tpl.name,
          type: tpl.type,
          version: tpl.version,
          active: !tpl.active,
          requiresLegalReview: tpl.requiresLegalReview,
          legalWarning: tpl.legalWarning,
          body: tpl.body,
          optionalClauses: tpl.optionalClauses,
          changeLog: tpl.changeLog,
        },
        tpl.id,
      );
      await onReload();
      onToast(`Plantilla ${tpl.code} ${!tpl.active ? 'activada' : 'desactivada'}.`);
    } catch {
      onToast('No se pudo actualizar la plantilla.');
    }
  };

  const handleDeleteTemplate = async (tpl: ContractTemplateRecord) => {
    try {
      await deleteAdminContractTemplate(tpl.id);
      await onReload();
      onToast(`Plantilla ${tpl.code} eliminada.`);
    } catch {
      onToast('No se pudo eliminar la plantilla.');
    }
  };

  const handleUpgradeMarcoTemplate = async (tpl: ContractTemplateRecord) => {
    const seed = DEFAULT_TEMPLATES_SEED.find((s) => s.type === 'contrato_marco');
    if (!seed) return;
    setSeeding(true);
    try {
      await saveAdminContractTemplate(
        {
          code: tpl.code,
          name: tpl.name,
          type: tpl.type,
          version: tpl.version === '1.0' ? '1.1' : tpl.version,
          active: tpl.active,
          requiresLegalReview: tpl.requiresLegalReview,
          legalWarning: tpl.legalWarning,
          body: seed.body,
          optionalClauses: tpl.optionalClauses,
          changeLog:
            'Actualizada sección 7 para mostrar la escala completa de tramos ({{tabla_comisiones}}).',
        },
        tpl.id,
      );
      await onReload();
      onToast(`Plantilla ${tpl.code} actualizada con la tabla completa de comisiones.`);
    } catch {
      onToast('No se pudo actualizar la plantilla.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Legal caution header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border border-[#C69A57]/45 bg-[#faf7f1] p-4 text-xs text-[#5a4218]">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6328]" />
          <div>
            <p className="font-bold text-[#14263D]">
              Gestión de contratos y protección comercial de clientes (12 meses)
            </p>
            <p className="mt-0.5 leading-relaxed">
              Plantillas preparadas para el modelo de intermediación híbrida (fijo + %) de{' '}
              {siteConfig.brandName}. Se recomienda su revisión periódica por un abogado mercantil o
              de consumo en España.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditingProtection({ open: true, record: null })}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/35 bg-white px-3.5 py-2 text-xs font-semibold text-[#005AA7] hover:bg-[#f4f8fc]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Nueva protección 12m
          </button>
          <button
            type="button"
            onClick={() => onOpenGenerator()}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
          >
            <Plus className="h-3.5 w-3.5" />
            Generar documento
          </button>
        </div>
      </div>

      {/* KPI Cards (interactive filters) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => {
            setSubTab('expedientes');
            setKpiFilter('todos');
            setTypeFilter('todos');
            setStatusFilter('todos');
            setCollabFilter('todos');
            setSearch('');
          }}
          className={`cursor-pointer border bg-white p-3.5 text-left transition-shadow ${
            subTab === 'expedientes' && kpiFilter === 'todos'
              ? 'border-[#14263D] ring-2 ring-[#14263D]/25'
              : 'border-[#14263D]/12 hover:border-[#14263D]/35'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
            Total contratos
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">{kpis.total}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('expedientes');
            setKpiFilter((prev) => (prev === 'activos' && subTab === 'expedientes' ? 'todos' : 'activos'));
            setStatusFilter('todos');
          }}
          className={`cursor-pointer border bg-[#f4fbf6] p-3.5 text-left transition-shadow ${
            subTab === 'expedientes' && kpiFilter === 'activos'
              ? 'border-[#15803d] ring-2 ring-[#15803d]/30'
              : 'border-[#15803d]/25 hover:border-[#15803d]/60'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#15803d]">
            Activos / firmados
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#15803d]">{kpis.active}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('expedientes');
            setKpiFilter((prev) =>
              prev === 'pendientes_firma' && subTab === 'expedientes' ? 'todos' : 'pendientes_firma',
            );
            setStatusFilter('todos');
          }}
          className={`cursor-pointer border bg-[#faf7f1] p-3.5 text-left transition-shadow ${
            subTab === 'expedientes' && kpiFilter === 'pendientes_firma'
              ? 'border-[#8a6328] ring-2 ring-[#C69A57]/45'
              : 'border-[#C69A57]/40 hover:border-[#8a6328]/70'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a6328]">
            Pendientes de firma
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#8a6328]">{kpis.pendingSig}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('expedientes');
            setKpiFilter((prev) =>
              prev === 'por_vencer' && subTab === 'expedientes' ? 'todos' : 'por_vencer',
            );
            setStatusFilter('todos');
          }}
          className={`cursor-pointer border bg-[#fff7e6] p-3.5 text-left transition-shadow ${
            subTab === 'expedientes' && kpiFilter === 'por_vencer'
              ? 'border-[#8a6328] ring-2 ring-[#C69A57]/55'
              : 'border-[#C69A57]/50 hover:border-[#8a6328]/70'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a6328]">
            Próx. a vencer (≤30d)
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#8a6328]">{kpis.expiringSoon}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('expedientes');
            setKpiFilter((prev) =>
              prev === 'vencidos' && subTab === 'expedientes' ? 'todos' : 'vencidos',
            );
            setStatusFilter('todos');
          }}
          className={`cursor-pointer border p-3.5 text-left transition-shadow ${
            kpis.expired > 0 ? 'bg-[#fef2f2]' : 'bg-white'
          } ${
            subTab === 'expedientes' && kpiFilter === 'vencidos'
              ? 'border-[#9b1c1c] ring-2 ring-[#9b1c1c]/30'
              : kpis.expired > 0
                ? 'border-[#9b1c1c]/35 hover:border-[#9b1c1c]/70'
                : 'border-[#14263D]/12 hover:border-[#14263D]/35'
          }`}
        >
          <p
            className={`text-[10px] font-semibold uppercase tracking-wide ${
              kpis.expired > 0 ? 'text-[#9b1c1c]' : 'text-[#5a6470]'
            }`}
          >
            Vencidos / renov.
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              kpis.expired > 0 ? 'text-[#9b1c1c]' : 'text-[#14263D]'
            }`}
          >
            {kpis.expired}
            <span className="ml-1.5 text-xs font-semibold text-[#5a6470]">
              ({kpis.renewalsPending} ren.)
            </span>
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('protecciones');
            setProtFilter((prev) =>
              prev === 'activas_todas' && subTab === 'protecciones' ? 'todos' : 'activas_todas',
            );
          }}
          className={`cursor-pointer border bg-[#f4f8fc] p-3.5 text-left transition-shadow ${
            subTab === 'protecciones' && protFilter === 'activas_todas'
              ? 'border-[#005AA7] ring-2 ring-[#005AA7]/30'
              : 'border-[#005AA7]/30 hover:border-[#005AA7]/70'
          }`}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-[#005AA7]">
            Protecciones 12m
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[#005AA7]">
            {kpis.activeProtections}
          </p>
          {kpis.expiringProtections > 0 && (
            <p className="text-[10px] font-semibold text-[#8a6328]">
              {kpis.expiringProtections} por vencer
            </p>
          )}
        </button>
      </div>

      {subTab === 'expedientes' && kpiFilter !== 'todos' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[#005AA7]/25 bg-[#f4f8fc] px-3.5 py-2 text-xs text-[#14263D]">
          <span>
            Mostrando filtro:{' '}
            <strong>
              {kpiFilter === 'activos'
                ? 'Activos / firmados'
                : kpiFilter === 'pendientes_firma'
                  ? 'Pendientes de firma'
                  : kpiFilter === 'por_vencer'
                    ? 'Próximos a vencer (≤30d)'
                    : 'Vencidos / renovación'}
            </strong>{' '}
            ({filteredContracts.length})
          </span>
          <button
            type="button"
            onClick={() => setKpiFilter('todos')}
            className="cursor-pointer font-semibold text-[#005AA7] hover:underline"
          >
            Mostrar todos
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#14263D]/12">
        {(
          [
            { id: 'expedientes', label: `Expedientes y contratos (${contracts.length})` },
            { id: 'protecciones', label: `Protección comercial 12m (${protections.length})` },
            { id: 'plantillas', label: `Plantillas (${templates.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`cursor-pointer border-b-2 px-4 py-2.5 text-xs font-bold transition-colors ${
              subTab === tab.id
                ? 'border-[#14263D] bg-white text-[#14263D]'
                : 'border-transparent text-[#5a6470] hover:text-[#14263D]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 border border-[#14263D]/12 bg-white py-12 text-xs text-[#5a6470]">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando gestión documental...
        </div>
      ) : subTab === 'expedientes' ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="grid grid-cols-1 gap-2 border border-[#14263D]/12 bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5a6470]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar CT-, RF-, cliente, colab..."
                className="w-full border border-[#14263D]/20 bg-white py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="border border-[#14263D]/20 bg-white px-3 py-2 text-xs focus:border-[#005AA7] focus:outline-none"
            >
              <option value="todos">Todos los tipos</option>
              {CONTRACT_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {CONTRACT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="border border-[#14263D]/20 bg-white px-3 py-2 text-xs focus:border-[#005AA7] focus:outline-none"
            >
              <option value="todos">Todos los estados</option>
              {CONTRACT_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {CONTRACT_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
            <select
              value={collabFilter}
              onChange={(e) => setCollabFilter(e.target.value)}
              className="border border-[#14263D]/20 bg-white px-3 py-2 text-xs focus:border-[#005AA7] focus:outline-none"
            >
              <option value="todos">Todos los colaboradores</option>
              {collaborators.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                <tr>
                  <th className="px-4 py-3">Referencia</th>
                  <th className="px-4 py-3">Tipo / Documento</th>
                  <th className="px-4 py-3">Colaborador / Cliente</th>
                  <th className="px-4 py-3">Proyecto</th>
                  <th className="px-4 py-3">Vigencia</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/10">
                {filteredContracts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#5a6470]">
                      <FileText className="mx-auto mb-2 h-6 w-6 text-[#5a6470]/60" />
                      No hay documentos que coincidan con los filtros. Pulsa{' '}
                      <strong>Generar documento</strong> para crear tu primer contrato marco o
                      acuerdo por proyecto.
                    </td>
                  </tr>
                ) : (
                  filteredContracts.map((c) => {
                    const exp = getEffectiveContractExpiryState(c, todayIso);
                    return (
                      <tr
                        key={c.id}
                        onClick={() => onOpenContract(c)}
                        className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#005AA7]">
                          <div>{c.contractNumber}</div>
                          <div className="text-[10px] font-normal text-[#5a6470]">
                            v{c.templateVersion}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#14263D]">{c.title}</div>
                          <div className="text-[11px] text-[#5a6470]">
                            {CONTRACT_TYPE_SHORT_LABELS[c.type]} · {formatDateEsShort(c.issueDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#14263D]">
                            {c.collaboratorName || '—'}
                          </div>
                          {c.clientName && (
                            <div className="text-[11px] text-[#5a6470]">{c.clientName}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-[#14263D]">
                          {c.leadReference || '—'}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[11px]">
                          {c.validUntil ? (
                            <span
                              className={
                                exp === 'expired'
                                  ? 'font-bold text-[#9b1c1c]'
                                  : exp === 'expiring'
                                    ? 'font-bold text-[#8a6328]'
                                    : 'text-[#333333]'
                              }
                            >
                              {formatDateEsShort(c.validUntil)}
                            </span>
                          ) : (
                            <span className="text-[#5a6470]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${CONTRACT_STATUS_STYLES[c.status]}`}
                          >
                            {CONTRACT_STATUS_LABELS[c.status]}
                          </span>
                        </td>
                        <td
                          className="px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void downloadContractPdf(c, siteConfig.brandName, CONTRACT_LOGO_URL)
                            }
                            title="Descargar PDF"
                            className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#eef2f6]"
                          >
                            <Download className="h-3 w-3" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'protecciones' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#5a6470]" />
                <input
                  type="text"
                  value={protSearch}
                  onChange={(e) => setProtSearch(e.target.value)}
                  placeholder="Buscar PR-, cliente, colab., zona..."
                  className="w-64 border border-[#14263D]/20 bg-white py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
                />
              </div>
              <select
                value={protFilter}
                onChange={(e) => setProtFilter(e.target.value as typeof protFilter)}
                className="border border-[#14263D]/20 bg-white px-3 py-2 text-xs focus:border-[#005AA7] focus:outline-none"
              >
                <option value="todos">Todos los estados</option>
                <option value="activas_todas">Activas y próx. a vencer</option>
                <option value="activa">Activa</option>
                <option value="proxima_vencer">Próxima a vencer (≤30d)</option>
                <option value="vencida">Vencida</option>
                <option value="excluida_preexistente">Excluida (preexistente)</option>
                <option value="incidencia">Con incidencia</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setEditingProtection({ open: true, record: null })}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#005AA7] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#00488a]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar cliente presentado
            </button>
          </div>

          <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                <tr>
                  <th className="px-4 py-3">Expediente</th>
                  <th className="px-4 py-3">Cliente presentado</th>
                  <th className="px-4 py-3">Colaborador</th>
                  <th className="px-4 py-3">1.ª presentación</th>
                  <th className="px-4 py-3">Fin protección (12m)</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#14263D]/10">
                {filteredProtections.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#5a6470]">
                      <ShieldCheck className="mx-auto mb-2 h-6 w-6 text-[#5a6470]/60" />
                      No hay registros de protección comercial de clientes todavía. Registra cada
                      presentación relevante para blindar tu intermediación durante 12 meses.
                    </td>
                  </tr>
                ) : (
                  filteredProtections.map((p) => {
                    const st = getEffectiveProtectionStatus(p, todayIso);
                    const days = daysUntilIso(p.endDate, todayIso);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setEditingProtection({ open: true, record: p })}
                        className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#005AA7]">
                          <div>{p.protectionNumber}</div>
                          {p.leadReference && (
                            <div className="text-[10px] font-normal text-[#5a6470]">
                              {p.leadReference}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#14263D]">
                            {p.clientName}
                            {p.scopeType === 'b2b_cuenta' && (
                              <span className="ml-1.5 border border-[#005AA7]/30 bg-[#f4f8fc] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#005AA7]">
                                B2B
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#5a6470]">
                            {p.zoneOrProperty} · {p.serviceSpecialty}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-[#14263D]">
                          {p.collaboratorName}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-[#333333]">
                          {formatDateEsShort(p.presentationDate)}
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <div className="font-semibold text-[#14263D]">
                            {formatDateEsShort(p.endDate)}
                          </div>
                          {days !== null && st !== 'excluida_preexistente' && (
                            <div
                              className={`text-[10px] font-semibold ${
                                days < 0
                                  ? 'text-[#9b1c1c]'
                                  : days <= 30
                                    ? 'text-[#8a6328]'
                                    : 'text-[#15803d]'
                              }`}
                            >
                              {days < 0 ? `Venció hace ${Math.abs(days)}d` : `${days}d restantes`}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block border px-2 py-0.5 text-[10px] font-semibold ${PROTECTION_STATUS_STYLES[st]}`}
                          >
                            {PROTECTION_STATUS_LABELS[st]}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white p-3.5">
            <p className="text-xs text-[#5a6470]">
              Gestiona versiones, cláusulas opcionales y estado de cada plantilla. Editar una
              plantilla nunca modifica contratos ya generados o firmados.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedTemplates()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-xs font-semibold text-[#8a6328] hover:bg-[#f2e8d4] disabled:opacity-60"
              >
                {seeding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Cargar 4 plantillas base
              </button>
              <button
                type="button"
                onClick={() => setEditingTemplate({ template: null })}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
              >
                <Plus className="h-3.5 w-3.5" />
                Nueva plantilla
              </button>
            </div>
          </div>

          {templates.length === 0 ? (
            <div className="border border-dashed border-[#14263D]/25 bg-white px-6 py-10 text-center text-xs text-[#5a6470]">
              No hay plantillas guardadas todavía en Firestore (el generador usa igualmente las 4
              plantillas base). Pulsa <strong>Cargar 4 plantillas base</strong> para personalizarlas
              y versionarlas.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between gap-3 border border-[#14263D]/12 bg-white p-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#005AA7]">
                        {tpl.code} · v{tpl.version}
                      </span>
                      <span
                        className={`border px-2 py-0.5 text-[10px] font-semibold ${
                          tpl.active
                            ? 'border-[#15803d]/35 bg-[#f4fbf6] text-[#15803d]'
                            : 'border-[#14263D]/20 bg-[#F5F6F7] text-[#5a6470]'
                        }`}
                      >
                        {tpl.active ? 'Activa' : 'Inactiva'}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[#14263D]">{tpl.name}</h4>
                    <p className="text-[11px] text-[#5a6470]">
                      {CONTRACT_TYPE_LABELS[tpl.type]} · {tpl.optionalClauses.length} cláusulas
                      opcionales
                    </p>
                    {tpl.requiresLegalReview && (
                      <p className="text-[10px] font-semibold text-[#8a6328]">
                        ⚠ Marcada como pendiente de revisión jurídica
                      </p>
                    )}
                    {tpl.changeLog && (
                      <p className="text-[11px] text-[#5a6470]">Cambios: {tpl.changeLog}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#14263D]/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setEditingTemplate({ template: tpl, clone: false })}
                      className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                    >
                      <Edit3 className="h-3 w-3" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTemplate({ template: tpl, clone: true })}
                      className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#f4f8fc]"
                    >
                      <Copy className="h-3 w-3" />
                      Clonar
                    </button>
                    {tpl.type === 'contrato_marco' &&
                      !tpl.body.includes('{{tabla_comisiones}}') && (
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={() => void handleUpgradeMarcoTemplate(tpl)}
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#C69A57]/60 bg-[#faf7f1] px-2.5 py-1 text-[11px] font-semibold text-[#8a6328] hover:bg-[#f2e8d4] disabled:opacity-60"
                        >
                          <Sparkles className="h-3 w-3" />
                          Usar tabla tramos
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => void handleToggleTemplateActive(tpl)}
                      className="cursor-pointer border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1 text-[11px] font-semibold text-[#5a6470] hover:text-[#14263D]"
                    >
                      {tpl.active ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTemplate(tpl)}
                      aria-label={`Eliminar ${tpl.code}`}
                      className="ml-auto cursor-pointer p-1 text-[#9b1c1c] hover:bg-[#fef2f2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editingTemplate && (
        <ContractTemplateEditorModal
          template={editingTemplate.template}
          cloneMode={editingTemplate.clone}
          onSaved={() => {
            setEditingTemplate(null);
            onToast('Plantilla guardada.');
            void onReload();
          }}
          onClose={() => setEditingTemplate(null)}
        />
      )}

      {editingProtection?.open && (
        <CommercialProtectionModal
          existingProtections={protections}
          protection={editingProtection.record}
          collaborators={collaborators}
          leads={leads}
          contracts={contracts}
          adminEmail={adminEmail}
          onSaved={() => {
            setEditingProtection(null);
            onToast('Expediente de protección comercial guardado.');
            void onReload();
          }}
          onClose={() => setEditingProtection(null)}
        />
      )}
    </div>
  );
}
