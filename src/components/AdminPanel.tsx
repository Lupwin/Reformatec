import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  Euro,
  ExternalLink,
  FileText,
  Home,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Palette,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { type DocumentData, type QueryDocumentSnapshot } from 'firebase/firestore';
import { type FormEvent, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  type CommissionPayment,
  type CommissionStatus,
  createClientItemId,
  deriveOverallCommissionStatus,
  fetchAdminLeadsPage,
  getTodayMadridIso,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_OPTIONS,
  type LeadRecord,
  type LeadStatus,
  parseCommissionPayments,
  serializeCommissionPayments,
  updateAdminLead,
} from '../services/leadsStore';
import { fetchAdminCommercialProtections } from '../services/commercialProtectionsStore';
import { fetchAdminContracts, fetchAdminContractTemplates } from '../services/contractsStore';
import {
  type CommercialProtectionRecord,
  type ContractRecord,
  type ContractTemplateRecord,
  type ContractType,
  getEffectiveContractExpiryState,
  getEffectiveProtectionStatus,
  hasValidMarcoContractForCollab,
} from '../utils/contractTemplates';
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
import {
  CLIENT_ACCOUNT_TYPE_LABELS,
  CLIENT_ACCOUNT_TYPE_OPTIONS,
  CLIENT_ACCOUNT_TYPE_STYLES,
  type ClientAccountRecord,
  type ClientAccountType,
  fetchAdminClientAccounts,
  isB2BAccountType,
} from '../services/clientAccountsStore';
import { fetchAdminProperties, type PropertyRecord } from '../services/propertiesStore';
const AgendaView = lazy(() =>
  import('./admin/AgendaView').then((m) => ({ default: m.AgendaView })),
);
const BillingView = lazy(() =>
  import('./admin/BillingView').then((m) => ({ default: m.BillingView })),
);
const ClientAccountModal = lazy(() =>
  import('./admin/ClientAccountModal').then((m) => ({ default: m.ClientAccountModal })),
);
const ClientDetailDrawer = lazy(() =>
  import('./admin/ClientDetailDrawer').then((m) => ({ default: m.ClientDetailDrawer })),
);
const CollabDetailDrawer = lazy(() =>
  import('./admin/CollabDetailDrawer').then((m) => ({ default: m.CollabDetailDrawer })),
);
const CommercialProtectionModal = lazy(() =>
  import('./admin/CommercialProtectionModal').then((m) => ({
    default: m.CommercialProtectionModal,
  })),
);
const ContractDetailDrawer = lazy(() =>
  import('./admin/ContractDetailDrawer').then((m) => ({ default: m.ContractDetailDrawer })),
);
const ContractGeneratorModal = lazy(() =>
  import('./admin/ContractGeneratorModal').then((m) => ({ default: m.ContractGeneratorModal })),
);
const ContractsView = lazy(() =>
  import('./admin/ContractsView').then((m) => ({ default: m.ContractsView })),
);
const LeadDetailDrawer = lazy(() =>
  import('./admin/LeadDetailDrawer').then((m) => ({ default: m.LeadDetailDrawer })),
);
const PrintSheetModal = lazy(() =>
  import('./admin/PrintSheetModal').then((m) => ({ default: m.PrintSheetModal })),
);
const PropertiesView = lazy(() =>
  import('./admin/PropertiesView').then((m) => ({ default: m.PropertiesView })),
);
const PropertyModal = lazy(() =>
  import('./admin/PropertyModal').then((m) => ({ default: m.PropertyModal })),
);
const QuickCloseLeadModal = lazy(() =>
  import('./admin/QuickCloseLeadModal').then((m) => ({ default: m.QuickCloseLeadModal })),
);
const RepeatLeadModal = lazy(() =>
  import('./admin/RepeatLeadModal').then((m) => ({ default: m.RepeatLeadModal })),
);
const SiteConfigView = lazy(() =>
  import('./admin/SiteConfigView').then((m) => ({ default: m.SiteConfigView })),
);
const TemplatesModal = lazy(() =>
  import('./admin/TemplatesModal').then((m) => ({ default: m.TemplatesModal })),
);
import { useFirebaseAuth } from './FirebaseProvider';
import { useSiteConfig } from './SiteConfigProvider';
import {
  type AdminOperationalSettings,
  DEFAULT_OPERATIONAL_SETTINGS,
  fetchAdminOperationalSettings,
  fetchPrivateCommissionConfig,
} from '../services/adminSettingsStore';
import { type CommissionConfig } from '../utils/commissions';
import {
  type ApprovalTokenRecord,
  fetchAdminApprovalTokens,
} from '../services/approvalsStore';
import {
  fetchAdminInvoices,
  type InvoiceRecord,
  type InvoiceSeries,
} from '../services/invoicesStore';
import {
  fetchAdminPortalSubmissions,
  type PortalSubmissionRecord,
} from '../services/portalStore';
import { PortalSubmissionsPanel } from './admin/PortalSubmissionsPanel';

const AnalyticsView = lazy(() =>
  import('./admin/AnalyticsView').then((m) => ({ default: m.AnalyticsView })),
);
const IssueInvoiceModal = lazy(() =>
  import('./admin/IssueInvoiceModal').then((m) => ({ default: m.IssueInvoiceModal })),
);
const TeamAuditView = lazy(() =>
  import('./admin/TeamAuditView').then((m) => ({ default: m.TeamAuditView })),
);
const WhiteLabelWizardModal = lazy(() =>
  import('./admin/WhiteLabelWizardModal').then((m) => ({ default: m.WhiteLabelWizardModal })),
);

const VALID_ADMIN_TABS: readonly AdminTab[] = [
  'hoy',
  'solicitudes',
  'clientes',
  'inmuebles',
  'colaboradores',
  'facturacion',
  'contratos',
  'analitica',
  'equipo',
  'web',
];

function AdminSectionFallback({ label = 'Cargando sección...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 border border-[#14263D]/12 bg-white px-4 py-12 text-xs font-medium text-[#5a6470]">
      <Loader2 className="h-4 w-4 animate-spin text-[#005AA7]" />
      <span>{label}</span>
    </div>
  );
}

function AdminOverlayFallback() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14263D]/35 backdrop-blur-[1px]">
      <div className="flex items-center gap-2.5 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-[#14263D] shadow-xl">
        <Loader2 className="h-4 w-4 animate-spin text-[#005AA7]" />
        <span>Cargando ficha...</span>
      </div>
    </div>
  );
}

interface AdminPanelProps {
  onClose: () => void;
}

