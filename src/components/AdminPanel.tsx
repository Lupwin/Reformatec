import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  Euro,
  Loader2,
  LogOut,
  MessageSquareText,
  Palette,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { SERVICE_OPTIONS } from '../config/site';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../lib/firebase';
import {
  COLLABORATOR_STATUS_LABELS,
  COLLABORATOR_STATUS_OPTIONS,
  type CollaboratorEntityType,
  type CollaboratorRecord,
  type CollaboratorStatus,
  createAdminCollaborator,
  ENTITY_TYPE_LABELS,
  ENTITY_TYPE_OPTIONS,
  fetchAdminCollaborators,
} from '../services/collaboratorsStore';
import {
  CLOSURE_REASON_LABELS,
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_OPTIONS,
  type CommissionStatus,
  fetchAdminLeadsPage,
  getTodayMadridIso,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_OPTIONS,
  type LeadRecord,
  type LeadStatus,
} from '../services/leadsStore';
import {
  buildClientGroups,
  type ClientGroup,
  COLLAB_STATUS_STYLES,
  computeCollaboratorStats,
  exportClientsToCsv,
  exportCollaboratorsToCsv,
  exportLeadsToCsv,
  formatEur,
  formatShortDate,
  getInsuranceStatus,
  isLeadLost,
  isLeadWon,
  isStaleNewLead,
  LEAD_LOST_STYLE,
  LEAD_STATUS_STYLES,
  loadWaTemplates,
  type WaTemplatesConfig,
} from './admin/adminUtils';
import { AgendaView } from './admin/AgendaView';
import { BillingView } from './admin/BillingView';
import { ClientDetailDrawer } from './admin/ClientDetailDrawer';
import { CollabDetailDrawer } from './admin/CollabDetailDrawer';
import { LeadDetailDrawer } from './admin/LeadDetailDrawer';
import { PrintSheetModal } from './admin/PrintSheetModal';
import { QuickCloseLeadModal } from './admin/QuickCloseLeadModal';
import { RepeatLeadModal } from './admin/RepeatLeadModal';
import { SiteConfigView } from './admin/SiteConfigView';
import { TemplatesModal } from './admin/TemplatesModal';
import { useFirebaseAuth } from './FirebaseProvider';
import { useSiteConfig } from './SiteConfigProvider';

interface AdminPanelProps {
  onClose: () => void;
}

type AdminTab = 'hoy' | 'solicitudes' | 'clientes' | 'colaboradores' | 'facturacion' | 'web';

const MAX_AUTO_LOAD_LEADS = 1000;

function getMonthKey(date: Date | null): string {
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  const label = new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function AdminPanel({ onClose }: AdminPanelProps) {
  const { user, authReady, isAdmin, adminCheckLoading, authError, signInWithGoogle, signOutUser } =
    useFirebaseAuth();
  const { config: siteConfig } = useSiteConfig();

  const [activeTab, setActiveTab] = useState<AdminTab>('hoy');
  const todayIso = useMemo(() => getTodayMadridIso(), []);

  // WhatsApp editable templates
  const [waTemplates, setWaTemplates] = useState<WaTemplatesConfig>(() => loadWaTemplates());
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);

  // Leads state
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [leadsCursor, setLeadsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreLeads, setHasMoreLeads] = useState(false);
  const [loadingLeads, setLoadingLeads] = useState(false);
  const [loadingMoreLeads, setLoadingMoreLeads] = useState(false);
  const [leadsError, setLeadsError] = useState<string | null>(null);

  // Leads filters
  const [searchQuery, setSearchQuery] = useState('');
  const [periodFilter, setPeriodFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | 'pendientes' | 'nuevas_48h' | 'seguimiento' | 'ganadas' | 'perdidas' | LeadStatus
  >('todos');
  const [sourceFilter, setSourceFilter] = useState('todos');
  const [serviceFilter, setServiceFilter] = useState('todos');
  const [zoneFilter, setZoneFilter] = useState('todos');
  const [commissionFilter, setCommissionFilter] = useState<'todos' | CommissionStatus>('todos');

  // Collaborators state
  const [collaborators, setCollaborators] = useState<CollaboratorRecord[]>([]);
  const [loadingCollabs, setLoadingCollabs] = useState(false);
  const [collabsError, setCollabsError] = useState<string | null>(null);
  const [collabSearch, setCollabSearch] = useState('');
  const [collabStatusFilter, setCollabStatusFilter] = useState<
    'todos' | 'seguimiento' | CollaboratorStatus
  >('todos');

  // Clients filters
  const [clientSearch, setClientSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<'todos' | 'recurrentes'>('todos');

  // Drawers & Modals
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [selectedCollab, setSelectedCollab] = useState<CollaboratorRecord | null>(null);
  const [selectedClientKey, setSelectedClientKey] = useState<string | null>(null);
  const [printLead, setPrintLead] = useState<LeadRecord | null>(null);
  const [quickCloseLead, setQuickCloseLead] = useState<LeadRecord | null>(null);
  const [repeatTarget, setRepeatTarget] = useState<{
    name: string;
    phone: string;
    email: string;
    location: string;
  } | null>(null);
  const [showAddCollab, setShowAddCollab] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadLeads = useCallback(async () => {
    setLoadingLeads(true);
    setLeadsError(null);
    try {
      const page = await fetchAdminLeadsPage(150);
      setLeads(page.items);
      setLeadsCursor(page.lastDoc);
      setHasMoreLeads(page.hasMore);
    } catch {
      setLeadsError('No se pudieron cargar las solicitudes.');
    } finally {
      setLoadingLeads(false);
    }
  }, []);

  const loadMoreLeads = useCallback(async () => {
    if (!leadsCursor || loadingMoreLeads) return;
    setLoadingMoreLeads(true);
    try {
      const page = await fetchAdminLeadsPage(150, leadsCursor);
      setLeads((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        const next = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setLeadsCursor(page.lastDoc);
      setHasMoreLeads(page.hasMore);
    } catch {
      setLeadsError('Error al cargar más solicitudes.');
    } finally {
      setLoadingMoreLeads(false);
    }
  }, [leadsCursor, loadingMoreLeads]);

  const loadAllLeads = useCallback(async () => {
    if (!leadsCursor || loadingMoreLeads) return;
    setLoadingMoreLeads(true);
    try {
      let currentCursor: QueryDocumentSnapshot<DocumentData> | null = leadsCursor;
      let more = true;
      const accumulated: LeadRecord[] = [];
      while (more && currentCursor && leads.length + accumulated.length < MAX_AUTO_LOAD_LEADS) {
        const page = await fetchAdminLeadsPage(150, currentCursor);
        accumulated.push(...page.items);
        currentCursor = page.lastDoc;
        more = page.hasMore;
      }
      setLeads((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        const next = [...prev];
        for (const item of accumulated) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setLeadsCursor(currentCursor);
      setHasMoreLeads(more);
      if (more) {
        showToast(`Cargadas hasta el límite seguro de ${MAX_AUTO_LOAD_LEADS} solicitudes.`);
      } else {
        showToast('Todas las solicitudes están cargadas.');
      }
    } catch {
      setLeadsError('Error al cargar el histórico completo.');
    } finally {
      setLoadingMoreLeads(false);
    }
  }, [leadsCursor, loadingMoreLeads, leads.length, showToast]);

  const loadCollaborators = useCallback(async () => {
    setLoadingCollabs(true);
    setCollabsError(null);
    try {
      const items = await fetchAdminCollaborators(200);
      setCollaborators(items);
    } catch {
      setCollabsError('No se pudieron cargar los colaboradores.');
    } finally {
      setLoadingCollabs(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadLeads();
      void loadCollaborators();
    }
  }, [isAdmin, loadLeads, loadCollaborators]);

  // Urgent badge count for Hoy tab
  const urgentCount = useMemo(() => {
    const staleNew = leads.filter((l) => isStaleNewLead(l)).length;
    const dueLead = leads.filter(
      (l) => Boolean(l.nextFollowUpDate) && l.nextFollowUpDate! <= todayIso && l.status !== 'cerrado',
    ).length;
    const dueCollab = collaborators.filter(
      (c) =>
        Boolean(c.nextFollowUpDate) && c.nextFollowUpDate! <= todayIso && c.status !== 'descartado',
    ).length;
    const unpaidWon = leads.filter(
      (l) =>
        isLeadWon(l) &&
        typeof l.commissionAmount === 'number' &&
        l.commissionAmount > 0 &&
        l.commissionStatus !== 'cobrada',
    ).length;
    const insuranceAlerts = collaborators.filter((c) => {
      if (c.status === 'descartado') return false;
      const ins = getInsuranceStatus(c);
      return ins.state === 'expired' || ins.state === 'expiring';
    }).length;
    return staleNew + dueLead + dueCollab + unpaidWon + insuranceAlerts;
  }, [leads, collaborators, todayIso]);

  // Filter options
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      const k = getMonthKey(l.createdAt);
      if (k) set.add(k);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [leads]);

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.source?.trim()) set.add(l.source.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [leads]);

  const availableZones = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      const loc = l.location.trim();
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [leads]);

  const periodLeads = useMemo(() => {
    if (periodFilter === 'todos') return leads;
    return leads.filter((l) => getMonthKey(l.createdAt) === periodFilter);
  }, [leads, periodFilter]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return periodLeads.filter((l) => {
      if (statusFilter === 'pendientes') {
        if (
          !(l.status === 'nuevo' || (l.status === 'buscando_colaborador' && !l.collaboratorName))
        ) {
          return false;
        }
      } else if (statusFilter === 'nuevas_48h') {
        if (!isStaleNewLead(l)) return false;
      } else if (statusFilter === 'seguimiento') {
        if (!(l.nextFollowUpDate && l.nextFollowUpDate <= todayIso && l.status !== 'cerrado')) {
          return false;
        }
      } else if (statusFilter === 'ganadas') {
        if (!isLeadWon(l)) return false;
      } else if (statusFilter === 'perdidas') {
        if (!isLeadLost(l)) return false;
      } else if (statusFilter !== 'todos' && l.status !== statusFilter) {
        return false;
      }

      if (sourceFilter !== 'todos' && (l.source || '') !== sourceFilter) return false;
      if (serviceFilter !== 'todos' && l.serviceType !== serviceFilter) return false;
      if (zoneFilter !== 'todos' && l.location.trim() !== zoneFilter) return false;
      if (commissionFilter !== 'todos' && l.commissionStatus !== commissionFilter) return false;

      if (q) {
        const haystack = [
          l.referenceId,
          l.name,
          l.phone,
          l.email,
          l.location,
          l.serviceType,
          l.collaboratorName || '',
          l.description,
          l.source || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    periodLeads,
    searchQuery,
    statusFilter,
    sourceFilter,
    serviceFilter,
    zoneFilter,
    commissionFilter,
    todayIso,
  ]);

  // Separated Commission & Conversion KPIs (scoped to periodLeads)
  const leadKpis = useMemo(() => {
    let wonCount = 0;
    let lostCount = 0;
    let staleNew = 0;
    let estimatedPipeline = 0;
    let confirmedWon = 0;
    let invoiced = 0;
    let collected = 0;
    let pendingToCollect = 0;

    for (const l of periodLeads) {
      if (isStaleNewLead(l)) staleNew += 1;
      const comm = typeof l.commissionAmount === 'number' ? l.commissionAmount : 0;

      if (isLeadWon(l)) {
        wonCount += 1;
        confirmedWon += comm;
        if (l.commissionStatus === 'cobrada') collected += comm;
        else if (l.commissionStatus === 'facturada') {
          invoiced += comm;
          pendingToCollect += comm;
        } else {
          pendingToCollect += comm;
        }
      } else if (isLeadLost(l)) {
        lostCount += 1;
      } else if (l.status === 'presupuestado' && comm > 0) {
        estimatedPipeline += comm;
      }
    }

    const totalClosed = wonCount + lostCount;
    const winRateClosed = totalClosed > 0 ? Math.round((wonCount / totalClosed) * 100) : null;
    const winRateTotal =
      periodLeads.length > 0 ? Math.round((wonCount / periodLeads.length) * 100) : null;

    return {
      total: periodLeads.length,
      wonCount,
      lostCount,
      staleNew,
      estimatedPipeline,
      confirmedWon,
      invoiced,
      collected,
      pendingToCollect,
      winRateClosed,
      winRateTotal,
    };
  }, [periodLeads]);

  // Global clients (intentionally NOT scoped by periodFilter)
  const allClients = useMemo(() => buildClientGroups(leads), [leads]);
  const recurringClientsCount = useMemo(
    () => allClients.filter((c) => c.leads.length >= 2).length,
    [allClients],
  );
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return allClients.filter((c) => {
      if (clientFilter === 'recurrentes' && c.leads.length < 2) return false;
      if (q) {
        const hay = [c.name, c.email, c.phone, c.location, ...c.leads.map((l) => l.referenceId)]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allClients, clientSearch, clientFilter]);

  const selectedClient: ClientGroup | null = useMemo(
    () => (selectedClientKey ? allClients.find((c) => c.key === selectedClientKey) || null : null),
    [selectedClientKey, allClients],
  );

  // Collaborator stats & filtering
  const collabStatsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeCollaboratorStats>>();
    for (const c of collaborators) {
      map.set(c.id, computeCollaboratorStats(c, leads));
    }
    return map;
  }, [collaborators, leads]);

  const filteredCollabs = useMemo(() => {
    const q = collabSearch.trim().toLowerCase();
    return collaborators.filter((c) => {
      if (collabStatusFilter === 'seguimiento') {
        if (!(c.nextFollowUpDate && c.nextFollowUpDate <= todayIso && c.status !== 'descartado')) {
          return false;
        }
      } else if (collabStatusFilter !== 'todos' && c.status !== collabStatusFilter) {
        return false;
      }
      if (q) {
        const hay = [c.companyName, c.contactName, c.phone, c.email, c.provinces, c.specialties]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [collaborators, collabSearch, collabStatusFilter, todayIso]);

  const clearLeadFilters = () => {
    setSearchQuery('');
    setPeriodFilter('todos');
    setStatusFilter('todos');
    setSourceFilter('todos');
    setServiceFilter('todos');
    setZoneFilter('todos');
    setCommissionFilter('todos');
  };

  // Auth / Unauthorized screens
  if (!authReady || adminCheckLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6F7] p-6">
        <div className="flex items-center gap-3 border border-[#14263D]/12 bg-white px-6 py-4 text-sm font-semibold text-[#14263D]">
          <Loader2 className="h-4 w-4 animate-spin text-[#005AA7]" />
          Comprobando acceso al panel...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#14263D] px-6 py-12 text-white">
        <div className="w-full max-w-md border border-white/15 bg-white p-8 text-[#14263D] shadow-2xl">
          <img src={siteConfig.logoUrl} alt={siteConfig.brandName} className="mx-auto h-12 w-auto" />
          <h1 className="mt-5 text-center text-xl font-bold">Panel de gestión {siteConfig.brandName}</h1>
          <p className="mt-2 text-center text-xs leading-relaxed text-[#5a6470]">
            Acceso restringido a la cuenta administradora autorizada ({BOOTSTRAPPED_ADMIN_EMAIL}).
          </p>
          {authError && (
            <p className="mt-4 border border-[#9b1c1c]/25 bg-[#fef2f2] p-3 text-xs font-medium text-[#9b1c1c]">
              {authError}
            </p>
          )}
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 bg-[#14263D] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1e3756]"
          >
            Entrar con Google
          </button>
          <button
            type="button"
            onClick={onClose}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#14263D]/20 px-4 py-2.5 text-xs font-semibold text-[#5a6470] hover:text-[#14263D]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a la web
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6F7] p-6">
        <div className="w-full max-w-md border border-[#9b1c1c]/25 bg-white p-8 text-center">
          <ShieldAlert className="mx-auto h-10 w-10 text-[#9b1c1c]" />
          <h1 className="mt-4 text-lg font-bold text-[#14263D]">Acceso no autorizado</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#5a6470]">
            Has iniciado sesión como <strong>{user.email}</strong>, que no tiene permisos de
            administración.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="cursor-pointer bg-[#14263D] px-4 py-2 text-xs font-semibold text-white"
            >
              Cambiar cuenta
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#14263D]/20 px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Volver a la web
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: typeof CalendarClock; badge?: number }[] = [
    { id: 'hoy', label: 'Hoy', icon: CalendarClock, badge: urgentCount > 0 ? urgentCount : undefined },
    { id: 'solicitudes', label: 'Solicitudes', icon: Search, badge: leads.length || undefined },
    { id: 'clientes', label: 'Clientes', icon: Users, badge: allClients.length || undefined },
    {
      id: 'colaboradores',
      label: 'Colaboradores',
      icon: Building2,
      badge: collaborators.length || undefined,
    },
    { id: 'facturacion', label: 'Facturación', icon: Euro },
    { id: 'web', label: 'Web / Marca', icon: Palette },
  ];

  return (
    <div className="min-h-screen bg-[#F5F6F7] text-[#14263D]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#14263D]/12 bg-[#14263D] text-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img src={siteConfig.logoUrl} alt={siteConfig.brandName} className="h-8 w-auto bg-white p-1" />
            <div>
              <p className="text-sm font-bold leading-tight">Panel {siteConfig.brandName}</p>
              <p className="text-[11px] text-white/70">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTemplatesModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Plantillas WA
            </button>
            <button
              type="button"
              onClick={() => {
                void loadLeads();
                void loadCollaborators();
              }}
              disabled={loadingLeads || loadingCollabs}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingLeads || loadingCollabs ? 'animate-spin' : ''}`}
              />
              Actualizar
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#C69A57] px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#d5aa68]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Web
            </button>
          </div>
        </div>

        {/* Navigation tabs */}
        <nav className="mx-auto flex max-w-7xl overflow-x-auto px-4 sm:px-6" aria-label="Secciones del panel">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#C69A57] bg-white/10 text-white'
                    : 'border-transparent text-white/70 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      tab.id === 'hoy'
                        ? 'bg-[#C69A57] text-[#14263D]'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 print:hidden">
        {/* Toast feedback */}
        {toast && (
          <div className="mb-4 flex items-center justify-between gap-3 border border-[#15803d]/30 bg-[#f4fbf6] px-4 py-2.5 text-xs font-semibold text-[#15803d]">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {toast}
            </span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Load errors */}
        {(leadsError || collabsError) && (
          <div className="mb-4 border border-[#9b1c1c]/25 bg-[#fef2f2] px-4 py-3 text-xs font-semibold text-[#9b1c1c]">
            {leadsError || collabsError}
          </div>
        )}

        {/* Honest pagination banner */}
        {hasMoreLeads && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-[#C69A57]/45 bg-[#faf7f1] px-4 py-3 text-xs text-[#5a4218]">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#8a6328]" />
              <span>
                Mostrando las últimas <strong>{leads.length}</strong> solicitudes. Hay más en la base
                de datos: los totales, clientes y facturación solo reflejan lo cargado.
              </span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingMoreLeads}
                onClick={() => void loadMoreLeads()}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-3 py-1.5 font-semibold text-[#14263D] disabled:opacity-60"
              >
                {loadingMoreLeads && <Loader2 className="h-3 w-3 animate-spin" />}
                Cargar más (+150)
              </button>
              <button
                type="button"
                disabled={loadingMoreLeads}
                onClick={() => void loadAllLeads()}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-1.5 font-semibold text-white disabled:opacity-60"
              >
                Cargar todas
              </button>
            </div>
          </div>
        )}

        {activeTab === 'hoy' && (
          <AgendaView
            leads={leads}
            collaborators={collaborators}
            onOpenLead={setSelectedLead}
            onOpenCollab={setSelectedCollab}
          />
        )}

        {activeTab === 'solicitudes' && (
          <div className="space-y-5">
            {/* Separated Commission & Conversion KPIs */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
              <div className="border border-[#14263D]/12 bg-white p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Solicitudes
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums">{leadKpis.total}</p>
                {leadKpis.staleNew > 0 && (
                  <p className="mt-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                    {leadKpis.staleNew} nuevas +48h
                  </p>
                )}
              </div>
              <div className="border border-[#14263D]/12 bg-white p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Tasa cierre ganada
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-[#15803d]">
                  {leadKpis.winRateClosed !== null ? `${leadKpis.winRateClosed}%` : '—'}
                </p>
                <p className="mt-0.5 text-[10px] text-[#5a6470] tabular-nums">
                  {leadKpis.wonCount} gan. / {leadKpis.lostCount} perd.
                </p>
              </div>
              <div className="border border-[#14263D]/12 bg-white p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  En presupuesto (est.)
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#005AA7]">
                  {formatEur(leadKpis.estimatedPipeline)}
                </p>
                <p className="mt-0.5 text-[10px] text-[#5a6470]">No confirmada</p>
              </div>
              <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8a6328]">
                  Confirmada (ganada)
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
                  {formatEur(leadKpis.confirmedWon)}
                </p>
                <p className="mt-0.5 text-[10px] text-[#8a6328]">Base sin IVA</p>
              </div>
              <div className="border border-[#14263D]/12 bg-white p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Facturada / pend.
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#14263D]">
                  {formatEur(leadKpis.pendingToCollect)}
                </p>
                <p className="mt-0.5 text-[10px] text-[#5a6470] tabular-nums">
                  Fact.: {formatEur(leadKpis.invoiced)}
                </p>
              </div>
              <div className="border border-[#15803d]/25 bg-[#f4fbf6] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#15803d]">
                  Cobrada
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums text-[#15803d]">
                  {formatEur(leadKpis.collected)}
                </p>
                <p className="mt-0.5 text-[10px] text-[#5a6470]">Ingresada</p>
              </div>
            </div>

            {/* Filters toolbar */}
            <div className="space-y-3 border border-[#14263D]/12 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5a6470]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar ref, nombre, teléfono, zona, colaborador..."
                    className="w-full border border-[#14263D]/20 py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
                  />
                </div>
                <select
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value)}
                  className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="todos">Todo el periodo</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                    </option>
                  ))}
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="pendientes">Pendientes de asignar</option>
                  <option value="nuevas_48h">Nuevas +48h</option>
                  <option value="seguimiento">Seguimiento vencido/hoy</option>
                  <option value="ganadas">Solo ganadas</option>
                  <option value="perdidas">Solo perdidas</option>
                  {LEAD_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {LEAD_STATUS_LABELS[opt]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => exportLeadsToCsv(filteredLeads, siteConfig.brandName)}
                  disabled={filteredLeads.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV ({filteredLeads.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={serviceFilter}
                  onChange={(e) => setServiceFilter(e.target.value)}
                  className="border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1.5 text-xs"
                >
                  <option value="todos">Tipo: todos</option>
                  {SERVICE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
                <select
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1.5 text-xs"
                >
                  <option value="todos">Zona: todas</option>
                  {availableZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
                <select
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value)}
                  className="border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1.5 text-xs"
                >
                  <option value="todos">Origen: todos</option>
                  {availableSources.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={commissionFilter}
                  onChange={(e) => setCommissionFilter(e.target.value as typeof commissionFilter)}
                  className="border border-[#14263D]/15 bg-[#F5F6F7] px-2.5 py-1.5 text-xs"
                >
                  <option value="todos">Cobro comisión: todos</option>
                  {COMMISSION_STATUS_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {COMMISSION_STATUS_LABELS[c]}
                    </option>
                  ))}
                </select>
                {(searchQuery ||
                  periodFilter !== 'todos' ||
                  statusFilter !== 'todos' ||
                  sourceFilter !== 'todos' ||
                  serviceFilter !== 'todos' ||
                  zoneFilter !== 'todos' ||
                  commissionFilter !== 'todos') && (
                  <button
                    type="button"
                    onClick={clearLeadFilters}
                    className="cursor-pointer px-2 py-1.5 text-xs font-semibold text-[#005AA7] hover:underline"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  <tr>
                    <th className="px-4 py-3">Ref / Fecha</th>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Proyecto / Zona</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Colaborador</th>
                    <th className="px-4 py-3 text-right">Comisión</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14263D]/10">
                  {loadingLeads && leads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-[#5a6470]">
                        Cargando solicitudes...
                      </td>
                    </tr>
                  ) : filteredLeads.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-[#5a6470]">
                        No hay solicitudes que coincidan con los filtros actuales.
                      </td>
                    </tr>
                  ) : (
                    filteredLeads.map((lead) => {
                      const stale = isStaleNewLead(lead);
                      const lost = isLeadLost(lead);
                      return (
                        <tr
                          key={lead.id}
                          onClick={() => setSelectedLead(lead)}
                          className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                        >
                          <td className="px-4 py-3 tabular-nums">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-[#005AA7]">
                                {lead.referenceId}
                              </span>
                              {stale && (
                                <span
                                  title="Más de 48h en estado Nuevo"
                                  className="border border-[#9b1c1c]/30 bg-[#fef2f2] px-1 text-[9px] font-bold text-[#9b1c1c]"
                                >
                                  +48h
                                </span>
                              )}
                              {typeof lead.attachmentsCount === 'number' &&
                                lead.attachmentsCount > 0 && (
                                  <Paperclip className="h-3 w-3 text-[#5a6470]" />
                                )}
                            </div>
                            <div className="text-[11px] text-[#5a6470]">
                              {formatShortDate(lead.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#14263D]">{lead.name}</div>
                            <div className="text-[11px] text-[#5a6470]">{lead.phone}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#14263D]">{lead.serviceType}</div>
                            <div className="text-[11px] text-[#5a6470]">
                              {lead.location}
                              {lead.source ? ` · ${lead.source}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-block border px-2 py-0.5 text-[11px] font-semibold ${
                                  lost ? LEAD_LOST_STYLE : LEAD_STATUS_STYLES[lead.status]
                                }`}
                              >
                                {lost
                                  ? lead.closureReason
                                    ? CLOSURE_REASON_LABELS[lead.closureReason]
                                    : 'Cerrada (no ganada)'
                                  : LEAD_STATUS_LABELS[lead.status]}
                              </span>
                              {lead.status === 'presupuestado' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setQuickCloseLead(lead);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#15803d]/35 bg-[#f4fbf6] px-2 py-0.5 text-[10px] font-bold text-[#15803d] hover:bg-[#e6f7eb]"
                                >
                                  <Award className="h-3 w-3" />
                                  Cerrar
                                </button>
                              )}
                            </div>
                            {lead.nextFollowUpDate &&
                              lead.nextFollowUpDate <= todayIso &&
                              lead.status !== 'cerrado' && (
                                <div className="mt-1 text-[10px] font-semibold text-[#8a6328]">
                                  Seg.: {lead.nextFollowUpDate}
                                </div>
                              )}
                          </td>
                          <td className="px-4 py-3 text-[#333333]">
                            {lead.collaboratorName || <span className="text-[#94a0ad]">—</span>}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            <div className="font-semibold text-[#14263D]">
                              {formatEur(lead.commissionAmount)}
                            </div>
                            {lead.commissionStatus && (
                              <div className="text-[10px] text-[#5a6470]">
                                {COMMISSION_STATUS_LABELS[lead.commissionStatus]}
                                {lead.commissionBillingType === 'efectivo' ? ' · Efect.' : ''}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'clientes' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="border border-[#14263D]/12 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Clientes únicos
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{allClients.length}</p>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">
                  Totales sobre solicitudes cargadas ({leads.length})
                </p>
              </div>
              <div className="border border-[#14263D]/12 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Clientes recurrentes (2+ reformas)
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#005AA7]">
                  {recurringClientsCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">Mayor confianza y cierre</p>
              </div>
              <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
                  Comisión confirmada global
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
                  {formatEur(allClients.reduce((s, c) => s + c.totalCommissionConfirmed, 0))}
                </p>
                <p className="mt-0.5 text-[11px] text-[#8a6328]">Solo obras ganadas</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[220px] flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5a6470]" />
                  <input
                    type="search"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Buscar cliente, teléfono, email o referencia..."
                    className="w-full border border-[#14263D]/20 py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
                  />
                </div>
                <select
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value as 'todos' | 'recurrentes')}
                  className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="todos">Todos los clientes</option>
                  <option value="recurrentes">Solo recurrentes (2+)</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => exportClientsToCsv(filteredClients, siteConfig.brandName)}
                disabled={filteredClients.length === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar clientes CSV
              </button>
            </div>

            <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  <tr>
                    <th className="px-4 py-3">Cliente</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Última zona</th>
                    <th className="px-4 py-3 text-center">Reformas</th>
                    <th className="px-4 py-3 text-right">Presupuestado</th>
                    <th className="px-4 py-3 text-right">Comisión conf.</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14263D]/10">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-[#5a6470]">
                        No se encontraron clientes.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => (
                      <tr
                        key={client.key}
                        onClick={() => setSelectedClientKey(client.key)}
                        className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#14263D]">{client.name}</div>
                          <div className="text-[11px] text-[#5a6470]">
                            Última: {formatShortDate(client.latestDate)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[#333333]">
                          <div>{client.phone}</div>
                          <div className="text-[11px] text-[#5a6470]">{client.email}</div>
                        </td>
                        <td className="px-4 py-3 text-[#333333]">{client.location}</td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block border px-2 py-0.5 font-bold tabular-nums ${
                              client.leads.length >= 2
                                ? 'border-[#005AA7]/30 bg-[#e6f0fa] text-[#005AA7]'
                                : 'border-[#14263D]/15 bg-[#F5F6F7] text-[#14263D]'
                            }`}
                          >
                            {client.leads.length}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#333333]">
                          {formatEur(client.totalQuoted)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                          {formatEur(client.totalCommissionConfirmed)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRepeatTarget({
                                name: client.name,
                                phone: client.phone,
                                email: client.email,
                                location: client.location,
                              });
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                          >
                            <Plus className="h-3 w-3" />
                            Nueva
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'colaboradores' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[220px] flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5a6470]" />
                  <input
                    type="search"
                    value={collabSearch}
                    onChange={(e) => setCollabSearch(e.target.value)}
                    placeholder="Buscar empresa, contacto, zona, especialidad..."
                    className="w-full border border-[#14263D]/20 py-2 pl-8 pr-3 text-xs focus:border-[#005AA7] focus:outline-none"
                  />
                </div>
                <select
                  value={collabStatusFilter}
                  onChange={(e) =>
                    setCollabStatusFilter(e.target.value as typeof collabStatusFilter)
                  }
                  className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="todos">Todos los estados</option>
                  <option value="seguimiento">Seguimiento vencido/hoy</option>
                  {COLLABORATOR_STATUS_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {COLLABORATOR_STATUS_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => exportCollaboratorsToCsv(filteredCollabs, leads, siteConfig.brandName)}
                  disabled={filteredCollabs.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCollab(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir colaborador
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  <tr>
                    <th className="px-4 py-3">Empresa / Contacto</th>
                    <th className="px-4 py-3">Zonas / Especialidades</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3 text-center">Env. / Gan.</th>
                    <th className="px-4 py-3 text-right">Comisión gen.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14263D]/10">
                  {loadingCollabs && collaborators.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#5a6470]">
                        Cargando colaboradores...
                      </td>
                    </tr>
                  ) : filteredCollabs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-12 text-center text-[#5a6470]">
                        No hay colaboradores que coincidan con los filtros.
                      </td>
                    </tr>
                  ) : (
                    filteredCollabs.map((c) => {
                      const st = collabStatsMap.get(c.id);
                      const ins = getInsuranceStatus(c);
                      return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedCollab(c)}
                          className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                        >
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#14263D]">{c.companyName}</span>
                              {ins.state === 'expired' && (
                                <span className="inline-flex items-center gap-1 border border-[#9b1c1c]/30 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-bold text-[#9b1c1c]">
                                  <AlertTriangle className="h-3 w-3" />
                                  {ins.label}
                                </span>
                              )}
                              {ins.state === 'expiring' && (
                                <span className="inline-flex items-center gap-1 border border-[#C69A57]/50 bg-[#faf7f1] px-1.5 py-0.5 text-[10px] font-bold text-[#8a6328]">
                                  <AlertTriangle className="h-3 w-3" />
                                  {ins.label}
                                </span>
                              )}
                              {ins.state === 'ok' && (
                                <ShieldCheck
                                  className="h-3.5 w-3.5 text-[#15803d]"
                                  aria-label={ins.label}
                                />
                              )}
                              {c.entityType && (
                                <span className="text-[10px] text-[#5a6470]">
                                  ({ENTITY_TYPE_LABELS[c.entityType]})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#5a6470]">
                              {c.contactName} · {c.phone}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-[#14263D]">{c.provinces}</div>
                            <div className="text-[11px] text-[#5a6470]">{c.specialties}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block border px-2 py-0.5 text-[11px] font-semibold ${COLLAB_STATUS_STYLES[c.status]}`}
                            >
                              {COLLABORATOR_STATUS_LABELS[c.status]}
                            </span>
                            {c.defaultCommissionPercent !== undefined && (
                              <div className="mt-0.5 text-[10px] text-[#5a6470] tabular-nums">
                                Hab.: {c.defaultCommissionPercent}%
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center tabular-nums">
                            <span className="font-semibold text-[#14263D]">{st?.sentCount ?? 0}</span>
                            <span className="text-[#5a6470]"> / </span>
                            <span className="font-semibold text-[#15803d]">{st?.wonCount ?? 0}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                            {formatEur(st?.totalCommission)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'facturacion' && (
          <BillingView
            leads={leads}
            collaborators={collaborators}
            onOpenLead={setSelectedLead}
            onLeadUpdated={(next) => {
              setLeads((prev) => prev.map((l) => (l.id === next.id ? next : l)));
              showToast(`Factura actualizada en ${next.referenceId}.`);
            }}
          />
        )}

        {activeTab === 'web' && (
          <SiteConfigView
            onNotify={showToast}
            onDataPurged={() => {
              setSelectedLead(null);
              setSelectedCollab(null);
              void loadLeads();
              void loadCollaborators();
            }}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          collaborators={collaborators}
          waTemplates={waTemplates}
          onUpdated={(next) => {
            setLeads((prev) => prev.map((l) => (l.id === next.id ? next : l)));
            setSelectedLead(next);
          }}
          onDeleted={(leadId) => {
            setLeads((prev) => prev.filter((l) => l.id !== leadId));
            setSelectedLead(null);
            showToast('Solicitud eliminada.');
          }}
          onOpenPrint={(lead) => setPrintLead(lead)}
          onOpenRepeat={(lead) => {
            setRepeatTarget({
              name: lead.name,
              phone: lead.phone,
              email: lead.email,
              location: lead.location,
            });
          }}
          onOpenQuickClose={(lead) => {
            setSelectedLead(null);
            setQuickCloseLead(lead);
          }}
          onClose={() => setSelectedLead(null)}
        />
      )}

      {selectedCollab && (
        <CollabDetailDrawer
          collab={selectedCollab}
          leads={leads}
          waTemplates={waTemplates}
          onUpdated={(next) => {
            setCollaborators((prev) => prev.map((c) => (c.id === next.id ? next : c)));
            setSelectedCollab(next);
          }}
          onDeleted={(collabId) => {
            setCollaborators((prev) => prev.filter((c) => c.id !== collabId));
            setSelectedCollab(null);
            showToast('Colaborador eliminado.');
          }}
          onOpenLead={(lead) => {
            setSelectedCollab(null);
            setSelectedLead(lead);
          }}
          onClose={() => setSelectedCollab(null)}
        />
      )}

      {selectedClient && (
        <ClientDetailDrawer
          client={selectedClient}
          onOpenLead={(lead) => {
            setSelectedClientKey(null);
            setSelectedLead(lead);
          }}
          onOpenRepeat={(client) => {
            setRepeatTarget({
              name: client.name,
              phone: client.phone,
              email: client.email,
              location: client.location,
            });
          }}
          onClose={() => setSelectedClientKey(null)}
        />
      )}

      {printLead && <PrintSheetModal lead={printLead} onClose={() => setPrintLead(null)} />}

      {quickCloseLead && (
        <QuickCloseLeadModal
          lead={quickCloseLead}
          collaborators={collaborators}
          onClosed={(updated) => {
            setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
            setQuickCloseLead(null);
            showToast(`Solicitud ${updated.referenceId} cerrada.`);
          }}
          onClose={() => setQuickCloseLead(null)}
        />
      )}

      {repeatTarget && (
        <RepeatLeadModal
          initialClient={repeatTarget}
          onCreated={(refId) => {
            setRepeatTarget(null);
            showToast(`Nueva solicitud creada: ${refId}`);
            void loadLeads();
          }}
          onClose={() => setRepeatTarget(null)}
        />
      )}

      {showTemplatesModal && (
        <TemplatesModal
          templates={waTemplates}
          onSave={(next) => {
            setWaTemplates(next);
            showToast('Plantillas de WhatsApp guardadas en este navegador.');
          }}
          onClose={() => setShowTemplatesModal(false)}
        />
      )}

      {showAddCollab && (
        <AddCollaboratorModal
          onCreated={() => {
            setShowAddCollab(false);
            showToast('Colaborador añadido.');
            void loadCollaborators();
          }}
          onClose={() => setShowAddCollab(false)}
        />
      )}
    </div>
  );
}

function AddCollaboratorModal({
  onCreated,
  onClose,
}: {
  onCreated: () => void;
  onClose: () => void;
}) {
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [provinces, setProvinces] = useState('');
  const [specialties, setSpecialties] = useState('');
  const [entityType, setEntityType] = useState<CollaboratorEntityType | ''>('');
  const [monthlyCapacity, setMonthlyCapacity] = useState('');
  const [website, setWebsite] = useState('');
  const [hasInsurance, setHasInsurance] = useState(false);
  const [insuranceExpiryDate, setInsuranceExpiryDate] = useState('');
  const [defaultCommissionPct, setDefaultCommissionPct] = useState('');
  const [status, setStatus] = useState<CollaboratorStatus>('activo');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!companyName.trim() || !contactName.trim() || !phone.trim() || !email.trim()) {
      setError('Empresa, contacto, teléfono y email son obligatorios.');
      return;
    }
    const parsedPct = defaultCommissionPct.trim()
      ? Number(defaultCommissionPct.replace(',', '.'))
      : undefined;
    if (
      parsedPct !== undefined &&
      (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100)
    ) {
      setError('La comisión habitual debe estar entre 0 y 100%.');
      return;
    }

    setSubmitting(true);
    try {
      await createAdminCollaborator({
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        provinces: provinces.trim() || 'Por confirmar',
        specialties: specialties.trim() || 'General',
        entityType: entityType || undefined,
        monthlyCapacity: monthlyCapacity.trim() || undefined,
        website: website.trim() || undefined,
        hasInsurance,
        insuranceExpiryDate: insuranceExpiryDate || undefined,
        defaultCommissionPercent: parsedPct,
        status,
        internalNotes: notes.trim(),
        source: 'Alta manual (panel)',
        privacyAccepted: true,
      });
      onCreated();
    } catch {
      setError('No se pudo añadir el colaborador.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e1b2c]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Añadir colaborador"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#14263D]/12 px-6 py-4">
          <h2 className="text-lg font-bold text-[#14263D]">Nuevo colaborador</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 overflow-y-auto px-6 py-5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Empresa *</label>
            <input type="text" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Persona de contacto *</label>
            <input type="text" required value={contactName} onChange={(e) => setContactName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Teléfono *</label>
            <input type="text" required value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Email *</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Zonas / provincias</label>
            <input type="text" value={provinces} onChange={(e) => setProvinces(e.target.value)} placeholder="Ej. Madrid Norte, Colmenar..." className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Especialidades</label>
            <input type="text" value={specialties} onChange={(e) => setSpecialties(e.target.value)} placeholder="Ej. Integrales, baños, cocinas" className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Tipo de perfil</label>
            <select value={entityType} onChange={(e) => setEntityType(e.target.value as CollaboratorEntityType | '')} className={inputClass}>
              <option value="">Sin especificar</option>
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{ENTITY_TYPE_LABELS[opt]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Capacidad mensual</label>
            <input type="text" value={monthlyCapacity} onChange={(e) => setMonthlyCapacity(e.target.value)} placeholder="Ej. 2 obras/mes" className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Web / Instagram</label>
            <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://... o @usuario" className={inputClass} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Comisión habitual (%)</label>
            <input type="number" step="0.1" min={0} max={100} value={defaultCommissionPct} onChange={(e) => setDefaultCommissionPct(e.target.value)} className={`${inputClass} tabular-nums`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado inicial</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as CollaboratorStatus)} className={inputClass}>
              {COLLABORATOR_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{COLLABORATOR_STATUS_LABELS[opt]}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 grid grid-cols-1 gap-3 border border-[#14263D]/12 bg-[#F5F6F7] p-3 sm:grid-cols-2 sm:items-center">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14263D]">
              <input type="checkbox" checked={hasInsurance} onChange={(e) => setHasInsurance(e.target.checked)} className="h-4 w-4 accent-[#14263D]" />
              Tiene seguro RC
            </label>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Vencimiento seguro RC</label>
              <input type="date" value={insuranceExpiryDate} onChange={(e) => setInsuranceExpiryDate(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Notas internas</label>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${inputClass} resize-y`} />
          </div>
          {error && <p className="sm:col-span-2 text-xs font-semibold text-[#9b1c1c]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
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
            Guardar colaborador
          </button>
        </div>
      </form>
    </div>
  );
}