type AdminTab =
  | 'hoy'
  | 'solicitudes'
  | 'clientes'
  | 'inmuebles'
  | 'colaboradores'
  | 'facturacion'
  | 'contratos'
  | 'analitica'
  | 'equipo'
  | 'web';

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
  const {
    user,
    authReady,
    isAdmin,
    userRole,
    permissions,
    adminCheckLoading,
    authError,
    signInWithGoogle,
    signOutUser,
  } = useFirebaseAuth();
  const { config: siteConfig } = useSiteConfig();

  const [activeTab, setActiveTab] = useState<AdminTab>(() => {
    if (typeof window === 'undefined') return 'hoy';
    const raw = new URLSearchParams(window.location.search).get('tab');
    return raw && (VALID_ADMIN_TABS as readonly string[]).includes(raw) ? (raw as AdminTab) : 'hoy';
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Switch active Web App Manifest to /manifest-admin.webmanifest so installing from /admin
  // creates a standalone "Reformatec Gestión" home-screen icon opening /admin directly.
  useEffect(() => {
    const manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prevManifestHref = manifestLink?.getAttribute('href') || '/manifest.webmanifest';
    if (manifestLink) {
      manifestLink.setAttribute('href', '/manifest-admin.webmanifest');
    }
    const appleTitle = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]',
    );
    const prevAppleTitle = appleTitle?.getAttribute('content') || 'Reformatec';
    if (appleTitle) {
      appleTitle.setAttribute('content', 'Reformatec Gestión');
    }
    return () => {
      if (manifestLink) manifestLink.setAttribute('href', prevManifestHref);
      if (appleTitle) appleTitle.setAttribute('content', prevAppleTitle);
    };
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);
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
  const [clientFilter, setClientFilter] = useState<
    'todos' | 'recurrentes' | 'b2b' | ClientAccountType
  >('todos');

  // Client Accounts (B2B/Particular) & Properties state
  const [clientAccounts, setClientAccounts] = useState<ClientAccountRecord[]>([]);
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [loadingCrm, setLoadingCrm] = useState(false);

  // Contracts & Commercial Protection (12m) state
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [contractTemplates, setContractTemplates] = useState<ContractTemplateRecord[]>([]);
  const [protections, setProtections] = useState<CommercialProtectionRecord[]>([]);
  const [loadingContracts, setLoadingContracts] = useState(false);
  const [contractsError, setContractsError] = useState<string | null>(null);

  // Drawers & Modals
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [selectedCollab, setSelectedCollab] = useState<CollaboratorRecord | null>(null);
  const [selectedClientKey, setSelectedClientKey] = useState<string | null>(null);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);
  const [accountModalState, setAccountModalState] = useState<{
    account?: ClientAccountRecord | null;
    prefill?: {
      displayName?: string;
      primaryEmail?: string;
      primaryPhone?: string;
      location?: string;
      clientGroupKey?: string;
      accountType?: ClientAccountType;
    };
  } | null>(null);
  const [propertyModalState, setPropertyModalState] = useState<{
    property?: PropertyRecord | null;
    prefill?: {
      clientAccountId?: string;
      clientGroupKey?: string;
      clientName?: string;
      city?: string;
      ownerName?: string;
    };
  } | null>(null);
  const [generatorState, setGeneratorState] = useState<{
    type?: ContractType;
    collaboratorId?: string;
    leadId?: string;
  } | null>(null);
  const [protectionModalState, setProtectionModalState] = useState<{
    leadId?: string;
    collaboratorId?: string;
    record?: CommercialProtectionRecord | null;
  } | null>(null);
  const [printLead, setPrintLead] = useState<LeadRecord | null>(null);
  const [quickCloseLead, setQuickCloseLead] = useState<LeadRecord | null>(null);
  const [repeatTarget, setRepeatTarget] = useState<{
    name: string;
    phone: string;
    email: string;
    location: string;
    clientAccountId?: string;
    propertyId?: string;
    propertyLabel?: string;
    clientGroupKey?: string;
  } | null>(null);
  const [showAddCollab, setShowAddCollab] = useState(false);
  const [showWhiteLabelWizard, setShowWhiteLabelWizard] = useState(false);
  const [opsSettings, setOpsSettings] = useState<AdminOperationalSettings>(
    DEFAULT_OPERATIONAL_SETTINGS,
  );
  const [privateCommissionConfig, setPrivateCommissionConfig] = useState<CommissionConfig | null>(
    null,
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [approvalTokens, setApprovalTokens] = useState<ApprovalTokenRecord[]>([]);
  const [portalSubmissions, setPortalSubmissions] = useState<PortalSubmissionRecord[]>([]);
  const loadedContractsRef = useRef(false);
  const loadedCrmRef = useRef(false);
  const loadedInvoicesRef = useRef(false);
  const loadedPortalTokensRef = useRef(false);
  const [invoiceModalState, setInvoiceModalState] = useState<{
    series: InvoiceSeries;
    prefillLead?: LeadRecord;
    prefillCollab?: CollaboratorRecord;
    prefillAmount?: number;
    prefillConcept?: string;
    prefillPaymentId?: string;
    prefillIsRemainder?: boolean;
    rectifyInvoice?: InvoiceRecord;
    draftInvoice?: InvoiceRecord;
  } | null>(null);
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

  const loadContractsData = useCallback(async () => {
    setLoadingContracts(true);
    setContractsError(null);
    try {
      const [cItems, tItems, pItems] = await Promise.all([
        fetchAdminContracts(200),
        fetchAdminContractTemplates(100),
        fetchAdminCommercialProtections(200),
      ]);
      setContracts(cItems);
      setContractTemplates(tItems);
      setProtections(pItems);
    } catch {
      setContractsError('No se pudieron cargar los contratos y protecciones comerciales.');
    } finally {
      setLoadingContracts(false);
    }
  }, []);

  const loadCrmData = useCallback(async () => {
    setLoadingCrm(true);
    try {
      const [accItems, propItems] = await Promise.all([
        fetchAdminClientAccounts(200),
        fetchAdminProperties(300),
      ]);
      setClientAccounts(accItems);
      setProperties(propItems);
    } catch {
      // Non-fatal warning so existing tabs remain usable
      setContractsError((prev) => prev || 'No se pudieron cargar las cuentas e inmuebles.');
    } finally {
      setLoadingCrm(false);
    }
  }, []);

  const loadCoreSettings = useCallback(async () => {
    const [settingsRes, privComm] = await Promise.all([
      fetchAdminOperationalSettings().catch(() => DEFAULT_OPERATIONAL_SETTINGS),
      fetchPrivateCommissionConfig().catch(() => null),
    ]);
    setOpsSettings(settingsRes);
    setWaTemplates(settingsRes.waTemplates);
    if (privComm) setPrivateCommissionConfig(privComm);
  }, []);

  const loadInvoices = useCallback(async () => {
    loadedInvoicesRef.current = true;
    const invRes = await fetchAdminInvoices(250).catch(() => [] as InvoiceRecord[]);
    setInvoices(invRes);
  }, []);

  const loadPortalAndTokens = useCallback(async () => {
    loadedPortalTokensRef.current = true;
    const [tokRes, subRes] = await Promise.all([
      fetchAdminApprovalTokens(250).catch(() => [] as ApprovalTokenRecord[]),
      fetchAdminPortalSubmissions(150).catch(() => [] as PortalSubmissionRecord[]),
    ]);
    setApprovalTokens(tokRes);
    setPortalSubmissions(subRes);
  }, []);

  const loadExtraModules = useCallback(async () => {
    await Promise.all([loadCoreSettings(), loadInvoices(), loadPortalAndTokens()]);
  }, [loadCoreSettings, loadInvoices, loadPortalAndTokens]);

  useEffect(() => {
    if (isAdmin) {
      void loadLeads();
      void loadCollaborators();
      void loadCoreSettings();
    }
  }, [isAdmin, loadLeads, loadCollaborators, loadCoreSettings]);

  // Lazy-load heavier secondary modules only when the user opens a tab that uses them
  useEffect(() => {
    if (!isAdmin) return;
    if (
      (activeTab === 'hoy' || activeTab === 'contratos' || activeTab === 'facturacion') &&
      !loadedContractsRef.current
    ) {
      loadedContractsRef.current = true;
      void loadContractsData();
    }
    if (activeTab === 'hoy' && !loadedPortalTokensRef.current) {
      void loadPortalAndTokens();
    }
    if ((activeTab === 'clientes' || activeTab === 'inmuebles') && !loadedCrmRef.current) {
      loadedCrmRef.current = true;
      void loadCrmData();
    }
    if (activeTab === 'facturacion' && !loadedInvoicesRef.current) {
      void loadInvoices();
    }
  }, [isAdmin, activeTab, loadContractsData, loadCrmData, loadInvoices, loadPortalAndTokens]);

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
    const contractAlerts =
      contracts.filter((c) => {
        const exp = getEffectiveContractExpiryState(c);
        return (
          exp === 'expiring' ||
          exp === 'expired' ||
          c.status === 'enviado' ||
          c.status === 'pendiente_firma'
        );
      }).length +
      protections.filter((p) => getEffectiveProtectionStatus(p) === 'proxima_vencer').length;
    return staleNew + dueLead + dueCollab + unpaidWon + insuranceAlerts + contractAlerts;
  }, [leads, collaborators, contracts, protections, todayIso]);

  const contractAlertsCount = useMemo(() => {
    const expiringOrPending = contracts.filter((c) => {
      const exp = getEffectiveContractExpiryState(c);
      return (
        exp === 'expiring' ||
        exp === 'expired' ||
        c.status === 'enviado' ||
        c.status === 'pendiente_firma'
      );
    }).length;
    const missingMarco = collaborators.filter(
      (c) => c.status === 'activo' && !hasValidMarcoContractForCollab(contracts, c.id),
    ).length;
    const expiringProtections = protections.filter(
      (p) => getEffectiveProtectionStatus(p) === 'proxima_vencer',
    ).length;
    return expiringOrPending + missingMarco + expiringProtections;
  }, [contracts, collaborators, protections]);

  const selectedContract = useMemo(
    () => (selectedContractId ? contracts.find((c) => c.id === selectedContractId) || null : null),
    [selectedContractId, contracts],
  );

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
  const accountByClientKey = useMemo(() => {
    const map = new Map<string, ClientAccountRecord>();
    for (const acc of clientAccounts) {
      if (acc.clientGroupKey) map.set(acc.clientGroupKey, acc);
    }
    return map;
  }, [clientAccounts]);
  const accountById = useMemo(() => {
    const map = new Map<string, ClientAccountRecord>();
    for (const acc of clientAccounts) map.set(acc.id, acc);
    return map;
  }, [clientAccounts]);
  const findAccountForClient = useCallback(
    (c: ClientGroup): ClientAccountRecord | null => {
      const byKey = accountByClientKey.get(c.key);
      if (byKey) return byKey;
      for (const l of c.leads) {
        if (l.clientAccountId) {
          const found = accountById.get(l.clientAccountId);
          if (found) return found;
        }
      }
      return null;
    },
    [accountByClientKey, accountById],
  );
  const b2bAccountsCount = useMemo(
    () => clientAccounts.filter((a) => isB2BAccountType(a.accountType)).length,
    [clientAccounts],
  );
  const recurringClientsCount = useMemo(
    () => allClients.filter((c) => c.leads.length >= 2).length,
    [allClients],
  );
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return allClients.filter((c) => {
      const acc = findAccountForClient(c);
      if (clientFilter === 'recurrentes' && c.leads.length < 2) return false;
      else if (clientFilter === 'b2b' && (!acc || !isB2BAccountType(acc.accountType))) return false;
      else if (
        clientFilter !== 'todos' &&
        clientFilter !== 'recurrentes' &&
        clientFilter !== 'b2b'
      ) {
        if (clientFilter === 'particular') {
          if (acc && acc.accountType !== 'particular') return false;
        } else if (!acc || acc.accountType !== clientFilter) {
          return false;
        }
      }
      if (q) {
        const hay = [
          c.name,
          acc?.displayName || '',
          acc?.legalName || '',
          acc?.taxId || '',
          c.email,
          c.phone,
          c.location,
          ...c.leads.map((l) => l.referenceId),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allClients, clientSearch, clientFilter, findAccountForClient]);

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

  const pendingPortalCount = useMemo(
    () => portalSubmissions.filter((s) => s.status === 'pendiente').length,
    [portalSubmissions],
  );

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
    {
      id: 'hoy',
      label: 'Hoy',
      icon: CalendarClock,
      badge: urgentCount + pendingPortalCount > 0 ? urgentCount + pendingPortalCount : undefined,
    },
    { id: 'solicitudes', label: 'Solicitudes', icon: Search, badge: leads.length || undefined },
    { id: 'clientes', label: 'Clientes / B2B', icon: Users, badge: allClients.length || undefined },
    { id: 'inmuebles', label: 'Inmuebles', icon: Home, badge: properties.length || undefined },
    {
      id: 'colaboradores',
      label: 'Colaboradores',
      icon: Building2,
      badge: collaborators.length || undefined,
    },
    { id: 'facturacion', label: 'Facturación', icon: Euro, badge: invoices.length || undefined },
    {
      id: 'contratos',
      label: 'Contratos',
      icon: FileText,
      badge: contractAlertsCount > 0 ? contractAlertsCount : undefined,
    },
    { id: 'analitica', label: 'Analítica', icon: BarChart3 },
    { id: 'equipo', label: 'Equipo y Auditoría', icon: Shield },
    ...(permissions.canManageConfig
      ? [{ id: 'web' as AdminTab, label: 'Web / Marca', icon: Palette }]
      : []),
  ];

  const activeTabMeta = tabs.find((t) => t.id === activeTab) || tabs[0];
  const mobilePrimaryTabIds: AdminTab[] = ['hoy', 'solicitudes', 'clientes', 'contratos'];
  const isMoreTabActive = !mobilePrimaryTabIds.includes(activeTab);

  const handleSelectTab = (tabId: AdminTab) => {
    setActiveTab(tabId);
    setMobileNavOpen(false);
  };

  const handleRefreshAll = () => {
    void loadLeads();
    void loadCollaborators();
    void loadContractsData();
    void loadCrmData();
    void loadExtraModules();
  };

  const isRefreshing = loadingLeads || loadingCollabs || loadingContracts || loadingCrm;

  const renderSidebarContent = (showCloseButton = false) => (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#14263D]/8 px-5 py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src={siteConfig.logoUrl}
            alt={siteConfig.brandName}
            className="h-9 w-auto max-w-[155px] object-contain"
          />
        </div>
        {showCloseButton && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Cerrar menú"
            className="cursor-pointer rounded-lg border border-[#14263D]/15 p-1.5 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Secciones del panel">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] transition-colors ${
                active
                  ? 'bg-[#eef5fb] font-semibold text-[#005AA7]'
                  : 'font-medium text-[#475569] hover:bg-[#F5F6F7] hover:text-[#14263D]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-[#005AA7]' : 'text-[#64748b]'}`}
                />
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.badge !== undefined && (
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    tab.id === 'hoy'
                      ? 'bg-[#C69A57] text-[#14263D]'
                      : tab.id === 'contratos'
                        ? 'bg-[#fef2f2] text-[#9b1c1c]'
                        : active
                          ? 'bg-[#005AA7]/12 text-[#005AA7]'
                          : 'bg-[#14263D]/8 text-[#475569]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account & footer links */}
      <div className="space-y-1 border-t border-[#14263D]/10 px-3 py-3.5">
        <p
          className="truncate px-3 pb-1.5 text-[11px] font-medium text-[#64748b]"
          title={user.email || ''}
        >
          {user.email}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#475569] transition-colors hover:bg-[#F5F6F7] hover:text-[#14263D]"
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-[#64748b]" />
          Ver web pública
        </button>
        <button
          type="button"
          onClick={() => void signOutUser()}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-[#475569] transition-colors hover:bg-[#fef2f2] hover:text-[#9b1c1c]"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F5F6F7] text-[#14263D]">
      {/* Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-[#14263D]/10 bg-white lg:block print:hidden">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de administración"
        >
          <div
            className="fixed inset-0 bg-[#0e1b2c]/50 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] border-r border-[#14263D]/10 bg-white shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Right Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#14263D]/10 bg-white/95 backdrop-blur-xs print:hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Abrir menú"
                className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#14263D]/15 bg-white p-2 text-[#14263D] hover:bg-[#F5F6F7] lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-[#64748b]">
                  Administración · {siteConfig.brandName}
                </p>
                <h1 className="truncate text-lg font-bold leading-tight text-[#14263D]">
                  {activeTabMeta.label}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTemplatesModal(true)}
                title="Plantillas WhatsApp"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#14263D]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] sm:px-3"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-[#005AA7]" />
                <span className="hidden sm:inline">Plantillas WA</span>
              </button>
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={isRefreshing}
                title="Actualizar datos"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#14263D]/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] disabled:opacity-60 sm:px-3"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Actualizar</span>
              </button>
              <PWAInstallButton label="Instalar panel" showManualFallback />
              <button
                type="button"
                onClick={onClose}
                className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-[#14263D]/15 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7] sm:inline-flex"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#64748b]" />
                Web pública
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8 print:hidden">
          {/* Toast feedback (floating above drawers) */}
          {toast && (
          <div className="fixed bottom-5 right-5 z-[60] flex max-w-md items-center justify-between gap-3 border border-[#15803d]/40 bg-[#f4fbf6] px-4 py-3 text-xs font-semibold text-[#15803d] shadow-lg">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Cerrar notificación"
              className="cursor-pointer p-0.5 hover:bg-[#15803d]/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {userRole === 'lectura' && (
          <div className="mb-4 flex items-center gap-2 border border-[#14263D]/20 bg-[#F5F6F7] px-4 py-2.5 text-xs font-medium text-[#14263D]">
            <Shield className="h-4 w-4 shrink-0 text-[#5a6470]" />
            <span>
              Modo de solo lectura: puedes consultar la información, pero no guardar cambios ni
              emitir documentos con este rol.
            </span>
          </div>
        )}

        {/* Load errors */}
        {(leadsError || collabsError || contractsError) && (
          <div className="mb-4 border border-[#9b1c1c]/25 bg-[#fef2f2] px-4 py-3 text-xs font-semibold text-[#9b1c1c]">
            {leadsError || collabsError || contractsError}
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
          <>
            <PortalSubmissionsPanel
              submissions={portalSubmissions}
              canEditOps={permissions.canEditOps}
              onOpenLeadById={(leadId) => {
                const found = leads.find((l) => l.id === leadId);
                if (found) setSelectedLead(found);
              }}
              onUpdated={() => void loadPortalAndTokens()}
              onNotify={showToast}
            />
            <Suspense fallback={<AdminSectionFallback label="Cargando agenda..." />}>
              <AgendaView
                leads={leads}
                collaborators={collaborators}
                contracts={contracts}
                protections={protections}
                portalSubmissions={portalSubmissions}
                approvalTokens={approvalTokens}
                opsSettings={opsSettings}
                onOpenLead={setSelectedLead}
                onOpenCollab={setSelectedCollab}
                onOpenContract={(c) => setSelectedContractId(c.id)}
                onOpenContractsTab={() => setActiveTab('contratos')}
              />
            </Suspense>
          </>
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
                              {lead.propertyLabel ? ` · ${lead.propertyLabel}` : ''}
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
                                {lead.commissionBillingType === 'efectivo' ? ' · Histórico s/f' : ''}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="border border-[#14263D]/12 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Clientes únicos
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{allClients.length}</p>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">
                  {recurringClientsCount} recurrentes (2+ obras)
                </p>
              </div>
              <div className="border border-[#14263D]/20 bg-[#eef2f6] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#14263D]">
                  Valor contratado
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
                  {formatEur(allClients.reduce((s, c) => s + c.totalContracted, 0))}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6470] tabular-nums">
                  Presup.: {formatEur(allClients.reduce((s, c) => s + c.totalQuoted, 0))}
                </p>
              </div>
              <div className="border border-[#005AA7]/25 bg-[#f4f8fc] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#005AA7]">
                  Cobrado colaboradores
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#005AA7]">
                  {formatEur(allClients.reduce((s, c) => s + c.totalCollabCollected, 0))}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">Pagos reales registrados</p>
              </div>
              <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8a6328]">
                  Comisión generada
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-[#14263D]">
                  {formatEur(allClients.reduce((s, c) => s + c.totalCommissionConfirmed, 0))}
                </p>
                <p className="mt-0.5 text-[11px] tabular-nums text-[#8a6328]">
                  Devengada: {formatEur(allClients.reduce((s, c) => s + c.totalAccruedCommission, 0))}
                </p>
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
                  onChange={(e) => setClientFilter(e.target.value as typeof clientFilter)}
                  className="border border-[#14263D]/20 bg-white px-2.5 py-2 text-xs font-medium"
                >
                  <option value="todos">Todos los clientes</option>
                  <option value="recurrentes">Solo recurrentes (2+)</option>
                  <option value="b2b">Cuentas profesionales (B2B · {b2bAccountsCount})</option>
                  {CLIENT_ACCOUNT_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {CLIENT_ACCOUNT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAccountModalState({ prefill: { accountType: 'inmobiliaria' } })}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/35 bg-[#e6f0fa] px-3 py-2 text-xs font-semibold text-[#005AA7] hover:bg-[#d8e8f8]"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Nueva cuenta B2B
                </button>
                <button
                  type="button"
                  onClick={() => exportClientsToCsv(filteredClients, siteConfig.brandName)}
                  disabled={filteredClients.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Exportar CSV
                </button>
              </div>
            </div>

            {b2bAccountsCount > 0 && (
              <div className="flex flex-wrap items-center gap-2 border border-[#005AA7]/20 bg-[#f4f8fc] px-4 py-2.5 text-xs">
                <span className="font-bold text-[#005AA7]">
                  Cuentas registradas ({clientAccounts.length}):
                </span>
                {clientAccounts.slice(0, 8).map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountModalState({ account: acc })}
                    className={`cursor-pointer border px-2 py-0.5 text-[11px] font-semibold hover:opacity-80 ${CLIENT_ACCOUNT_TYPE_STYLES[acc.accountType]}`}
                  >
                    {acc.displayName} ({CLIENT_ACCOUNT_TYPE_LABELS[acc.accountType]})
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-x-auto border border-[#14263D]/12 bg-white">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="border-b border-[#14263D]/12 bg-[#F5F6F7] text-[11px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  <tr>
                    <th className="px-4 py-3">Cliente / Cuenta</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Última zona</th>
                    <th className="px-4 py-3 text-center">Obras / Inm.</th>
                    <th className="px-4 py-3 text-right">Presupuestado</th>
                    <th className="px-4 py-3 text-right">Contratado</th>
                    <th className="px-4 py-3 text-right">Cobrado colab.</th>
                    <th className="px-4 py-3 text-right">Comisión gen.</th>
                    <th className="px-4 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#14263D]/10">
                  {filteredClients.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-[#5a6470]">
                        No se encontraron clientes.
                      </td>
                    </tr>
                  ) : (
                    filteredClients.map((client) => {
                      const acc = findAccountForClient(client);
                      const propCount = properties.filter(
                        (p) =>
                          (acc && p.clientAccountId === acc.id) ||
                          (p.clientGroupKey && p.clientGroupKey === client.key),
                      ).length;
                      return (
                        <tr
                          key={client.key}
                          onClick={() => setSelectedClientKey(client.key)}
                          className="cursor-pointer transition-colors hover:bg-[#F5F6F7]"
                        >
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#14263D]">
                                {acc?.displayName || client.name}
                              </span>
                              {acc && (
                                <span
                                  className={`border px-1.5 py-0.5 text-[9px] font-bold ${CLIENT_ACCOUNT_TYPE_STYLES[acc.accountType]}`}
                                >
                                  {CLIENT_ACCOUNT_TYPE_LABELS[acc.accountType]}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#5a6470]">
                              Última: {formatShortDate(client.latestDate)}
                              {acc?.taxId ? ` · ${acc.taxId}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#333333]">
                            <div>{acc?.primaryPhone || client.phone}</div>
                            <div className="text-[11px] text-[#5a6470]">
                              {acc?.primaryEmail || client.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#333333]">
                            {acc?.location || client.location}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`inline-block border px-2 py-0.5 font-bold tabular-nums ${
                                  client.leads.length >= 2
                                    ? 'border-[#005AA7]/30 bg-[#e6f0fa] text-[#005AA7]'
                                    : 'border-[#14263D]/15 bg-[#F5F6F7] text-[#14263D]'
                                }`}
                              >
                                {client.leads.length}
                              </span>
                              {propCount > 0 && (
                                <span
                                  title="Inmuebles registrados"
                                  className="inline-flex items-center gap-0.5 border border-[#C69A57]/40 bg-[#faf7f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#8a6328]"
                                >
                                  <Home className="h-2.5 w-2.5" />
                                  {propCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#333333]">
                            {formatEur(client.totalQuoted)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                            {formatEur(client.totalContracted)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[#005AA7]">
                            {formatEur(client.totalCollabCollected)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums text-[#14263D]">
                            <div>{formatEur(client.totalCommissionConfirmed)}</div>
                            {client.totalAccruedCommission > 0 && (
                              <div className="text-[10px] font-normal text-[#8a6328]">
                                Dev.: {formatEur(client.totalAccruedCommission)}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setRepeatTarget({
                                  name: acc?.displayName || client.name,
                                  phone: acc?.primaryPhone || client.phone,
                                  email: acc?.primaryEmail || client.email,
                                  location: acc?.location || client.location,
                                  clientAccountId: acc?.id,
                                  clientGroupKey: client.key,
                                });
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                            >
                              <Plus className="h-3 w-3" />
                              Nueva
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
        )}

        {activeTab === 'inmuebles' && (
          <Suspense fallback={<AdminSectionFallback label="Cargando inmuebles..." />}>
            <PropertiesView
              properties={properties}
              accounts={clientAccounts}
              leads={leads}
              brandName={siteConfig.brandName}
              onAddProperty={() => setPropertyModalState({})}
              onEditProperty={(prop) => setPropertyModalState({ property: prop })}
              onCreateProjectForProperty={(prop) => {
                const linkedAcc = prop.clientAccountId
                  ? accountById.get(prop.clientAccountId)
                  : undefined;
                setRepeatTarget({
                  name: linkedAcc?.displayName || prop.clientName || prop.ownerName || prop.label,
                  phone: linkedAcc?.primaryPhone || prop.ownerContact || '',
                  email: linkedAcc?.primaryEmail || '',
                  location: prop.city,
                  clientAccountId: prop.clientAccountId,
                  propertyId: prop.id,
                  propertyLabel: `${prop.propertyCode} · ${prop.label}`,
                  clientGroupKey: prop.clientGroupKey,
                });
              }}
              onOpenLead={setSelectedLead}
            />
          </Suspense>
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
                            {(c.defaultFixedFee !== undefined ||
                              c.defaultCommissionPercent !== undefined) && (
                              <div className="mt-0.5 text-[10px] text-[#5a6470] tabular-nums">
                                Hab.:{' '}
                                {c.defaultFixedFee !== undefined ? `${c.defaultFixedFee} € + ` : ''}
                                {c.defaultCommissionPercent !== undefined
                                  ? `${c.defaultCommissionPercent}%`
                                  : '—'}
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
          <Suspense fallback={<AdminSectionFallback label="Cargando facturación..." />}>
            <BillingView
              leads={leads}
              collaborators={collaborators}
              contracts={contracts}
              invoices={invoices}
              opsSettings={opsSettings}
              defaultIrpfRate={
                privateCommissionConfig?.defaultIrpfRate ??
                siteConfig.commissionConfig?.defaultIrpfRate ??
                0
              }
              canManageBilling={permissions.canManageBilling}
              onNewInvoice={() => setInvoiceModalState({ series: 'ordinaria' })}
              onCreateInvoiceForEntry={(payload) =>
                setInvoiceModalState({
                  series: 'ordinaria',
                  prefillLead: payload.lead,
                  prefillCollab: payload.collab,
                  prefillAmount: payload.amount,
                  prefillConcept: payload.concept,
                  prefillPaymentId: payload.paymentId,
                  prefillIsRemainder: payload.isRemainder,
                })
              }
              onEditDraft={(inv) => setInvoiceModalState({ series: inv.series, draftInvoice: inv })}
              onRectifyInvoice={(inv) =>
                setInvoiceModalState({ series: 'rectificativa', rectifyInvoice: inv })
              }
              onInvoicesChanged={() => void loadInvoices()}
              onNotify={showToast}
              onOpenLead={setSelectedLead}
              onLeadUpdated={(next) => {
                setLeads((prev) => prev.map((l) => (l.id === next.id ? next : l)));
                showToast(`Factura actualizada en ${next.referenceId}.`);
              }}
            />
          </Suspense>
        )}

        {activeTab === 'contratos' && (
          <Suspense fallback={<AdminSectionFallback label="Cargando contratos..." />}>
            <ContractsView
              contracts={contracts}
              templates={contractTemplates}
              protections={protections}
              collaborators={collaborators}
              leads={leads}
              loading={loadingContracts}
              adminEmail={user.email || ''}
              onReload={loadContractsData}
              onOpenGenerator={(opts) => setGeneratorState(opts || {})}
              onOpenContract={(c) => setSelectedContractId(c.id)}
              onToast={showToast}
            />
          </Suspense>
        )}

        {activeTab === 'analitica' && (
          <Suspense fallback={<AdminSectionFallback label="Cargando analítica..." />}>
            <AnalyticsView leads={leads} collaborators={collaborators} />
          </Suspense>
        )}

        {activeTab === 'equipo' && userRole && (
          <Suspense fallback={<AdminSectionFallback label="Cargando equipo..." />}>
            <TeamAuditView
              currentEmail={user.email || ''}
              currentRole={userRole}
              permissions={permissions}
              onNotify={showToast}
            />
          </Suspense>
        )}

        {activeTab === 'web' && permissions.canManageConfig && (
          <Suspense fallback={<AdminSectionFallback label="Cargando configuración..." />}>
            <SiteConfigView
              actorEmail={user.email || ''}
              actorRole={userRole || ''}
              onNotify={showToast}
              onCommissionConfigSaved={setPrivateCommissionConfig}
              onOpenWhiteLabelWizard={() => setShowWhiteLabelWizard(true)}
              onDataPurged={() => {
                setSelectedLead(null);
                setSelectedCollab(null);
                setSelectedContractId(null);
                void loadLeads();
                void loadCollaborators();
                void loadContractsData();
                void loadExtraModules();
              }}
            />
          </Suspense>
        )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navegación rápida móvil"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#14263D]/10 bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xs lg:hidden print:hidden"
      >
        {(
          [
            { id: 'hoy' as AdminTab, label: 'Hoy', icon: CalendarClock },
            { id: 'solicitudes' as AdminTab, label: 'Solicitudes', icon: Search },
            { id: 'clientes' as AdminTab, label: 'Clientes', icon: Users },
            { id: 'contratos' as AdminTab, label: 'Contratos', icon: FileText },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition-colors ${
                active ? 'text-[#005AA7]' : 'text-[#64748b]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label}</span>
              {item.id === 'hoy' && urgentCount + pendingPortalCount > 0 && (
                <span className="absolute right-3 top-1.5 h-2 w-2 rounded-full bg-[#C69A57]" />
              )}
              {item.id === 'contratos' && contractAlertsCount > 0 && (
                <span className="absolute right-3 top-1.5 h-2 w-2 rounded-full bg-[#9b1c1c]" />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold transition-colors ${
            isMoreTabActive ? 'text-[#005AA7]' : 'text-[#64748b]'
          }`}
        >
          <Menu className="h-4 w-4" />
          <span>Más</span>
        </button>
      </nav>

      {/* Modals & Drawers (lazy-loaded on demand) */}
      <Suspense fallback={<AdminOverlayFallback />}>
      {selectedLead && (
        <LeadDetailDrawer
          lead={selectedLead}
          collaborators={collaborators}
          waTemplates={waTemplates}
          accounts={clientAccounts}
          properties={properties}
          contracts={contracts}
          protections={protections}
          adminEmail={user?.email || undefined}
          userRole={userRole || 'admin'}
          opsSettings={opsSettings}
          approvalTokens={approvalTokens}
          onTokenCreated={() => void loadExtraModules()}
          onIssueInvoice={(l, c) =>
            setInvoiceModalState({
              series: 'ordinaria',
              prefillLead: l,
              prefillCollab: c,
            })
          }
          onCollabUpdated={(next) => {
            setCollaborators((prev) => prev.map((c) => (c.id === next.id ? next : c)));
          }}
          onNotify={showToast}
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
              clientAccountId: lead.clientAccountId,
              propertyId: lead.propertyId,
              propertyLabel: lead.propertyLabel,
            });
          }}
          onOpenQuickClose={(lead) => {
            setSelectedLead(null);
            setQuickCloseLead(lead);
          }}
          onCreatePropertyForLead={(lead) => {
            setPropertyModalState({
              prefill: {
                clientAccountId: lead.clientAccountId,
                clientName: lead.name,
                city: lead.location,
                ownerName: lead.name,
              },
            });
          }}
          onOpenContract={(c) => setSelectedContractId(c.id)}
          onGenerateContract={(opts) => setGeneratorState(opts)}
          onOpenProtection={(opts) => setProtectionModalState(opts)}
          onClose={() => setSelectedLead(null)}
        />
      )}

      {selectedCollab && (
        <CollabDetailDrawer
          collab={selectedCollab}
          leads={leads}
          waTemplates={waTemplates}
          contracts={contracts}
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
          onOpenContract={(c) => setSelectedContractId(c.id)}
          onGenerateContract={(collab) =>
            setGeneratorState({ type: 'contrato_marco', collaboratorId: collab.id })
          }
          onNotify={showToast}
          publicBaseUrl={opsSettings.publicBaseUrl}
          onClose={() => setSelectedCollab(null)}
        />
      )}

      {selectedClient && (
        <ClientDetailDrawer
          client={selectedClient}
          account={findAccountForClient(selectedClient)}
          properties={properties}
          contracts={contracts}
          protections={protections}
          onOpenLead={(lead) => {
            setSelectedClientKey(null);
            setSelectedLead(lead);
          }}
          onOpenContract={(c) => setSelectedContractId(c.id)}
          onOpenRepeat={(client) => {
            const acc = findAccountForClient(client);
            setRepeatTarget({
              name: acc?.displayName || client.name,
              phone: acc?.primaryPhone || client.phone,
              email: acc?.primaryEmail || client.email,
              location: acc?.location || client.location,
              clientAccountId: acc?.id,
              clientGroupKey: client.key,
            });
          }}
          onCreateAccount={(client) =>
            setAccountModalState({
              prefill: {
                displayName: client.name,
                primaryEmail: client.email,
                primaryPhone: client.phone,
                location: client.location,
                clientGroupKey: client.key,
                accountType: 'particular',
              },
            })
          }
          onEditAccount={(acc) => setAccountModalState({ account: acc })}
          onAddProperty={(client, acc) =>
            setPropertyModalState({
              prefill: {
                clientAccountId: acc?.id,
                clientGroupKey: client.key,
                clientName: acc?.displayName || client.name,
                city: acc?.location || client.location,
              },
            })
          }
          onEditProperty={(prop) => setPropertyModalState({ property: prop })}
          onCreateProjectForProperty={(prop, client) => {
            const acc = findAccountForClient(client);
            setRepeatTarget({
              name: acc?.displayName || client.name,
              phone: acc?.primaryPhone || client.phone,
              email: acc?.primaryEmail || client.email,
              location: prop.city,
              clientAccountId: prop.clientAccountId || acc?.id,
              propertyId: prop.id,
              propertyLabel: `${prop.propertyCode} · ${prop.label}`,
              clientGroupKey: client.key,
            });
          }}
          onClose={() => setSelectedClientKey(null)}
        />
      )}

      {accountModalState && (
        <ClientAccountModal
          existingAccounts={clientAccounts}
          account={accountModalState.account}
          prefill={accountModalState.prefill}
          adminEmail={user.email || ''}
          onSaved={(saved) => {
            setAccountModalState(null);
            showToast(`Cuenta ${saved.accountNumber} guardada (${saved.displayName}).`);
            void loadCrmData();
          }}
          onDeleted={(accountId) => {
            setClientAccounts((prev) => prev.filter((a) => a.id !== accountId));
            setAccountModalState(null);
            showToast('Cuenta eliminada.');
          }}
          onClose={() => setAccountModalState(null)}
        />
      )}

      {propertyModalState && (
        <PropertyModal
          existingProperties={properties}
          accounts={clientAccounts}
          property={propertyModalState.property}
          prefill={propertyModalState.prefill}
          adminEmail={user.email || ''}
          onSaved={(saved) => {
            setPropertyModalState(null);
            showToast(`Inmueble ${saved.propertyCode} guardado (${saved.label}).`);
            void loadCrmData();
          }}
          onDeleted={(propertyId) => {
            setProperties((prev) => prev.filter((p) => p.id !== propertyId));
            setPropertyModalState(null);
            showToast('Inmueble eliminado.');
          }}
          onClose={() => setPropertyModalState(null)}
        />
      )}

      {selectedContract && (
        <ContractDetailDrawer
          contract={selectedContract}
          allContracts={contracts}
          collaborators={collaborators}
          adminEmail={user.email || ''}
          approvalTokens={approvalTokens}
          opsSettings={opsSettings}
          onTokenCreated={() => void loadExtraModules()}
          onNotify={showToast}
          onUpdated={(msg) => {
            if (msg) showToast(msg);
            void loadContractsData();
          }}
          onDeleted={(contractId) => {
            setContracts((prev) => prev.filter((c) => c.id !== contractId));
            setSelectedContractId(null);
            showToast('Contrato eliminado.');
          }}
          onClose={() => setSelectedContractId(null)}
        />
      )}

      {generatorState && (
        <ContractGeneratorModal
          existingContracts={contracts}
          templates={contractTemplates}
          collaborators={collaborators}
          leads={leads}
          adminEmail={user.email || ''}
          initialType={generatorState.type}
          initialCollaboratorId={generatorState.collaboratorId}
          initialLeadId={generatorState.leadId}
          onCreated={(_contractId, contractNumber) => {
            setGeneratorState(null);
            showToast(`Documento ${contractNumber} generado.`);
            void loadContractsData();
          }}
          onClose={() => setGeneratorState(null)}
        />
      )}

      {protectionModalState && (
        <CommercialProtectionModal
          existingProtections={protections}
          protection={protectionModalState.record || null}
          collaborators={collaborators}
          leads={leads}
          contracts={contracts}
          adminEmail={user.email || ''}
          initialLeadId={protectionModalState.leadId}
          initialCollaboratorId={protectionModalState.collaboratorId}
          onSaved={() => {
            setProtectionModalState(null);
            showToast('Protección comercial guardada.');
            void loadContractsData();
          }}
          onClose={() => setProtectionModalState(null)}
        />
      )}

      {printLead && <PrintSheetModal lead={printLead} onClose={() => setPrintLead(null)} />}

      {quickCloseLead && (
        <QuickCloseLeadModal
          lead={quickCloseLead}
          collaborators={collaborators}
          adminEmail={user?.email || undefined}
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
          properties={properties.filter((p) => {
            if (repeatTarget.propertyId && p.id === repeatTarget.propertyId) return true;
            if (repeatTarget.clientAccountId && p.clientAccountId === repeatTarget.clientAccountId)
              return true;
            if (repeatTarget.clientGroupKey && p.clientGroupKey === repeatTarget.clientGroupKey)
              return true;
            return !repeatTarget.clientAccountId && !repeatTarget.clientGroupKey;
          })}
          previousCollaborators={(() => {
            const matched = leads.filter(
              (l) =>
                (repeatTarget.clientAccountId &&
                  l.clientAccountId === repeatTarget.clientAccountId) ||
                (repeatTarget.email &&
                  l.email.toLowerCase() === repeatTarget.email.toLowerCase()),
            );
            return Array.from(
              new Set(matched.map((l) => l.collaboratorName?.trim()).filter(Boolean) as string[]),
            );
          })()}
          onCreated={(refId) => {
            setRepeatTarget(null);
            showToast(`Nuevo proyecto creado: ${refId}`);
            void loadLeads();
          }}
          onClose={() => setRepeatTarget(null)}
        />
      )}

      {showTemplatesModal && (
        <TemplatesModal
          templates={waTemplates}
          canEditOps={permissions.canEditOps}
          onSave={(next) => {
            setWaTemplates(next);
            showToast('Plantillas de WhatsApp guardadas para todo el equipo.');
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

      {showWhiteLabelWizard && (
        <WhiteLabelWizardModal
          settings={opsSettings}
          onSettingsSaved={(next) => {
            setOpsSettings(next);
            showToast('Configuración de marca blanca guardada.');
          }}
          onCommissionConfigSaved={setPrivateCommissionConfig}
          onClose={() => setShowWhiteLabelWizard(false)}
        />
      )}

      {invoiceModalState && (
        <IssueInvoiceModal
          series={invoiceModalState.series}
          prefillLead={invoiceModalState.prefillLead}
          prefillCollab={invoiceModalState.prefillCollab}
          prefillAmount={invoiceModalState.prefillAmount}
          prefillConcept={invoiceModalState.prefillConcept}
          rectifyInvoice={invoiceModalState.rectifyInvoice}
          draftInvoice={invoiceModalState.draftInvoice}
          collaborators={collaborators}
          leads={leads}
          defaultVatRate={
            privateCommissionConfig?.defaultVatRate ?? siteConfig.commissionConfig?.defaultVatRate ?? 21
          }
          defaultIrpfRate={
            privateCommissionConfig?.defaultIrpfRate ??
            siteConfig.commissionConfig?.defaultIrpfRate ??
            0
          }
          defaultDueDays={opsSettings.paymentDueDays || 15}
          adminEmail={user.email || ''}
          onIssued={(inv) => {
            const modalSnapshot = invoiceModalState;
            setInvoiceModalState(null);
            const syncLinkedLead = async () => {
              if (
                inv.status === 'borrador' ||
                inv.series !== 'ordinaria' ||
                !modalSnapshot.prefillLead
              ) {
                return false;
              }
              const lead = modalSnapshot.prefillLead;
              const issuedBase = Math.round(Math.abs(inv.baseAmount) * 100) / 100;
              const today = getTodayMadridIso();
              const isPartialByAmount =
                typeof lead.commissionAmount === 'number' &&
                lead.commissionAmount > 0 &&
                issuedBase < lead.commissionAmount - 0.01;
              const usePaymentsList =
                Boolean(modalSnapshot.prefillPaymentId) ||
                Boolean(modalSnapshot.prefillIsRemainder) ||
                isPartialByAmount;

              if (usePaymentsList) {
                const currentPayments = parseCommissionPayments(lead.commissionPaymentsJson);
                let nextPayments: CommissionPayment[];
                if (modalSnapshot.prefillPaymentId) {
                  nextPayments = currentPayments.map((p) =>
                    p.id === modalSnapshot.prefillPaymentId
                      ? { ...p, status: 'facturada', invoiceNumber: inv.invoiceNumber }
                      : p,
                  );
                } else {
                  nextPayments = [
                    ...currentPayments,
                    {
                      id: createClientItemId('pag'),
                      date: inv.issueDate || today,
                      amount: issuedBase,
                      billingType: 'facturable',
                      paymentMethod: inv.paymentMethod || lead.commissionPaymentMethod || 'transferencia',
                      status: 'facturada',
                      invoiceNumber: inv.invoiceNumber,
                      note: modalSnapshot.prefillIsRemainder
                        ? 'Resto certificado facturado en panel'
                        : 'Factura parcial emitida desde panel',
                    },
                  ];
                }
                const serialized = serializeCommissionPayments(nextPayments);
                const overall = deriveOverallCommissionStatus(
                  lead.commissionAmount,
                  nextPayments,
                  'facturada',
                );
                await updateAdminLead(lead.id, {
                  referenceId: lead.referenceId,
                  commissionPaymentsJson: serialized,
                  commissionStatus: overall,
                });
                const updatedLead: LeadRecord = {
                  ...lead,
                  commissionPaymentsJson: serialized,
                  commissionStatus: overall,
                  updatedAt: new Date(),
                };
                setLeads((prev) => prev.map((l) => (l.id === lead.id ? updatedLead : l)));
                setSelectedLead((prev) => (prev?.id === lead.id ? updatedLead : prev));
              } else {
                await updateAdminLead(lead.id, {
                  referenceId: lead.referenceId,
                  commissionStatus: 'facturada',
                  commissionPaidDate: lead.commissionPaidDate || inv.issueDate || today,
                  invoiceNumber: inv.invoiceNumber,
                });
                const updatedLead: LeadRecord = {
                  ...lead,
                  commissionStatus: 'facturada',
                  commissionPaidDate: lead.commissionPaidDate || inv.issueDate || today,
                  invoiceNumber: inv.invoiceNumber,
                  updatedAt: new Date(),
                };
                setLeads((prev) => prev.map((l) => (l.id === lead.id ? updatedLead : l)));
                setSelectedLead((prev) => (prev?.id === lead.id ? updatedLead : prev));
              }
              return true;
            };

            if (inv.status === 'borrador') {
              showToast('Borrador de factura guardado (sin número asignado).');
            } else {
              void syncLinkedLead()
                .then((synced) => {
                  if (synced && modalSnapshot.prefillLead) {
                    showToast(
                      `Factura ${inv.invoiceNumber} emitida y vinculada a ${modalSnapshot.prefillLead.referenceId}.`,
                    );
                  } else {
                    showToast(`Factura ${inv.invoiceNumber} emitida correctamente.`);
                  }
                })
                .catch(() => {
                  showToast(
                    `Factura ${inv.invoiceNumber} emitida, pero no se pudo actualizar automáticamente la ficha de obra.`,
                  );
                });
            }
            void loadInvoices();
          }}
          onClose={() => setInvoiceModalState(null)}
        />
      )}
      </Suspense>

      <OfflineIndicator />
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
  const [defaultFixedFee, setDefaultFixedFee] = useState('');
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
    const parsedFixed = defaultFixedFee.trim()
      ? Number(defaultFixedFee.replace(',', '.'))
      : undefined;
    if (parsedFixed !== undefined && (!Number.isFinite(parsedFixed) || parsedFixed < 0)) {
      setError('La comisión fija debe ser un importe mayor o igual a 0 €.');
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
        defaultFixedFee: parsedFixed,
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
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">Comisión fija (€)</label>
            <input type="number" step="1" min={0} value={defaultFixedFee} onChange={(e) => setDefaultFixedFee(e.target.value)} placeholder="Opcional (si no, tramo global)" className={`${inputClass} tabular-nums`} />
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
