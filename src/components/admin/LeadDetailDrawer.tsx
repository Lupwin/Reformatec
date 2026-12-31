import {
  AlertTriangle,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  History,
  Home,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Paperclip,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Repeat,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BUDGET_OPTIONS, SERVICE_OPTIONS, TIMELINE_OPTIONS } from '../../config/site';
import {
  CLIENT_ACCOUNT_TYPE_LABELS,
  type ClientAccountRecord,
} from '../../services/clientAccountsStore';
import {
  type CollaboratorRecord,
  updateAdminCollaborator,
} from '../../services/collaboratorsStore';
import {
  PROPERTY_TYPE_LABELS,
  type PropertyRecord,
} from '../../services/propertiesStore';
import {
  ACTIVE_COMMISSION_STATUS_OPTIONS,
  buildCollaboratorSummary,
  CLOSURE_REASON_LABELS,
  CLOSURE_REASON_OPTIONS,
  type ClosureReason,
  COLLAB_PAYMENT_METHOD_LABELS,
  COLLAB_PAYMENT_METHOD_OPTIONS,
  type CollabPayment,
  type CollabPaymentMethod,
  type CommissionBillingType,
  COMMISSION_MODE_LABELS,
  COMMISSION_MODE_OPTIONS,
  type CommissionMode,
  type CommissionPayment,
  COMMISSION_STATUS_LABELS,
  type CommissionStatus,
  computeEffectiveCommission,
  createClientItemId,
  deleteAdminLead,
  deriveOverallCommissionStatus,
  getTodayMadridIso,
  INCIDENT_STATUS_LABELS,
  INCIDENT_STATUS_OPTIONS,
  type IncidentStatus,
  INCIDENT_TYPE_LABELS,
  INCIDENT_TYPE_OPTIONS,
  type IncidentType,
  isQuoteAddonApproved,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_OPTIONS,
  type LeadIncident,
  type LeadRecord,
  type LeadStatus,
  parseCollabPayments,
  parseCommissionPayments,
  parseLeadIncidents,
  parseProjectRoles,
  parseQuoteAddons,
  parseQuoteVersions,
  parseSentCollaborators,
  type ProjectRoles,
  QUOTE_ADDON_STATUS_LABELS,
  QUOTE_ADDON_STATUS_OPTIONS,
  QUOTE_ADDON_STATUS_STYLES,
  type QuoteAddon,
  type QuoteAddonStatus,
  type QuoteVersion,
  SENT_STATUS_LABELS,
  SENT_STATUS_OPTIONS,
  type SentCollaboratorEntry,
  type SentCollaboratorStatus,
  serializeCollabPayments,
  serializeCommissionPayments,
  serializeLeadIncidents,
  serializeProjectRoles,
  serializeQuoteAddons,
  serializeQuoteVersions,
  serializeSentCollaborators,
  sumLeadIncidents,
  sumQuoteAddons,
  updateAdminLead,
} from '../../services/leadsStore';
import { downloadProjectAnnexPdf } from '../../utils/annexPdf';
import {
  appendAuditEntries,
  buildCommissionSnapshot,
  computeHybridFromCollections,
  parseAuditLog,
  parseCommissionTermsSnapshot,
  resolveSuggestedTerms,
  round2,
  serializeCommissionTermsSnapshot,
  SNAPSHOT_SOURCE_LABELS,
} from '../../utils/commissions';
import { useSiteConfig } from '../SiteConfigProvider';
import {
  applyWaTemplate,
  formatDate,
  formatEur,
  formatPhoneForWa,
  getInsuranceStatus,
  SENT_STATUS_STYLES,
  type WaTemplatesConfig,
} from './adminUtils';

import { downloadContractPdf } from '../../utils/contractPdf';
import { CONTRACT_LOGO_URL } from '../../utils/contractTemplates';
import {
  type CommercialProtectionRecord,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_STYLES,
  CONTRACT_TYPE_SHORT_LABELS,
  type ContractRecord,
  type ContractType,
  formatDateEsShort,
  getEffectiveProtectionStatus,
  hasValidMarcoContractForCollab,
  PROTECTION_STATUS_LABELS,
  PROTECTION_STATUS_STYLES,
} from '../../utils/contractTemplates';
import { type AdminOperationalSettings } from '../../services/adminSettingsStore';
import {
  type ApprovalTokenRecord,
  markApprovalSynced,
} from '../../services/approvalsStore';
import { recordAuditLog } from '../../services/auditLogsStore';
import { syncLeadToPortalProject } from '../../services/portalStore';
import {
  computeComplianceSummary,
  computeMilestoneProgress,
  DEFAULT_MILESTONE_TEMPLATES,
  parseWorkMilestones,
  serializePublicMilestones,
  serializeWorkMilestones,
  TRAFFIC_LIGHT_STYLES,
  type WorkMilestone,
} from '../../utils/compliance';
import { ApprovalLinksCard } from './ApprovalLinksCard';
import { LeadNotificationsCard } from './LeadNotificationsCard';

interface LeadDetailDrawerProps {
  lead: LeadRecord;
  collaborators: CollaboratorRecord[];
  waTemplates: WaTemplatesConfig;
  accounts?: ClientAccountRecord[];
  properties?: PropertyRecord[];
  contracts?: ContractRecord[];
  protections?: CommercialProtectionRecord[];
  adminEmail?: string;
  userRole?: string;
  opsSettings?: AdminOperationalSettings;
  approvalTokens?: ApprovalTokenRecord[];
  onTokenCreated?: () => void;
  onIssueInvoice?: (lead: LeadRecord, collab?: CollaboratorRecord) => void;
  onCollabUpdated?: (next: CollaboratorRecord) => void;
  onNotify?: (msg: string) => void;
  onUpdated: (next: LeadRecord) => void;
  onDeleted: (leadId: string) => void;
  onOpenPrint: (lead: LeadRecord) => void;
  onOpenRepeat: (lead: LeadRecord) => void;
  onOpenQuickClose?: (lead: LeadRecord) => void;
  onOpenContract?: (contract: ContractRecord) => void;
  onCreatePropertyForLead?: (lead: LeadRecord) => void;
  onGenerateContract?: (opts: {
    type: ContractType;
    collaboratorId?: string;
    leadId: string;
  }) => void;
  onOpenProtection?: (opts: {
    leadId: string;
    collaboratorId?: string;
    record?: CommercialProtectionRecord;
  }) => void;
  onClose: () => void;
}

export function LeadDetailDrawer({
  lead,
  collaborators,
  waTemplates,
  accounts = [],
  properties = [],
  contracts = [],
  protections = [],
  adminEmail,
  userRole = 'admin',
  opsSettings,
  approvalTokens = [],
  onTokenCreated,
  onIssueInvoice,
  onCollabUpdated,
  onNotify,
  onUpdated,
  onDeleted,
  onOpenPrint,
  onOpenRepeat,
  onOpenQuickClose,
  onOpenContract,
  onCreatePropertyForLead,
  onGenerateContract,
  onOpenProtection,
  onClose,
}: LeadDetailDrawerProps) {
  const { config: siteConfig } = useSiteConfig();
  const initialSnapshot = useMemo(
    () => parseCommissionTermsSnapshot(lead.commissionTermsSnapshotJson),
    [lead.commissionTermsSnapshotJson],
  );
  const [status, setStatus] = useState<LeadStatus>(lead.status);
  const [closureReason, setClosureReason] = useState<ClosureReason | ''>(lead.closureReason || '');
  const [collaboratorId, setCollaboratorId] = useState<string>(lead.collaboratorId || '');
  const [collaboratorName, setCollaboratorName] = useState<string>(lead.collaboratorName || '');
  const [quoteAmount, setQuoteAmount] = useState<string>(
    lead.quoteAmount !== undefined ? String(lead.quoteAmount) : '',
  );
  const [commissionPercent, setCommissionPercent] = useState<string>(
    lead.commissionPercent !== undefined ? String(lead.commissionPercent) : '',
  );
  const [commissionStatus, setCommissionStatus] = useState<CommissionStatus>(
    lead.commissionStatus || 'pendiente_devengo',
  );
  const [commissionBillingType] = useState<CommissionBillingType>(
    lead.commissionBillingType === 'efectivo' ? 'efectivo' : 'facturable',
  );
  const [commissionPaymentMethod, setCommissionPaymentMethod] = useState<CollabPaymentMethod>(
    lead.commissionPaymentMethod || 'transferencia',
  );
  const [overrideExpiredInsurance, setOverrideExpiredInsurance] = useState(false);
  const [overrideMissingMarco, setOverrideMissingMarco] = useState(false);
  const [missingMarcoReason, setMissingMarcoReason] = useState('');
  const [commissionPaidDate, setCommissionPaidDate] = useState<string>(
    lead.commissionPaidDate || '',
  );
  const [invoiceNumber, setInvoiceNumber] = useState<string>(lead.invoiceNumber || '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState<string>(lead.nextFollowUpDate || '');
  const [notes, setNotes] = useState<string>(lead.notes || '');

  // Quote add-ons (extras) & partial commission payments
  const [quoteAddons, setQuoteAddons] = useState<QuoteAddon[]>(() =>
    parseQuoteAddons(lead.quoteAddonsJson),
  );
  const [newAddonConcept, setNewAddonConcept] = useState('');
  const [newAddonAmount, setNewAddonAmount] = useState('');
  const [newAddonDate, setNewAddonDate] = useState(() => getTodayMadridIso());
  const [newAddonStatus, setNewAddonStatus] = useState<QuoteAddonStatus>('solicitada');
  const [newAddonRequestedBy, setNewAddonRequestedBy] = useState('');
  const [newAddonDescription, setNewAddonDescription] = useState('');
  const [newAddonClientApproved, setNewAddonClientApproved] = useState(false);
  const [newAddonCollabAccepted, setNewAddonCollabAccepted] = useState(false);

  // Client Account, Property & 7-Role Project Matrix
  const [clientAccountId, setClientAccountId] = useState(lead.clientAccountId || '');
  const [propertyId, setPropertyId] = useState(lead.propertyId || '');
  const [projectRoles, setProjectRoles] = useState<ProjectRoles>(() =>
    parseProjectRoles(lead.projectRolesJson),
  );
  const [showRolesEditor, setShowRolesEditor] = useState(false);

  // Work milestones & photos
  const [milestones, setMilestones] = useState<WorkMilestone[]>(() =>
    parseWorkMilestones(lead.milestonesJson),
  );
  const [newMsPhase, setNewMsPhase] = useState('Obra');
  const [newMsTitle, setNewMsTitle] = useState('');
  const [publicNoteDraft, setPublicNoteDraft] = useState('');
  const [syncingPortalLead, setSyncingPortalLead] = useState(false);

  const [commissionPayments, setCommissionPayments] = useState<CommissionPayment[]>(() =>
    parseCommissionPayments(lead.commissionPaymentsJson),
  );

  // Project dates, commission mode, snapshot, override reason, versions, collaborator collections, incidents & acquisition cost
  const [assignedDate, setAssignedDate] = useState<string>(lead.assignedDate || '');
  const [acceptedQuoteDate, setAcceptedQuoteDate] = useState<string>(lead.acceptedQuoteDate || '');
  const [commissionMode, setCommissionMode] = useState<CommissionMode>(
    lead.commissionMode || 'hibrida',
  );
  const [commissionTierLabel, setCommissionTierLabel] = useState<string>(
    lead.commissionTierLabel || '',
  );
  const [commissionFixedAmount, setCommissionFixedAmount] = useState<string>(
    lead.commissionFixedAmount !== undefined ? String(lead.commissionFixedAmount) : '',
  );
  const [commissionOverrideReason, setCommissionOverrideReason] = useState<string>(
    lead.commissionOverrideReason || initialSnapshot?.overrideReason || '',
  );
  const [lockedSnapshotJson, setLockedSnapshotJson] = useState<string>(
    lead.commissionTermsSnapshotJson || '',
  );
  const [acquisitionCost, setAcquisitionCost] = useState<string>(
    lead.acquisitionCost !== undefined ? String(lead.acquisitionCost) : '',
  );
  const [auditLogJson, setAuditLogJson] = useState<string>(lead.auditLogJson || '');
  const [showAuditLog, setShowAuditLog] = useState(false);

  const [quoteVersions, setQuoteVersions] = useState<QuoteVersion[]>(() =>
    parseQuoteVersions(lead.quoteVersionsJson),
  );
  const [newVersionLabel, setNewVersionLabel] = useState('');
  const [newVersionDate, setNewVersionDate] = useState(() => getTodayMadridIso());
  const [newVersionAmount, setNewVersionAmount] = useState('');
  const [newVersionNote, setNewVersionNote] = useState('');

  const [collabPayments, setCollabPayments] = useState<CollabPayment[]>(() =>
    parseCollabPayments(lead.collabPaymentsJson),
  );
  const [newCollabPayDate, setNewCollabPayDate] = useState(() => getTodayMadridIso());
  const [newCollabPayAmount, setNewCollabPayAmount] = useState('');
  const [newCollabPayBase, setNewCollabPayBase] = useState('');
  const [newCollabPayVat, setNewCollabPayVat] = useState('');
  const [newCollabPayVatRate, setNewCollabPayVatRate] = useState<number>(
    siteConfig.commissionConfig.defaultVatRate ?? 21,
  );
  const [newCollabPayMethod, setNewCollabPayMethod] = useState<CollabPaymentMethod>('transferencia');
  const [newCollabPayRef, setNewCollabPayRef] = useState('');
  const [newCollabPayNote, setNewCollabPayNote] = useState('');
  const [newCollabPayVerified, setNewCollabPayVerified] = useState(false);

  const [incidents, setIncidents] = useState<LeadIncident[]>(() =>
    parseLeadIncidents(lead.incidentsJson),
  );
  const [newIncidentType, setNewIncidentType] = useState<IncidentType>('reclamacion');
  const [newIncidentDate, setNewIncidentDate] = useState(() => getTodayMadridIso());
  const [newIncidentAmount, setNewIncidentAmount] = useState('');
  const [newIncidentNote, setNewIncidentNote] = useState('');

  // Core editable fields (collapsible)
  const [showCoreEdit, setShowCoreEdit] = useState(false);
  const [serviceType, setServiceType] = useState(lead.serviceType);
  const [location, setLocation] = useState(lead.location);
  const [surfaceM2, setSurfaceM2] = useState(
    lead.surfaceM2 !== undefined ? String(lead.surfaceM2) : '',
  );
  const [timeline, setTimeline] = useState(lead.timeline);
  const [budget, setBudget] = useState(lead.budget);
  const [description, setDescription] = useState(lead.description);
  const [name, setName] = useState(lead.name);
  const [phone, setPhone] = useState(lead.phone);
  const [email, setEmail] = useState(lead.email);

  // Multi-collaborator outreach log
  const [sentEntries, setSentEntries] = useState<SentCollaboratorEntry[]>(() =>
    parseSentCollaborators(lead.sentCollaborators),
  );
  const [newSentCollab, setNewSentCollab] = useState('');
  const [newSentNote, setNewSentNote] = useState('');

  // UI state
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const initialSentSerialized = useMemo(
    () => serializeSentCollaborators(parseSentCollaborators(lead.sentCollaborators)),
    [lead.sentCollaborators],
  );
  const currentSentSerialized = useMemo(
    () => serializeSentCollaborators(sentEntries),
    [sentEntries],
  );

  const initialAddonsSerialized = useMemo(
    () => serializeQuoteAddons(parseQuoteAddons(lead.quoteAddonsJson)),
    [lead.quoteAddonsJson],
  );
  const currentAddonsSerialized = useMemo(
    () => serializeQuoteAddons(quoteAddons),
    [quoteAddons],
  );

  const initialPaymentsSerialized = useMemo(
    () => serializeCommissionPayments(parseCommissionPayments(lead.commissionPaymentsJson)),
    [lead.commissionPaymentsJson],
  );
  const currentPaymentsSerialized = useMemo(
    () => serializeCommissionPayments(commissionPayments),
    [commissionPayments],
  );

  const initialVersionsSerialized = useMemo(
    () => serializeQuoteVersions(parseQuoteVersions(lead.quoteVersionsJson)),
    [lead.quoteVersionsJson],
  );
  const currentVersionsSerialized = useMemo(
    () => serializeQuoteVersions(quoteVersions),
    [quoteVersions],
  );

  const initialCollabPaymentsSerialized = useMemo(
    () => serializeCollabPayments(parseCollabPayments(lead.collabPaymentsJson)),
    [lead.collabPaymentsJson],
  );
  const currentCollabPaymentsSerialized = useMemo(
    () => serializeCollabPayments(collabPayments),
    [collabPayments],
  );

  const initialIncidentsSerialized = useMemo(
    () => serializeLeadIncidents(parseLeadIncidents(lead.incidentsJson)),
    [lead.incidentsJson],
  );
  const currentIncidentsSerialized = useMemo(
    () => serializeLeadIncidents(incidents),
    [incidents],
  );

  const initialRolesSerialized = useMemo(
    () => serializeProjectRoles(parseProjectRoles(lead.projectRolesJson)),
    [lead.projectRolesJson],
  );
  const currentRolesSerialized = useMemo(
    () => serializeProjectRoles(projectRoles),
    [projectRoles],
  );

  const initialMilestonesSerialized = useMemo(
    () => serializeWorkMilestones(parseWorkMilestones(lead.milestonesJson)),
    [lead.milestonesJson],
  );
  const currentMilestonesSerialized = useMemo(
    () => serializeWorkMilestones(milestones),
    [milestones],
  );

  const hasUnsavedChanges = useMemo(() => {
    return (
      status !== lead.status ||
      closureReason !== (lead.closureReason || '') ||
      collaboratorId !== (lead.collaboratorId || '') ||
      collaboratorName !== (lead.collaboratorName || '') ||
      quoteAmount !== (lead.quoteAmount !== undefined ? String(lead.quoteAmount) : '') ||
      commissionPercent !==
        (lead.commissionPercent !== undefined ? String(lead.commissionPercent) : '') ||
      commissionStatus !== (lead.commissionStatus || 'pendiente_devengo') ||
      commissionPaymentMethod !== (lead.commissionPaymentMethod || 'transferencia') ||
      commissionPaidDate !== (lead.commissionPaidDate || '') ||
      invoiceNumber !== (lead.invoiceNumber || '') ||
      nextFollowUpDate !== (lead.nextFollowUpDate || '') ||
      assignedDate !== (lead.assignedDate || '') ||
      acceptedQuoteDate !== (lead.acceptedQuoteDate || '') ||
      commissionMode !== (lead.commissionMode || 'hibrida') ||
      commissionTierLabel !== (lead.commissionTierLabel || '') ||
      commissionFixedAmount !==
        (lead.commissionFixedAmount !== undefined ? String(lead.commissionFixedAmount) : '') ||
      commissionOverrideReason !==
        (lead.commissionOverrideReason || initialSnapshot?.overrideReason || '') ||
      lockedSnapshotJson !== (lead.commissionTermsSnapshotJson || '') ||
      acquisitionCost !==
        (lead.acquisitionCost !== undefined ? String(lead.acquisitionCost) : '') ||
      notes !== (lead.notes || '') ||
      serviceType !== lead.serviceType ||
      location !== lead.location ||
      surfaceM2 !== (lead.surfaceM2 !== undefined ? String(lead.surfaceM2) : '') ||
      timeline !== lead.timeline ||
      budget !== lead.budget ||
      description !== lead.description ||
      name !== lead.name ||
      phone !== lead.phone ||
      email !== lead.email ||
      currentSentSerialized !== initialSentSerialized ||
      currentAddonsSerialized !== initialAddonsSerialized ||
      currentPaymentsSerialized !== initialPaymentsSerialized ||
      currentVersionsSerialized !== initialVersionsSerialized ||
      currentCollabPaymentsSerialized !== initialCollabPaymentsSerialized ||
      currentIncidentsSerialized !== initialIncidentsSerialized ||
      clientAccountId !== (lead.clientAccountId || '') ||
      propertyId !== (lead.propertyId || '') ||
      currentRolesSerialized !== initialRolesSerialized ||
      currentMilestonesSerialized !== initialMilestonesSerialized
    );
  }, [
    status,
    closureReason,
    collaboratorId,
    collaboratorName,
    quoteAmount,
    commissionPercent,
    commissionStatus,
    commissionPaymentMethod,
    commissionPaidDate,
    invoiceNumber,
    nextFollowUpDate,
    assignedDate,
    acceptedQuoteDate,
    commissionMode,
    commissionTierLabel,
    commissionFixedAmount,
    commissionOverrideReason,
    initialSnapshot,
    lockedSnapshotJson,
    acquisitionCost,
    notes,
    serviceType,
    location,
    surfaceM2,
    timeline,
    budget,
    description,
    name,
    phone,
    email,
    currentSentSerialized,
    initialSentSerialized,
    currentAddonsSerialized,
    initialAddonsSerialized,
    currentPaymentsSerialized,
    initialPaymentsSerialized,
    currentVersionsSerialized,
    initialVersionsSerialized,
    currentCollabPaymentsSerialized,
    initialCollabPaymentsSerialized,
    currentIncidentsSerialized,
    initialIncidentsSerialized,
    clientAccountId,
    propertyId,
    currentRolesSerialized,
    initialRolesSerialized,
    currentMilestonesSerialized,
    initialMilestonesSerialized,
    lead,
  ]);

  const requestClose = useCallback(() => {
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }, [hasUnsavedChanges, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  const parsedQuote = useMemo(() => {
    const v = Number(quoteAmount.replace(',', '.'));
    return quoteAmount.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [quoteAmount]);

  const addonsTotal = useMemo(() => sumQuoteAddons(quoteAddons), [quoteAddons]);

  const totalQuoteWithAddons = useMemo(() => {
    if (parsedQuote === undefined && quoteAddons.length === 0) return undefined;
    return Math.round(((parsedQuote || 0) + addonsTotal) * 100) / 100;
  }, [parsedQuote, quoteAddons.length, addonsTotal]);

  const parsedPct = useMemo(() => {
    const v = Number(commissionPercent.replace(',', '.'));
    return commissionPercent.trim() && Number.isFinite(v) && v >= 0 && v <= 100 ? v : undefined;
  }, [commissionPercent]);

  const parsedFixedAmount = useMemo(() => {
    const v = Number(commissionFixedAmount.replace(',', '.'));
    return commissionFixedAmount.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [commissionFixedAmount]);

  const parsedAcquisitionCost = useMemo(() => {
    const v = Number(acquisitionCost.replace(',', '.'));
    return acquisitionCost.trim() && Number.isFinite(v) && v >= 0 ? v : undefined;
  }, [acquisitionCost]);

  const activeSnapshot = useMemo(
    () => parseCommissionTermsSnapshot(lockedSnapshotJson),
    [lockedSnapshotJson],
  );

  const selectedCollabObj = useMemo(() => {
    if (collaboratorId) {
      const byId = collaborators.find((c) => c.id === collaboratorId);
      if (byId) return byId;
    }
    if (collaboratorName.trim()) {
      const low = collaboratorName.trim().toLowerCase();
      return collaborators.find((c) => c.companyName.trim().toLowerCase() === low);
    }
    return undefined;
  }, [collaboratorId, collaboratorName, collaborators]);

  const suggestedTerms = useMemo(
    () =>
      resolveSuggestedTerms(
        parsedQuote || 0,
        siteConfig.commissionConfig,
        selectedCollabObj,
      ),
    [parsedQuote, siteConfig.commissionConfig, selectedCollabObj],
  );

  const isOverridingTerms = useMemo(() => {
    if (commissionMode !== 'hibrida') return false;
    const baseFixed = activeSnapshot ? activeSnapshot.fixedFee : suggestedTerms.fixedFee;
    const basePct = activeSnapshot ? activeSnapshot.variablePercent : suggestedTerms.variablePercent;
    const fixedChanged = parsedFixedAmount !== undefined && Math.abs(parsedFixedAmount - baseFixed) > 0.01;
    const pctChanged = parsedPct !== undefined && Math.abs(parsedPct - basePct) > 0.01;
    return fixedChanged || pctChanged;
  }, [commissionMode, activeSnapshot, suggestedTerms, parsedFixedAmount, parsedPct]);

  const computedCommission = useMemo(
    () =>
      computeEffectiveCommission(
        commissionMode,
        totalQuoteWithAddons,
        parsedPct,
        parsedFixedAmount,
      ),
    [commissionMode, totalQuoteWithAddons, parsedPct, parsedFixedAmount],
  );

  const hybridBreakdown = useMemo(() => {
    const effFixed =
      commissionMode === 'hibrida' || commissionMode === 'fijo' ? (parsedFixedAmount ?? 0) : 0;
    const effPct = commissionMode === 'fijo' ? 0 : (parsedPct ?? 0);
    return computeHybridFromCollections(collabPayments, effFixed, effPct);
  }, [collabPayments, commissionMode, parsedFixedAmount, parsedPct]);

  const collabCollectedTotal = hybridBreakdown.totalCollected;
  const cashLimitEur = siteConfig.commissionConfig.cashLimitEur || 1000;
  const cashLimitExceeded = hybridBreakdown.totalCash >= cashLimitEur;
  const commCashPaidTotal = useMemo(() => {
    let sum = 0;
    for (const p of commissionPayments) {
      if (p.paymentMethod === 'efectivo') sum += Number(p.amount) || 0;
    }
    if (commissionPayments.length === 0 && commissionPaymentMethod === 'efectivo') {
      sum += computedCommission || 0;
    }
    return round2(sum);
  }, [commissionPayments, commissionPaymentMethod, computedCommission]);

  const collabPendingFromClient = useMemo(() => {
    if (totalQuoteWithAddons === undefined) return undefined;
    return Math.max(0, Math.round((totalQuoteWithAddons - collabCollectedTotal) * 100) / 100);
  }, [totalQuoteWithAddons, collabCollectedTotal]);

  const openIncidentsCount = useMemo(
    () => incidents.filter((i) => i.status === 'abierta').length,
    [incidents],
  );

  const incidentsTotalAmount = useMemo(
    () => sumLeadIncidents(incidents, 'abierta'),
    [incidents],
  );

  const projectNetProfit = useMemo(() => {
    if (computedCommission === undefined && parsedAcquisitionCost === undefined) return undefined;
    return Math.round(((computedCommission || 0) - (parsedAcquisitionCost || 0)) * 100) / 100;
  }, [computedCommission, parsedAcquisitionCost]);

  const paymentsSummary = useMemo(() => {
    const registered =
      Math.round(commissionPayments.reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100) /
      100;
    const collected =
      Math.round(
        commissionPayments
          .filter((p) => p.status === 'cobrada')
          .reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
      ) / 100;
    const invoicedOrCollected =
      Math.round(
        commissionPayments
          .filter((p) => p.status === 'facturada' || p.status === 'cobrada')
          .reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
      ) / 100;
    const invoicedPending =
      Math.round(
        commissionPayments
          .filter((p) => p.status === 'facturada')
          .reduce((s, p) => s + (Number.isFinite(p.amount) ? p.amount : 0), 0) * 100,
      ) / 100;
    const target = computedCommission ?? 0;
    const remainingToAllocate = Math.max(0, Math.round((target - registered) * 100) / 100);
    const remainingToCollect = Math.max(0, Math.round((target - collected) * 100) / 100);
    return {
      registered,
      collected,
      invoicedOrCollected,
      invoicedPending,
      remainingToAllocate,
      remainingToCollect,
    };
  }, [commissionPayments, computedCommission]);

  const auditEntries = useMemo(() => parseAuditLog(auditLogJson), [auditLogJson]);

  const handleAddAddon = () => {
    const concept = newAddonConcept.trim();
    const amount = Number(newAddonAmount.replace(',', '.'));
    if (!concept || !Number.isFinite(amount) || amount === 0) return;
    const dateIso = /^\d{4}-\d{2}-\d{2}$/.test(newAddonDate) ? newAddonDate : getTodayMadridIso();
    const nextIdx = quoteAddons.length + 1;
    const annexRef = `ANX-${String(nextIdx).padStart(2, '0')}`;
    const resolvedStatus: QuoteAddonStatus =
      newAddonStatus === 'aprobada' || (newAddonClientApproved && newAddonCollabAccepted)
        ? 'aprobada'
        : newAddonStatus;
    setQuoteAddons((prev) => [
      ...prev,
      {
        id: createClientItemId('ext'),
        date: dateIso,
        concept,
        amount: Math.round(amount * 100) / 100,
        status: resolvedStatus,
        ...(newAddonRequestedBy.trim()
          ? { requestedBy: newAddonRequestedBy.trim().slice(0, 120) }
          : {}),
        ...(newAddonDescription.trim()
          ? { description: newAddonDescription.trim().slice(0, 500) }
          : {}),
        clientApproved: newAddonClientApproved || resolvedStatus === 'aprobada',
        ...(newAddonClientApproved || resolvedStatus === 'aprobada'
          ? { clientApprovedDate: dateIso }
          : {}),
        collabAccepted: newAddonCollabAccepted || resolvedStatus === 'aprobada',
        ...(newAddonCollabAccepted || resolvedStatus === 'aprobada'
          ? { collabAcceptedDate: dateIso }
          : {}),
        annexRef,
      },
    ]);
    setNewAddonConcept('');
    setNewAddonAmount('');
    setNewAddonRequestedBy('');
    setNewAddonDescription('');
    setNewAddonClientApproved(false);
    setNewAddonCollabAccepted(false);
    setNewAddonStatus('solicitada');
  };

  const handleUpdateAddonStatus = (id: string, nextStatus: QuoteAddonStatus) => {
    const today = getTodayMadridIso();
    setQuoteAddons((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        if (nextStatus === 'aprobada') {
          return {
            ...a,
            status: 'aprobada',
            clientApproved: true,
            clientApprovedDate: a.clientApprovedDate || today,
            collabAccepted: true,
            collabAcceptedDate: a.collabAcceptedDate || today,
          };
        }
        return { ...a, status: nextStatus };
      }),
    );
  };

  const handleToggleAddonApproval = (id: string, side: 'client' | 'collab') => {
    const today = getTodayMadridIso();
    setQuoteAddons((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        if (side === 'client') {
          const nextClient = !a.clientApproved;
          const bothOk = nextClient && Boolean(a.collabAccepted);
          return {
            ...a,
            clientApproved: nextClient,
            clientApprovedDate: nextClient ? today : undefined,
            status: bothOk && a.status !== 'rechazada' ? 'aprobada' : a.status,
          };
        }
        const nextCollab = !a.collabAccepted;
        const bothOk = Boolean(a.clientApproved) && nextCollab;
        return {
          ...a,
          collabAccepted: nextCollab,
          collabAcceptedDate: nextCollab ? today : undefined,
          status: bothOk && a.status !== 'rechazada' ? 'aprobada' : a.status,
        };
      }),
    );
  };

  const handleRemoveAddon = (id: string) => {
    setQuoteAddons((prev) => prev.filter((a) => a.id !== id));
  };

  const handleAddVersion = () => {
    const label = newVersionLabel.trim() || `v${quoteVersions.length + 1}`;
    const amount = Number(newVersionAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount < 0 || !newVersionAmount.trim()) return;
    setQuoteVersions((prev) => [
      ...prev,
      {
        id: createClientItemId('ver'),
        versionLabel: label.slice(0, 40),
        date: /^\d{4}-\d{2}-\d{2}$/.test(newVersionDate) ? newVersionDate : getTodayMadridIso(),
        amount: Math.round(amount * 100) / 100,
        ...(newVersionNote.trim() ? { note: newVersionNote.trim().slice(0, 180) } : {}),
      },
    ]);
    setNewVersionLabel('');
    setNewVersionAmount('');
    setNewVersionNote('');
  };

  const handleRemoveVersion = (id: string) => {
    setQuoteVersions((prev) => prev.filter((v) => v.id !== id));
  };

  const applyVatBreakdown = (rawTotal: string, ratePercent: number) => {
    const trimmed = rawTotal.trim();
    if (!trimmed) {
      setNewCollabPayBase('');
      setNewCollabPayVat('');
      return;
    }
    const total = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(total) || total <= 0) {
      setNewCollabPayBase('');
      setNewCollabPayVat('');
      return;
    }
    const base = round2(total / (1 + ratePercent / 100));
    const vat = round2(total - base);
    setNewCollabPayBase(String(base));
    setNewCollabPayVat(String(vat));
  };

  const handleCollabPayAmountChange = (value: string) => {
    setNewCollabPayAmount(value);
    applyVatBreakdown(value, newCollabPayVatRate);
  };

  const handleSplitVatNewCollabPay = () => {
    const stdRate = siteConfig.commissionConfig.defaultVatRate ?? 21;
    const redRate = siteConfig.commissionConfig.defaultWorkReducedVatRate ?? 10;
    const nextRate = newCollabPayVatRate === stdRate ? redRate : stdRate;
    setNewCollabPayVatRate(nextRate);
    applyVatBreakdown(newCollabPayAmount, nextRate);
  };

  const handleAddCollabPayment = () => {
    const amount = Number(newCollabPayAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const rawBase = newCollabPayBase.trim() ? Number(newCollabPayBase.replace(',', '.')) : undefined;
    const taxableBase =
      rawBase !== undefined && Number.isFinite(rawBase) && rawBase >= 0 ? round2(rawBase) : round2(amount);
    const rawVat = newCollabPayVat.trim() ? Number(newCollabPayVat.replace(',', '.')) : undefined;
    const obraVatAmount =
      rawVat !== undefined && Number.isFinite(rawVat) && rawVat >= 0
        ? round2(rawVat)
        : round2(Math.max(0, amount - taxableBase));
    setCollabPayments((prev) => [
      ...prev,
      {
        id: createClientItemId('cob'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(newCollabPayDate) ? newCollabPayDate : getTodayMadridIso(),
        amount: round2(amount),
        taxableBase,
        obraVatAmount,
        method: newCollabPayMethod,
        ...(newCollabPayRef.trim() ? { reference: newCollabPayRef.trim().slice(0, 80) } : {}),
        ...(newCollabPayNote.trim() ? { note: newCollabPayNote.trim().slice(0, 180) } : {}),
        recordedBy: adminEmail || 'admin',
        verified: newCollabPayVerified,
      },
    ]);
    if (commissionStatus === 'pendiente_devengo' || commissionStatus === 'pendiente') {
      setCommissionStatus('devengada');
    }
    setNewCollabPayAmount('');
    setNewCollabPayBase('');
    setNewCollabPayVat('');
    setNewCollabPayRef('');
    setNewCollabPayNote('');
    setNewCollabPayVerified(false);
  };

  const handleToggleCollabPaymentVerified = (id: string) => {
    setCollabPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, verified: !p.verified } : p)),
    );
  };

  const handleRemoveCollabPayment = (id: string) => {
    setCollabPayments((prev) => prev.filter((p) => p.id !== id));
  };

  const handleAddIncident = () => {
    const note = newIncidentNote.trim();
    if (!note) return;
    const rawAmt = newIncidentAmount.trim() ? Number(newIncidentAmount.replace(',', '.')) : undefined;
    const amount =
      rawAmt !== undefined && Number.isFinite(rawAmt) && rawAmt >= 0
        ? Math.round(rawAmt * 100) / 100
        : undefined;
    setIncidents((prev) => [
      ...prev,
      {
        id: createClientItemId('inc'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(newIncidentDate) ? newIncidentDate : getTodayMadridIso(),
        type: newIncidentType,
        ...(amount !== undefined ? { amount } : {}),
        status: 'abierta',
        note: note.slice(0, 300),
      },
    ]);
    setNewIncidentAmount('');
    setNewIncidentNote('');
  };

  const handleToggleIncidentStatus = (id: string) => {
    setIncidents((prev) =>
      prev.map((inc) =>
        inc.id === id
          ? { ...inc, status: inc.status === 'abierta' ? 'resuelta' : 'abierta' }
          : inc,
      ),
    );
  };

  const handleRemoveIncident = (id: string) => {
    setIncidents((prev) => prev.filter((inc) => inc.id !== id));
  };

  const handleAddPayment = () => {
    const defaultAmount =
      hybridBreakdown.totalAccrued > paymentsSummary.registered
        ? round2(hybridBreakdown.totalAccrued - paymentsSummary.registered)
        : paymentsSummary.remainingToAllocate > 0
          ? paymentsSummary.remainingToAllocate
          : 0;
    setCommissionPayments((prev) => [
      ...prev,
      {
        id: createClientItemId('pag'),
        date: getTodayMadridIso(),
        amount: defaultAmount,
        billingType: 'facturable',
        paymentMethod: commissionPaymentMethod,
        status: 'facturada',
        invoiceNumber: '',
        note: `Liquidación ${prev.length + 1}`,
      },
    ]);
  };

  const handleUpdatePayment = (id: string, patch: Partial<CommissionPayment>) => {
    setCommissionPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  };

  const handleRemovePayment = (id: string) => {
    setCommissionPayments((prev) => prev.filter((p) => p.id !== id));
  };

  const selectedInsurance = useMemo(
    () => (selectedCollabObj ? getInsuranceStatus(selectedCollabObj) : null),
    [selectedCollabObj],
  );
  const selectedCompliance = useMemo(
    () => (selectedCollabObj ? computeComplianceSummary(selectedCollabObj) : null),
    [selectedCollabObj],
  );
  const selectedHasActiveMarco = useMemo(() => {
    if (!collaboratorId && !collaboratorName.trim()) return true;
    if (contracts.length === 0) return true; // Don't block if contracts module hasn't loaded yet
    return hasValidMarcoContractForCollab(contracts, collaboratorId || undefined, collaboratorName);
  }, [contracts, collaboratorId, collaboratorName]);

  const handleApplySuggestedTerms = (collabOverride?: CollaboratorRecord) => {
    const next = resolveSuggestedTerms(
      parsedQuote || 0,
      siteConfig.commissionConfig,
      collabOverride ?? selectedCollabObj,
    );
    setCommissionMode('hibrida');
    setCommissionFixedAmount(String(next.fixedFee));
    setCommissionPercent(String(next.variablePercent));
    setCommissionTierLabel(next.tierLabel);
    const snap = buildCommissionSnapshot({
      source: next.source,
      tierLabel: next.tierLabel,
      baseBudget: parsedQuote || 0,
      fixedFee: next.fixedFee,
      variablePercent: next.variablePercent,
      collaboratorId: (collabOverride ?? selectedCollabObj)?.id || collaboratorId || undefined,
      collaboratorName:
        (collabOverride ?? selectedCollabObj)?.companyName || collaboratorName.trim() || undefined,
      negotiated: next.negotiated,
    });
    setLockedSnapshotJson(serializeCommissionTermsSnapshot(snap));
    setCommissionOverrideReason('');
  };

  const handleSelectCollaborator = (nextId: string) => {
    setCollaboratorId(nextId);
    setOverrideExpiredInsurance(false);
    if (!nextId) return;
    const found = collaborators.find((c) => c.id === nextId);
    if (!found) return;
    setCollaboratorName(found.companyName);
    if (!assignedDate) setAssignedDate(getTodayMadridIso());
    // Solo autocompletar tarifa si aún NO existe un snapshot congelado para este proyecto
    if (!activeSnapshot && !commissionFixedAmount.trim() && !commissionPercent.trim()) {
      handleApplySuggestedTerms(found);
    }
  };

  const handleAddSentEntry = () => {
    const cleanName = newSentCollab.trim();
    if (!cleanName) return;
    setSentEntries((prev) => [
      ...prev,
      {
        date: getTodayMadridIso(),
        name: cleanName,
        status: 'enviada',
        note: newSentNote.trim() || undefined,
      },
    ]);
    setNewSentCollab('');
    setNewSentNote('');
  };

  const handleUpdateSentEntry = (
    idx: number,
    patch: Partial<Pick<SentCollaboratorEntry, 'status' | 'note'>>,
  ) => {
    setSentEntries((prev) => prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)));
  };

  const handleMarkWinner = (idx: number) => {
    const entry = sentEntries[idx];
    if (!entry) return;
    setSentEntries((prev) =>
      prev.map((e, i) => ({
        ...e,
        status: i === idx ? 'ganadora' : e.status === 'ganadora' ? 'presupuesto' : e.status,
      })),
    );
    setCollaboratorName(entry.name);
    if (!assignedDate) setAssignedDate(getTodayMadridIso());
    const match = collaborators.find(
      (c) => c.companyName.trim().toLowerCase() === entry.name.trim().toLowerCase(),
    );
    if (match) {
      setCollaboratorId(match.id);
      if (!commissionPercent.trim() && match.defaultCommissionPercent !== undefined) {
        setCommissionPercent(String(match.defaultCommissionPercent));
      }
    }
  };

  const handleRemoveSentEntry = (idx: number) => {
    setSentEntries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCopySummary = async () => {
    const tempLead: LeadRecord = {
      ...lead,
      serviceType,
      location,
      surfaceM2: surfaceM2.trim() ? Number(surfaceM2.replace(',', '.')) : undefined,
      timeline,
      budget,
      description,
    };
    try {
      await navigator.clipboard.writeText(buildCollaboratorSummary(tempLead));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg(null);
    setSaveError(null);
    const parsedSurface = surfaceM2.trim() ? Number(surfaceM2.replace(',', '.')) : null;
    if (
      parsedSurface !== null &&
      (!Number.isFinite(parsedSurface) || parsedSurface <= 0 || parsedSurface > 10000)
    ) {
      setSaveError('La superficie en m² debe estar entre 1 y 10.000.');
      setSaving(false);
      return;
    }
    const cleanLocation = location.trim();
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    const cleanPhone = phone.trim().replace(/[^0-9+() .-]/g, '');
    const cleanEmail = email.trim();
    if (cleanLocation.length < 2 || cleanName.length < 2) {
      setShowCoreEdit(true);
      setSaveError('Nombre y localidad deben tener al menos 2 caracteres.');
      setSaving(false);
      return;
    }
    if (cleanDescription.length < 10) {
      setShowCoreEdit(true);
      setSaveError('La descripción del proyecto debe tener al menos 10 caracteres.');
      setSaving(false);
      return;
    }
    if (cleanPhone.length < 7 || cleanPhone.length > 30 || !/^[0-9+() .-]+$/.test(cleanPhone)) {
      setShowCoreEdit(true);
      setSaveError('El teléfono debe tener entre 7 y 30 caracteres válidos.');
      setSaving(false);
      return;
    }
    if (cleanEmail.length < 5 || cleanEmail.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setShowCoreEdit(true);
      setSaveError('El correo electrónico del cliente no es válido.');
      setSaving(false);
      return;
    }

    const assigningChanged =
      (collaboratorId && collaboratorId !== (lead.collaboratorId || '')) ||
      (status === 'cerrado' && closureReason === 'ganada');
    if (
      assigningChanged &&
      selectedInsurance?.state === 'expired' &&
      !overrideExpiredInsurance
    ) {
      setSaveError(
        'El seguro RC del colaborador asignado está vencido. Marca la confirmación o elige otro.',
      );
      setSaving(false);
      return;
    }
    if (
      assigningChanged &&
      opsSettings?.blockUnverifiedCollabAssignment &&
      selectedCompliance?.light === 'rojo'
    ) {
      setSaveError(
        'Bloqueo de cumplimiento activo: la documentación obligatoria del colaborador tiene elementos caducados.',
      );
      setSaving(false);
      return;
    }
    if (
      assigningChanged &&
      (collaboratorId || collaboratorName.trim()) &&
      !selectedHasActiveMarco &&
      !overrideMissingMarco
    ) {
      setSaveError(
        'El colaborador no tiene un contrato marco activo. Autoriza la excepción indicando el motivo o genera el contrato antes.',
      );
      setSaving(false);
      return;
    }

    const nextClosure: ClosureReason | null =
      status === 'cerrado' ? (closureReason ? closureReason : null) : null;
    const nextSentRaw = serializeSentCollaborators(sentEntries);
    const nextAddonsRaw = serializeQuoteAddons(quoteAddons);
    const nextVersionsRaw = serializeQuoteVersions(quoteVersions);
    const nextCollabPaymentsRaw = serializeCollabPayments(collabPayments);
    const nextIncidentsRaw = serializeLeadIncidents(incidents);
    const cleanPayments = commissionPayments.filter((p) => Number.isFinite(p.amount) && p.amount > 0);
    const nextPaymentsRaw = serializeCommissionPayments(cleanPayments);
    const nextCommAmount = computedCommission !== undefined ? computedCommission : null;
    const effectiveCommStatus: CommissionStatus =
      cleanPayments.length > 0
        ? deriveOverallCommissionStatus(computedCommission, cleanPayments, commissionStatus)
        : commissionStatus;
    const effectiveAssignedDate =
      assignedDate || (collaboratorId || collaboratorName.trim() ? getTodayMadridIso() : '');
    const effectiveAcceptedDate =
      acceptedQuoteDate || (status === 'cerrado' && nextClosure === 'ganada' ? getTodayMadridIso() : '');

    // Freeze / update snapshot cleanly without touching historical defaults
    let nextSnapshotJson = lockedSnapshotJson;
    if (
      commissionMode === 'hibrida' &&
      (parsedFixedAmount !== undefined || parsedPct !== undefined)
    ) {
      const snapSource = isOverridingTerms
        ? 'personalizado'
        : activeSnapshot?.source || suggestedTerms.source;
      const snap = buildCommissionSnapshot({
        source: snapSource,
        tierLabel: commissionTierLabel.trim() || activeSnapshot?.tierLabel || suggestedTerms.tierLabel,
        baseBudget: activeSnapshot?.baseBudget || parsedQuote || 0,
        fixedFee: parsedFixedAmount ?? 0,
        variablePercent: parsedPct ?? 0,
        collaboratorId: collaboratorId || undefined,
        collaboratorName: collaboratorName.trim() || undefined,
        overrideReason: commissionOverrideReason.trim() || undefined,
        negotiated: activeSnapshot?.negotiated ?? suggestedTerms.negotiated,
        lockedAt: activeSnapshot?.lockedAt || new Date().toISOString(),
      });
      nextSnapshotJson = serializeCommissionTermsSnapshot(snap);
    }

    // Build append-only economic audit trail entries
    const auditDiffs: Array<{
      by: string;
      field: string;
      oldValue?: string;
      newValue?: string;
      reason?: string;
    }> = [];
    const by = adminEmail || 'admin';
    if (parsedQuote !== lead.quoteAmount) {
      auditDiffs.push({
        by,
        field: 'Presupuesto base',
        oldValue: lead.quoteAmount !== undefined ? `${lead.quoteAmount} €` : '—',
        newValue: parsedQuote !== undefined ? `${parsedQuote} €` : '—',
      });
    }
    if (parsedFixedAmount !== lead.commissionFixedAmount) {
      auditDiffs.push({
        by,
        field: 'Comisión fija',
        oldValue:
          lead.commissionFixedAmount !== undefined ? `${lead.commissionFixedAmount} €` : '—',
        newValue: parsedFixedAmount !== undefined ? `${parsedFixedAmount} €` : '—',
        reason: commissionOverrideReason.trim() || undefined,
      });
    }
    if (parsedPct !== lead.commissionPercent) {
      auditDiffs.push({
        by,
        field: 'Comisión variable %',
        oldValue: lead.commissionPercent !== undefined ? `${lead.commissionPercent}%` : '—',
        newValue: parsedPct !== undefined ? `${parsedPct}%` : '—',
        reason: commissionOverrideReason.trim() || undefined,
      });
    }
    if (nextCollabPaymentsRaw !== initialCollabPaymentsSerialized) {
      auditDiffs.push({
        by,
        field: 'Cobros del colaborador',
        oldValue: `${parseCollabPayments(lead.collabPaymentsJson).length} mov.`,
        newValue: `${collabPayments.length} mov. (${formatEur(collabCollectedTotal)})`,
      });
    }
    if (nextPaymentsRaw !== initialPaymentsSerialized) {
      auditDiffs.push({
        by,
        field: 'Liquidaciones de comisión',
        oldValue: `${parseCommissionPayments(lead.commissionPaymentsJson).length} mov.`,
        newValue: `${cleanPayments.length} mov. (${formatEur(paymentsSummary.registered)})`,
      });
    }
    if (effectiveCommStatus !== (lead.commissionStatus || 'pendiente_devengo')) {
      auditDiffs.push({
        by,
        field: 'Estado de comisión',
        oldValue: lead.commissionStatus ? COMMISSION_STATUS_LABELS[lead.commissionStatus] : '—',
        newValue: COMMISSION_STATUS_LABELS[effectiveCommStatus],
      });
    }
    if (assigningChanged && !selectedHasActiveMarco && overrideMissingMarco) {
      auditDiffs.push({
        by,
        field: 'Excepción contrato marco',
        oldValue: 'Sin marco activo',
        newValue: `Asignado a ${collaboratorName || collaboratorId}`,
        reason: missingMarcoReason.trim() || 'Excepción autorizada manualmente',
      });
    }
    const nextAuditJson =
      auditDiffs.length > 0 ? appendAuditEntries(auditLogJson, auditDiffs) : auditLogJson;

    try {
      const nextPropertyLabel = (() => {
        const p = properties.find((item) => item.id === propertyId);
        return p ? `${p.propertyCode} · ${p.label}` : '';
      })();
      const nextCommStatusValue: CommissionStatus | null =
        parsedQuote !== undefined || nextCommAmount !== null || cleanPayments.length > 0
          ? effectiveCommStatus
          : null;

      const patchPayload: Parameters<typeof updateAdminLead>[1] = {
        referenceId: lead.referenceId,
      };
      if (status !== lead.status) patchPayload.status = status;
      if ((nextClosure || '') !== (lead.closureReason || '')) {
        patchPayload.closureReason = nextClosure;
      }
      if ((collaboratorId || '') !== (lead.collaboratorId || '')) {
        patchPayload.collaboratorId = collaboratorId || null;
      }
      if (collaboratorName.trim() !== (lead.collaboratorName || '').trim()) {
        patchPayload.collaboratorName = collaboratorName;
      }
      if (effectiveAssignedDate !== (lead.assignedDate || '')) {
        patchPayload.assignedDate = effectiveAssignedDate || null;
      }
      if (effectiveAcceptedDate !== (lead.acceptedQuoteDate || '')) {
        patchPayload.acceptedQuoteDate = effectiveAcceptedDate || null;
      }
      if ((parsedQuote ?? null) !== (lead.quoteAmount ?? null)) {
        patchPayload.quoteAmount = parsedQuote !== undefined ? parsedQuote : null;
      }
      if (nextVersionsRaw !== initialVersionsSerialized) {
        patchPayload.quoteVersionsJson = nextVersionsRaw || null;
      }
      if (commissionMode !== (lead.commissionMode || 'hibrida')) {
        patchPayload.commissionMode = commissionMode;
      }
      if (commissionTierLabel.trim() !== (lead.commissionTierLabel || '').trim()) {
        patchPayload.commissionTierLabel = commissionTierLabel.trim() || null;
      }
      if ((parsedFixedAmount ?? null) !== (lead.commissionFixedAmount ?? null)) {
        patchPayload.commissionFixedAmount =
          parsedFixedAmount !== undefined ? parsedFixedAmount : null;
      }
      if ((parsedPct ?? null) !== (lead.commissionPercent ?? null)) {
        patchPayload.commissionPercent = parsedPct !== undefined ? parsedPct : null;
      }
      if ((nextCommAmount ?? null) !== (lead.commissionAmount ?? null)) {
        patchPayload.commissionAmount = nextCommAmount;
      }
      if ((nextCommStatusValue || '') !== (lead.commissionStatus || '')) {
        patchPayload.commissionStatus = nextCommStatusValue;
      }
      if (commissionBillingType !== (lead.commissionBillingType || 'facturable')) {
        patchPayload.commissionBillingType = commissionBillingType;
      }
      if (commissionPaymentMethod !== (lead.commissionPaymentMethod || 'transferencia')) {
        patchPayload.commissionPaymentMethod = commissionPaymentMethod;
      }
      if ((nextSnapshotJson || '') !== (lead.commissionTermsSnapshotJson || '')) {
        patchPayload.commissionTermsSnapshotJson = nextSnapshotJson || null;
      }
      if (commissionOverrideReason.trim() !== (lead.commissionOverrideReason || '').trim()) {
        patchPayload.commissionOverrideReason = commissionOverrideReason.trim() || null;
      }
      if ((nextAuditJson || '') !== (lead.auditLogJson || '')) {
        patchPayload.auditLogJson = nextAuditJson || null;
      }
      if (nextAddonsRaw !== initialAddonsSerialized) {
        patchPayload.quoteAddonsJson = nextAddonsRaw || null;
      }
      if (nextPaymentsRaw !== initialPaymentsSerialized) {
        patchPayload.commissionPaymentsJson = nextPaymentsRaw || null;
      }
      if (nextCollabPaymentsRaw !== initialCollabPaymentsSerialized) {
        patchPayload.collabPaymentsJson = nextCollabPaymentsRaw || null;
      }
      if (nextIncidentsRaw !== initialIncidentsSerialized) {
        patchPayload.incidentsJson = nextIncidentsRaw || null;
      }
      if ((parsedAcquisitionCost ?? null) !== (lead.acquisitionCost ?? null)) {
        patchPayload.acquisitionCost =
          parsedAcquisitionCost !== undefined ? parsedAcquisitionCost : null;
      }
      if ((commissionPaidDate || '') !== (lead.commissionPaidDate || '')) {
        patchPayload.commissionPaidDate = commissionPaidDate || null;
      }
      if (invoiceNumber.trim() !== (lead.invoiceNumber || '').trim()) {
        patchPayload.invoiceNumber = invoiceNumber.trim() || null;
      }
      if ((nextFollowUpDate || '') !== (lead.nextFollowUpDate || '')) {
        patchPayload.nextFollowUpDate = nextFollowUpDate || null;
      }
      if (nextSentRaw !== initialSentSerialized) {
        patchPayload.sentCollaborators = nextSentRaw || null;
      }
      if ((clientAccountId || '') !== (lead.clientAccountId || '')) {
        patchPayload.clientAccountId = clientAccountId || null;
      }
      if ((propertyId || '') !== (lead.propertyId || '')) {
        patchPayload.propertyId = propertyId || null;
      }
      if (nextPropertyLabel !== (lead.propertyLabel || '')) {
        patchPayload.propertyLabel = nextPropertyLabel || null;
      }
      if (currentRolesSerialized !== initialRolesSerialized) {
        patchPayload.projectRolesJson = currentRolesSerialized || null;
      }
      if (currentMilestonesSerialized !== initialMilestonesSerialized) {
        patchPayload.milestonesJson =
          milestones.length > 0 ? currentMilestonesSerialized : null;
      }
      if (notes !== (lead.notes || '')) {
        patchPayload.notes = notes;
      }
      if (serviceType !== lead.serviceType) {
        patchPayload.serviceType = serviceType;
      }
      if (cleanLocation !== lead.location) {
        patchPayload.location = cleanLocation;
      }
      if ((parsedSurface ?? null) !== (lead.surfaceM2 ?? null)) {
        patchPayload.surfaceM2 = parsedSurface;
      }
      if (timeline !== lead.timeline) {
        patchPayload.timeline = timeline;
      }
      if (budget !== lead.budget) {
        patchPayload.budget = budget;
      }
      if (cleanDescription !== lead.description) {
        patchPayload.description = cleanDescription;
      }
      if (cleanName !== lead.name) {
        patchPayload.name = cleanName;
      }
      if (cleanPhone !== lead.phone) {
        patchPayload.phone = cleanPhone;
      }
      if (cleanEmail !== lead.email) {
        patchPayload.email = cleanEmail;
      }
      const shouldSyncPublicMirror =
        status !== lead.status ||
        serviceType !== lead.serviceType ||
        currentMilestonesSerialized !== initialMilestonesSerialized ||
        nextAddonsRaw !== initialAddonsSerialized ||
        publicNoteDraft.trim().length > 0;
      if (shouldSyncPublicMirror) {
        patchPayload.publicStatusMirror = {
          progressPercent: computeMilestoneProgress(milestones),
          approvedAddonsCount: quoteAddons.filter((a) => isQuoteAddonApproved(a)).length,
          pendingAddonsCount: quoteAddons.filter((a) => a.status === 'solicitada').length,
          ...(publicNoteDraft.trim() ? { publicNote: publicNoteDraft.trim() } : {}),
          milestonesJson: serializePublicMilestones(milestones),
        };
      }

      await updateAdminLead(lead.id, patchPayload);

      const linkedPropObj = properties.find((item) => item.id === propertyId);
      const updated: LeadRecord = {
        ...lead,
        status,
        closureReason: nextClosure || undefined,
        collaboratorId: collaboratorId || undefined,
        collaboratorName: collaboratorName.trim(),
        assignedDate: effectiveAssignedDate || undefined,
        acceptedQuoteDate: effectiveAcceptedDate || undefined,
        quoteAmount: parsedQuote,
        quoteVersionsJson: nextVersionsRaw,
        commissionMode,
        commissionTierLabel: commissionTierLabel.trim(),
        commissionFixedAmount: parsedFixedAmount,
        commissionPercent: parsedPct,
        commissionAmount: computedCommission,
        commissionStatus:
          parsedQuote !== undefined ||
          computedCommission !== undefined ||
          cleanPayments.length > 0
            ? effectiveCommStatus
            : undefined,
        commissionBillingType,
        commissionPaymentMethod,
        commissionTermsSnapshotJson: nextSnapshotJson,
        commissionOverrideReason: commissionOverrideReason.trim(),
        auditLogJson: nextAuditJson,
        quoteAddonsJson: nextAddonsRaw,
        commissionPaymentsJson: nextPaymentsRaw,
        collabPaymentsJson: nextCollabPaymentsRaw,
        incidentsJson: nextIncidentsRaw,
        acquisitionCost: parsedAcquisitionCost,
        commissionPaidDate: commissionPaidDate || undefined,
        invoiceNumber: invoiceNumber.trim(),
        nextFollowUpDate: nextFollowUpDate || undefined,
        sentCollaborators: nextSentRaw,
        clientAccountId: clientAccountId || undefined,
        propertyId: propertyId || undefined,
        propertyLabel: linkedPropObj ? `${linkedPropObj.propertyCode} · ${linkedPropObj.label}` : undefined,
        projectRolesJson: currentRolesSerialized,
        milestonesJson:
          currentMilestonesSerialized !== initialMilestonesSerialized
            ? milestones.length > 0
              ? currentMilestonesSerialized
              : ''
            : lead.milestonesJson || '',
        notes,
        serviceType,
        location: location.trim(),
        surfaceM2: parsedSurface !== null ? parsedSurface : undefined,
        timeline,
        budget,
        description: description.trim(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        updatedAt: new Date(),
      };
      if (effectiveAssignedDate && !assignedDate) setAssignedDate(effectiveAssignedDate);
      if (effectiveAcceptedDate && !acceptedQuoteDate) setAcceptedQuoteDate(effectiveAcceptedDate);
      setLockedSnapshotJson(nextSnapshotJson);
      setAuditLogJson(nextAuditJson);
      onUpdated(updated);
      if (parsedFixedAmount !== lead.commissionFixedAmount || parsedPct !== lead.commissionPercent) {
        void recordAuditLog({
          actorEmail: adminEmail || 'admin',
          actorRole: userRole,
          action: 'commission_override',
          entityType: 'lead',
          entityId: lead.id,
          entityRef: lead.referenceId,
          summary: `Comisión ajustada: ${parsedFixedAmount ?? 0} € fijo + ${parsedPct ?? 0}%`,
          reason: commissionOverrideReason.trim() || undefined,
        });
      }
      setSaveMsg('Cambios guardados.');
      setConfirmDiscard(false);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.startsWith('[lead-rule-check]')) {
        setSaveError(`No se pudo guardar (${msg.replace('[lead-rule-check] ', '')}).`);
      } else if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setSaveError(
          'Permisos denegados por Firestore al guardar el expediente. Revisa que tu usuario tenga rol de edición y que los campos (email, teléfono, descripción ≥ 10 caracteres) sean válidos.',
        );
      } else if (
        msg.includes('debe tener') ||
        msg.includes('no tiene un formato válido') ||
        msg.includes('no es válido')
      ) {
        setShowCoreEdit(true);
        setSaveError(msg);
      } else {
        setSaveError('No se pudieron guardar los cambios. Revisa tu conexión e inténtalo de nuevo.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteAdminLead(lead.id, lead.referenceId);
      onDeleted(lead.id);
    } catch {
      setSaveError('No se pudo eliminar la solicitud.');
      setConfirmDelete(false);
    } finally {
      setDeleting(false);
    }
  };

  const clientWaDigits = formatPhoneForWa(phone);
  const waVars = {
    nombre: name.trim().split(' ')[0] || name.trim(),
    remitente: waTemplates.senderName,
    servicio: serviceType,
    zona: location,
    ref: lead.referenceId,
  };
  const waFirstContact = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.firstContact, waVars),
  )}`;
  const waFollowUp = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.followUp, waVars),
  )}`;
  const waAskPhotos = `https://wa.me/${clientWaDigits}?text=${encodeURIComponent(
    applyWaTemplate(waTemplates.askPhotos, waVars),
  )}`;

  const collabInvoiceWa = selectedCollabObj
    ? `https://wa.me/${formatPhoneForWa(selectedCollabObj.phone)}?text=${encodeURIComponent(
        applyWaTemplate(waTemplates.invoiceReminder, {
          contacto: selectedCollabObj.contactName.split(' ')[0] || selectedCollabObj.companyName,
          remitente: waTemplates.senderName,
          servicio: serviceType,
          zona: location,
          ref: lead.referenceId,
          comision: computedCommission !== undefined ? formatEur(computedCommission) : 'acordada',
          factura: invoiceNumber.trim() ? ` (factura ${invoiceNumber.trim()})` : '',
        }),
      )}`
    : null;

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de solicitud ${lead.referenceId}`}
      onClick={requestClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#005AA7]">{lead.referenceId}</span>
              {hasUnsavedChanges && (
                <span className="border border-[#C69A57]/50 bg-[#faf7f1] px-2 py-0.5 text-[10px] font-semibold text-[#8a6328]">
                  Cambios sin guardar
                </span>
              )}
              {typeof lead.attachmentsCount === 'number' && lead.attachmentsCount > 0 && (
                <span className="inline-flex items-center gap-1 border border-[#14263D]/15 bg-[#F5F6F7] px-2 py-0.5 text-[10px] font-semibold text-[#14263D]">
                  <Paperclip className="h-3 w-3" />
                  {lead.attachmentsCount} {lead.attachmentsCount === 1 ? 'adjunto' : 'adjuntos'} por correo
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-lg font-bold text-[#14263D]">{name}</h2>
            <p className="text-xs text-[#5a6470]">
              {serviceType} · {location} · {formatDate(lead.createdAt)}
              {lead.source ? ` · Origen: ${lead.source}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Cerrar detalle"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Inline discard changes guard */}
        {confirmDiscard && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C69A57]/40 bg-[#faf7f1] px-6 py-3 text-xs text-[#14263D]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#8a6328]" />
              Tienes cambios sin guardar. ¿Quieres cerrar sin guardar?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 font-semibold text-[#14263D]"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer bg-[#9b1c1c] px-3 py-1.5 font-semibold text-white"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick contact & actions */}
          <div className="flex flex-wrap gap-2">
            <a
              href={`tel:${phone}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Phone className="h-3.5 w-3.5" />
              {phone}
            </a>
            <a
              href={`mailto:${email}`}
              className="inline-flex items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Mail className="h-3.5 w-3.5" />
              {email}
            </a>
            <a
              href={waFirstContact}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/30 bg-[#f4fbf6] px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#e6f7eb]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA 1er contacto
            </a>
            <a
              href={waFollowUp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA seguimiento
            </a>
            <a
              href={waAskPhotos}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[#15803d]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WA pedir fotos
            </a>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-[#14263D]/10 pb-4">
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-[#F5F6F7] px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#e9edf1]"
            >
              {copiedSummary ? <Check className="h-3.5 w-3.5 text-[#15803d]" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedSummary ? 'Resumen copiado' : 'Copiar resumen sin datos personales'}
            </button>
            <button
              type="button"
              onClick={() => onOpenPrint({ ...lead, serviceType, location, timeline, budget, description, name, phone, email })}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <Printer className="h-3.5 w-3.5" />
              Ficha PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenRepeat({ ...lead, name, phone, email, location })}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/30 bg-[#e6f0fa] px-3 py-1.5 text-xs font-semibold text-[#005AA7] hover:bg-[#d8e8f8]"
            >
              <Repeat className="h-3.5 w-3.5" />
              Nueva reforma de este cliente
            </button>
            {onOpenQuickClose && status !== 'cerrado' && (
              <button
                type="button"
                onClick={() => onOpenQuickClose({ ...lead, collaboratorId, collaboratorName })}
                className="inline-flex cursor-pointer items-center gap-1.5 border border-[#15803d]/35 bg-[#f4fbf6] px-3 py-1.5 text-xs font-bold text-[#15803d] hover:bg-[#e6f7eb]"
              >
                <Award className="h-3.5 w-3.5" />
                Cerrar obra rápido
              </button>
            )}
          </div>

          {/* Account, Property & 7-Role Project Matrix */}
          <div className="space-y-3 border border-[#005AA7]/25 bg-[#f4f8fc] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Home className="h-4 w-4 text-[#005AA7]" />
                <span className="text-xs font-bold text-[#14263D]">
                  Cuenta, inmueble y partes del proyecto
                </span>
              </div>
              <div className="flex items-center gap-2">
                {onCreatePropertyForLead && (
                  <button
                    type="button"
                    onClick={() => onCreatePropertyForLead(lead)}
                    className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 bg-white px-2 py-1 text-[10px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                  >
                    <Plus className="h-3 w-3" />
                    Nuevo inmueble
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRolesEditor((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2 py-1 text-[10px] font-semibold text-[#14263D] hover:bg-[#eef2f6]"
                >
                  {showRolesEditor ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                  {showRolesEditor ? 'Ocultar 7 roles' : 'Definir 7 roles B2B'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Cuenta / cliente formal
                </label>
                <select
                  value={clientAccountId}
                  onChange={(e) => setClientAccountId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Sin vincular a cuenta formal —</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountNumber} · {acc.displayName} (
                      {CLIENT_ACCOUNT_TYPE_LABELS[acc.accountType]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                  Inmueble donde se ejecuta la obra
                </label>
                <select
                  value={propertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Sin inmueble registrado —</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.propertyCode} · {p.label} ({PROPERTY_TYPE_LABELS[p.propertyType]},{' '}
                      {p.city})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {showRolesEditor && (
              <div className="space-y-2 border-t border-[#005AA7]/20 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#14263D]">
                    Separa quién encarga, quién posee el inmueble, quién paga y a quién se factura
                    (clave en inmobiliarias y administradores de fincas).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const fallback = name.trim() || lead.name;
                      setProjectRoles({
                        requester: projectRoles.requester || fallback,
                        propertyOwner: projectRoles.propertyOwner || fallback,
                        contractingParty: projectRoles.contractingParty || fallback,
                        quoteApprover: projectRoles.quoteApprover || fallback,
                        payerToCollab: projectRoles.payerToCollab || fallback,
                        commissionInvoicedTo:
                          projectRoles.commissionInvoicedTo || collaboratorName || 'Colaborador',
                        extensionApprover: projectRoles.extensionApprover || fallback,
                      });
                    }}
                    className="cursor-pointer border border-[#005AA7]/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                  >
                    Autorrellenar particular
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['requester', '1. Quién solicita el trabajo'],
                      ['propertyOwner', '2. Propietario del inmueble'],
                      ['contractingParty', '3. Quién contrata al colaborador'],
                      ['quoteApprover', '4. Quién acepta el presupuesto'],
                      ['payerToCollab', '5. Quién paga al colaborador'],
                      ['commissionInvoicedTo', '6. A quién se factura la comisión'],
                      ['extensionApprover', '7. Quién autoriza ampliaciones'],
                    ] as [keyof ProjectRoles, string][]
                  ).map(([key, label]) => (
                    <div key={key} className={key === 'extensionApprover' ? 'sm:col-span-2' : ''}>
                      <label className="mb-0.5 block text-[10px] font-semibold text-[#14263D]">
                        {label}
                      </label>
                      <input
                        type="text"
                        value={projectRoles[key] || ''}
                        onChange={(e) =>
                          setProjectRoles((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder="Nombre, razón social o cargo"
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Core project description & collapsible editor */}
          <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="grid flex-1 grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-[#5a6470]">Superficie</span>
                  <p className="font-semibold text-[#14263D] tabular-nums">
                    {surfaceM2 ? `${surfaceM2} m²` : 'No indicada'}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Plazo</span>
                  <p className="font-semibold text-[#14263D]">{timeline}</p>
                </div>
                <div>
                  <span className="text-[#5a6470]">Orientativo</span>
                  <p className="font-semibold text-[#14263D]">{budget}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCoreEdit((v) => !v)}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#eef2f6]"
              >
                {showCoreEdit ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {showCoreEdit ? 'Ocultar edición' : 'Corregir datos'}
              </button>
            </div>

            {!showCoreEdit ? (
              <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[#333333]">
                {description}
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#14263D]/12 pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Nombre</label>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Teléfono</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Tipo de reforma</label>
                  <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className={inputClass}>
                    {SERVICE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Localidad</label>
                  <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Superficie (m²)</label>
                  <input type="number" step="1" min={1} max={10000} value={surfaceM2} onChange={(e) => setSurfaceM2(e.target.value)} className={`${inputClass} tabular-nums`} />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Inicio previsto</label>
                  <select value={timeline} onChange={(e) => setTimeline(e.target.value)} className={inputClass}>
                    {TIMELINE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Presupuesto orientativo</label>
                  <select value={budget} onChange={(e) => setBudget(e.target.value)} className={inputClass}>
                    {BUDGET_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">Descripción</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} resize-y`} />
                </div>
              </div>
            )}
          </div>

          {/* Workflow & status */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">Estado</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LeadStatus)}
                className={inputClass}
              >
                {LEAD_STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {LEAD_STATUS_LABELS[opt]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                Próximo seguimiento
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className={inputClass}
              />
            </div>

            {status === 'cerrado' && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#14263D]">
                  Motivo de cierre
                </label>
                <select
                  value={closureReason}
                  onChange={(e) => setClosureReason(e.target.value as ClosureReason | '')}
                  className={inputClass}
                >
                  <option value="">Selecciona motivo de cierre...</option>
                  {CLOSURE_REASON_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {CLOSURE_REASON_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Multi-collaborator outreach log */}
          <section className="space-y-3 border border-[#14263D]/12 p-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                Empresas / profesionales contactados ({sentEntries.length})
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5a6470]">
                Registra a quién le enviaste esta solicitud, su respuesta y marca la ganadora en un clic.
              </p>
            </div>

            {sentEntries.length > 0 && (
              <ul className="space-y-2">
                {sentEntries.map((entry, idx) => (
                  <li
                    key={`${entry.name}-${idx}`}
                    className="space-y-2 border border-[#14263D]/10 bg-[#F5F6F7] p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-[#14263D]">{entry.name}</span>
                        {entry.date && (
                          <span className="ml-2 text-[11px] text-[#5a6470] tabular-nums">
                            {entry.date}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={entry.status || 'enviada'}
                          onChange={(e) =>
                            handleUpdateSentEntry(idx, {
                              status: e.target.value as SentCollaboratorStatus,
                            })
                          }
                          className={`border px-2 py-1 text-[11px] font-semibold ${
                            SENT_STATUS_STYLES[entry.status || 'enviada']
                          }`}
                        >
                          {SENT_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {SENT_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleMarkWinner(idx)}
                          title="Asignar como ganadora"
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#15803d]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
                        >
                          <Award className="h-3 w-3" />
                          Ganadora
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSentEntry(idx)}
                          aria-label={`Quitar ${entry.name}`}
                          className="cursor-pointer border border-[#14263D]/15 bg-white p-1 text-[#5a6470] hover:text-[#9b1c1c]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      value={entry.note || ''}
                      onChange={(e) => handleUpdateSentEntry(idx, { note: e.target.value })}
                      placeholder="Nota breve (ej. visita martes 17h, presupuesto 18.500€...)"
                      className="w-full border border-[#14263D]/15 bg-white px-2.5 py-1 text-[11px] text-[#333333]"
                    />
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                type="text"
                list="reformatec-collab-datalist"
                value={newSentCollab}
                onChange={(e) => setNewSentCollab(e.target.value)}
                placeholder="Empresa o autónomo..."
                className={inputClass}
              />
              <datalist id="reformatec-collab-datalist">
                {collaborators.map((c) => (
                  <option key={c.id} value={c.companyName} />
                ))}
              </datalist>
              <input
                type="text"
                value={newSentNote}
                onChange={(e) => setNewSentNote(e.target.value)}
                placeholder="Nota inicial (opcional)"
                className={inputClass}
              />
              <button
                type="button"
                onClick={handleAddSentEntry}
                className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir
              </button>
            </div>
          </section>

          {/* Assigned collaborator & Commission calculator */}
          <section className="space-y-3 border border-[#C69A57]/40 bg-[#faf7f1] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#8a6328]">
              Colaborador asignado y comisión
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Vincular colaborador registrado
                </label>
                <select
                  value={collaboratorId}
                  onChange={(e) => handleSelectCollaborator(e.target.value)}
                  className={inputClass}
                >
                  <option value="">Sin vincular / manual</option>
                  {collaborators.map((c) => {
                    const ins = getInsuranceStatus(c);
                    const tag =
                      ins.state === 'expired'
                        ? ' [⚠ RC VENCIDO]'
                        : ins.state === 'expiring'
                          ? ` [RC ${ins.daysLeft}d]`
                          : '';
                    return (
                      <option key={c.id} value={c.id}>
                        {c.companyName}
                        {c.defaultCommissionPercent !== undefined
                          ? ` (${c.defaultCommissionPercent}%)`
                          : ''}
                        {tag}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Nombre colaborador (visible en tabla)
                </label>
                <input
                  type="text"
                  value={collaboratorName}
                  onChange={(e) => setCollaboratorName(e.target.value)}
                  placeholder="Nombre de empresa o profesional"
                  className={inputClass}
                />
              </div>

              {selectedInsurance?.state === 'expired' && (
                <div className="sm:col-span-2 space-y-2 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3 text-xs text-[#9b1c1c]">
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Atención: {selectedInsurance.label}. Pide póliza renovada antes de asignar obra.
                  </p>
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#7f1d1d]">
                    <input
                      type="checkbox"
                      checked={overrideExpiredInsurance}
                      onChange={(e) => setOverrideExpiredInsurance(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#9b1c1c]"
                    />
                    Confirmo mantener/asignar este colaborador bajo mi responsabilidad
                  </label>
                </div>
              )}
              {selectedInsurance?.state === 'expiring' && (
                <div className="sm:col-span-2 flex items-center gap-1.5 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-xs font-semibold text-[#8a6328]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Aviso seguro RC: {selectedInsurance.label}.
                </div>
              )}
              {selectedCompliance && (
                <div
                  className={`sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border px-3 py-2 text-xs font-semibold ${TRAFFIC_LIGHT_STYLES[selectedCompliance.light]}`}
                >
                  <span>
                    Semáforo cumplimiento colaborador: {selectedCompliance.label} (
                    {selectedCompliance.validCount}/{selectedCompliance.requiredCount})
                  </span>
                  {selectedCompliance.light === 'rojo' && opsSettings?.blockUnverifiedCollabAssignment && (
                    <span className="text-[10px] font-bold uppercase">Asignación bloqueada</span>
                  )}
                </div>
              )}

              {(collaboratorId || collaboratorName.trim()) &&
                contracts.length > 0 &&
                !selectedHasActiveMarco && (
                  <div className="sm:col-span-2 space-y-2 border border-[#C69A57]/60 bg-[#fff7e6] p-3 text-xs text-[#5a4218]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 font-bold text-[#8a6328]">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Sin contrato marco firmado/activo para este colaborador
                      </p>
                      {onGenerateContract && (
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateContract({
                              type: 'contrato_marco',
                              collaboratorId: collaboratorId || undefined,
                              leadId: lead.id,
                            })
                          }
                          className="cursor-pointer border border-[#8a6328]/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8a6328] hover:bg-[#faf7f1]"
                        >
                          Generar contrato marco
                        </button>
                      )}
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-[#14263D]">
                      <input
                        type="checkbox"
                        checked={overrideMissingMarco}
                        onChange={(e) => setOverrideMissingMarco(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#8a6328]"
                      />
                      Autorizo excepcionalmente asignar esta solicitud sin contrato marco vigente
                    </label>
                    {overrideMissingMarco && (
                      <input
                        type="text"
                        value={missingMarcoReason}
                        onChange={(e) => setMissingMarcoReason(e.target.value)}
                        placeholder="Motivo de la excepción (se guardará en auditoría)..."
                        className={inputClass}
                      />
                    )}
                  </div>
                )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Fecha de asignación
                </label>
                <input
                  type="date"
                  value={assignedDate}
                  onChange={(e) => setAssignedDate(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Fecha de presupuesto aceptado
                </label>
                <input
                  type="date"
                  value={acceptedQuoteDate}
                  onChange={(e) => setAcceptedQuoteDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Presupuesto inicial / aceptado (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={quoteAmount}
                  onChange={(e) => setQuoteAmount(e.target.value)}
                  placeholder="Ej. 15000"
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Modalidad de comisión
                </label>
                <select
                  value={commissionMode}
                  onChange={(e) => setCommissionMode(e.target.value as CommissionMode)}
                  className={inputClass}
                >
                  {COMMISSION_MODE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {COMMISSION_MODE_LABELS[opt]}
                    </option>
                  ))}
                </select>
              </div>

              {commissionMode === 'hibrida' ? (
                <>
                  <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 border border-[#C69A57]/40 bg-white px-3 py-2 text-[11px]">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#14263D]">
                        {activeSnapshot && <Lock className="h-3.5 w-3.5 text-[#8a6328]" />}
                        <span>
                          {activeSnapshot
                            ? `Tarifa congelada: ${SNAPSHOT_SOURCE_LABELS[activeSnapshot.source]}`
                            : `Sugerencia vigente: ${SNAPSHOT_SOURCE_LABELS[suggestedTerms.source]}`}
                        </span>
                        {activeSnapshot?.lockedAt && (
                          <span className="font-normal text-[#5a6470]">
                            ({activeSnapshot.lockedAt.slice(0, 10)})
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-[#5a6470]">
                        Cambiar la tarifa futura del colaborador o la tabla global{' '}
                        <strong>no modifica</strong> este proyecto. El fijo se devenga 1 sola vez en
                        el primer cobro real del colaborador.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplySuggestedTerms()}
                      className="inline-flex cursor-pointer items-center gap-1 border border-[#8a6328]/40 bg-[#faf7f1] px-2.5 py-1 text-[11px] font-semibold text-[#8a6328] hover:bg-[#f2e8d4]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Aplicar tarifa vigente
                    </button>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Componente fijo único (€ sin IVA)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={commissionFixedAmount}
                      onChange={(e) => setCommissionFixedAmount(e.target.value)}
                      placeholder={String(suggestedTerms.fixedFee)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Comisión variable (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={commissionPercent}
                      onChange={(e) => setCommissionPercent(e.target.value)}
                      placeholder={String(suggestedTerms.variablePercent)}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                        Tramo / etiqueta aplicada
                      </label>
                      <input
                        type="text"
                        value={commissionTierLabel}
                        onChange={(e) => setCommissionTierLabel(e.target.value)}
                        placeholder={suggestedTerms.tierLabel}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#8a6328]">
                        {isOverridingTerms
                          ? 'Motivo del ajuste para este proyecto (opcional)'
                          : 'Motivo si cambias fijo o % (opcional)'}
                      </label>
                      <input
                        type="text"
                        value={commissionOverrideReason}
                        onChange={(e) => setCommissionOverrideReason(e.target.value)}
                        placeholder="Ej. Obra repetida, acuerdo comercial puntual..."
                        maxLength={400}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </>
              ) : commissionMode === 'fijo' ? (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Importe fijo de comisión pactado (€ sin IVA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={commissionFixedAmount}
                    onChange={(e) => setCommissionFixedAmount(e.target.value)}
                    placeholder="Ej. 850"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Comisión acordada (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      value={commissionPercent}
                      onChange={(e) => setCommissionPercent(e.target.value)}
                      placeholder="Ej. 8"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      {commissionMode === 'tramo' ? 'Tramo aplicado' : 'Nota / base de cálculo (opc.)'}
                    </label>
                    <input
                      type="text"
                      value={commissionTierLabel}
                      onChange={(e) => setCommissionTierLabel(e.target.value)}
                      placeholder={
                        commissionMode === 'tramo'
                          ? 'Ej. Tramo 15.000€ - 30.000€'
                          : 'Ej. Sobre base imponible'
                      }
                      className={inputClass}
                    />
                  </div>
                </>
              )}

              {/* Quote versions history */}
              <div className="sm:col-span-2 space-y-2 border border-[#14263D]/12 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
                    Versiones del presupuesto ({quoteVersions.length})
                  </span>
                  <span className="text-[10px] text-[#5a6470]">
                    Guarda v1, v2... si cambia el presupuesto antes de firmar
                  </span>
                </div>

                {quoteVersions.length > 0 && (
                  <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/10 bg-[#F5F6F7]">
                    {quoteVersions.map((ver) => (
                      <li
                        key={ver.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="mr-1.5 font-mono text-[10px] font-bold text-[#005AA7]">
                            {ver.versionLabel}
                          </span>
                          <span className="mr-2 text-[10px] tabular-nums text-[#5a6470]">
                            {ver.date}
                          </span>
                          {ver.note && <span className="text-[#333333]">{ver.note}</span>}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-bold tabular-nums text-[#14263D]">
                            {formatEur(ver.amount)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuoteAmount(String(ver.amount))}
                            className="cursor-pointer border border-[#005AA7]/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                          >
                            Usar como base
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveVersion(ver.id)}
                            aria-label={`Quitar versión ${ver.versionLabel}`}
                            className="cursor-pointer p-0.5 text-[#5a6470] hover:text-[#9b1c1c]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[75px_125px_105px_1fr_auto]">
                  <input
                    type="text"
                    value={newVersionLabel}
                    onChange={(e) => setNewVersionLabel(e.target.value)}
                    placeholder={`v${quoteVersions.length + 1}`}
                    className={`${inputClass} font-mono`}
                  />
                  <input
                    type="date"
                    value={newVersionDate}
                    onChange={(e) => setNewVersionDate(e.target.value)}
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={newVersionAmount}
                    onChange={(e) => setNewVersionAmount(e.target.value)}
                    placeholder="Importe €"
                    className={`${inputClass} tabular-nums`}
                  />
                  <input
                    type="text"
                    value={newVersionNote}
                    onChange={(e) => setNewVersionNote(e.target.value)}
                    placeholder="Nota (ej. incluye suelo radiante)"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={handleAddVersion}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 border border-[#14263D]/25 bg-[#F5F6F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#e5e9ee]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir
                  </button>
                </div>
              </div>

              {/* Quote add-ons / ampliaciones de proyecto */}
              <div className="sm:col-span-2 space-y-2.5 border border-[#14263D]/15 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#14263D]">
                      Ampliaciones del proyecto ({quoteAddons.length})
                    </span>
                    <p className="text-[10px] text-[#5a6470]">
                      El presupuesto inicial ({parsedQuote !== undefined ? formatEur(parsedQuote) : '—'}) se conserva inalterable. Solo las partidas <strong>aprobadas</strong> suman al total y al cálculo variable (el fijo no se repite).
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {quoteAddons.length > 0 && (
                      <span className="text-[11px] font-semibold tabular-nums text-[#005AA7]">
                        Aprobadas: {addonsTotal >= 0 ? '+' : ''}
                        {formatEur(addonsTotal)} · Total:{' '}
                        {formatEur(totalQuoteWithAddons)}
                      </span>
                    )}
                    {quoteAddons.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadProjectAnnexPdf({
                            lead,
                            addons: quoteAddons,
                            originalQuote: parsedQuote ?? 0,
                            fixedFee: parsedFixedAmount ?? 0,
                            variablePercent: parsedPct ?? 0,
                            brandName: siteConfig.brandName,
                            propertyLabel: properties.find((p) => p.id === propertyId)?.label,
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/25 bg-[#F5F6F7] px-2.5 py-1 text-[10px] font-bold text-[#14263D] hover:bg-[#e5e9ee]"
                      >
                        <Download className="h-3 w-3" />
                        Anexo PDF
                      </button>
                    )}
                  </div>
                </div>

                {quoteAddons.length > 0 && (
                  <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/10 bg-[#F5F6F7]">
                    {quoteAddons.map((addon) => {
                      const effectiveSt: QuoteAddonStatus = addon.status || 'aprobada';
                      const countsInTotal = isQuoteAddonApproved(addon);
                      return (
                        <li key={addon.id} className="space-y-1.5 px-3 py-2.5 text-xs">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {addon.annexRef && (
                                  <span className="font-mono text-[10px] font-bold text-[#005AA7]">
                                    {addon.annexRef}
                                  </span>
                                )}
                                <span className="text-[10px] tabular-nums text-[#5a6470]">
                                  {addon.date}
                                </span>
                                <span className="font-semibold text-[#14263D]">
                                  {addon.concept}
                                </span>
                                <span
                                  className={`border px-1.5 py-0.5 text-[9px] font-bold ${QUOTE_ADDON_STATUS_STYLES[effectiveSt]}`}
                                >
                                  {QUOTE_ADDON_STATUS_LABELS[effectiveSt]}
                                </span>
                              </div>
                              {addon.description && (
                                <p className="mt-0.5 text-[11px] text-[#5a6470]">
                                  {addon.description}
                                </p>
                              )}
                              {addon.requestedBy && (
                                <p className="mt-0.5 text-[10px] text-[#5a6470]">
                                  Solicitada por: <strong>{addon.requestedBy}</strong>
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`font-bold tabular-nums ${
                                  !countsInTotal
                                    ? 'line-through text-[#94a0ad]'
                                    : addon.amount >= 0
                                      ? 'text-[#15803d]'
                                      : 'text-[#9b1c1c]'
                                }`}
                              >
                                {addon.amount >= 0 ? '+' : ''}
                                {formatEur(addon.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveAddon(addon.id)}
                                aria-label={`Quitar ampliación ${addon.concept}`}
                                className="cursor-pointer p-0.5 text-[#5a6470] hover:text-[#9b1c1c]"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#14263D]/10 pt-1.5 text-[10px]">
                            <div className="flex flex-wrap items-center gap-3">
                              <label className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#14263D]">
                                <input
                                  type="checkbox"
                                  checked={addon.clientApproved ?? !addon.status}
                                  onChange={() => handleToggleAddonApproval(addon.id, 'client')}
                                  className="h-3 w-3 accent-[#15803d]"
                                />
                                Cliente aprueba
                                {addon.clientApprovedDate ? ` (${addon.clientApprovedDate})` : ''}
                              </label>
                              <label className="inline-flex cursor-pointer items-center gap-1 font-medium text-[#14263D]">
                                <input
                                  type="checkbox"
                                  checked={addon.collabAccepted ?? !addon.status}
                                  onChange={() => handleToggleAddonApproval(addon.id, 'collab')}
                                  className="h-3 w-3 accent-[#15803d]"
                                />
                                Colaborador acepta
                                {addon.collabAcceptedDate ? ` (${addon.collabAcceptedDate})` : ''}
                              </label>
                            </div>
                            <select
                              value={effectiveSt}
                              onChange={(e) =>
                                handleUpdateAddonStatus(
                                  addon.id,
                                  e.target.value as QuoteAddonStatus,
                                )
                              }
                              className="border border-[#14263D]/20 bg-white px-2 py-0.5 text-[10px] font-semibold"
                            >
                              {QUOTE_ADDON_STATUS_OPTIONS.map((st) => (
                                <option key={st} value={st}>
                                  {QUOTE_ADDON_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="space-y-2 border-t border-[#14263D]/10 pt-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_105px]">
                    <input
                      type="date"
                      value={newAddonDate}
                      onChange={(e) => setNewAddonDate(e.target.value)}
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={newAddonConcept}
                      onChange={(e) => setNewAddonConcept(e.target.value)}
                      placeholder="Partida adicional (ej. Cambio de bañera por ducha)"
                      className={inputClass}
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={newAddonAmount}
                      onChange={(e) => setNewAddonAmount(e.target.value)}
                      placeholder="€ (+ o -)"
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_150px]">
                    <input
                      type="text"
                      value={newAddonRequestedBy}
                      onChange={(e) => setNewAddonRequestedBy(e.target.value)}
                      placeholder="Quién solicita (ej. Cliente, Agente)"
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={newAddonDescription}
                      onChange={(e) => setNewAddonDescription(e.target.value)}
                      placeholder="Detalle / alcance técnico (opcional)"
                      className={inputClass}
                    />
                    <select
                      value={newAddonStatus}
                      onChange={(e) => setNewAddonStatus(e.target.value as QuoteAddonStatus)}
                      className={inputClass}
                    >
                      {QUOTE_ADDON_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {QUOTE_ADDON_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-[11px]">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#14263D]">
                        <input
                          type="checkbox"
                          checked={newAddonClientApproved}
                          onChange={(e) => setNewAddonClientApproved(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#15803d]"
                        />
                        Aprobada por cliente
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#14263D]">
                        <input
                          type="checkbox"
                          checked={newAddonCollabAccepted}
                          onChange={(e) => setNewAddonCollabAccepted(e.target.checked)}
                          className="h-3.5 w-3.5 accent-[#15803d]"
                        />
                        Aceptada por colaborador
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddAddon}
                      className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Añadir ampliación
                    </button>
                  </div>
                </div>
              </div>

              <div className="sm:col-span-2 grid grid-cols-2 gap-2 border border-[#C69A57]/35 bg-white px-3 py-2.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                    1. Obra contratada
                  </span>
                  <p className="text-sm font-bold tabular-nums text-[#14263D]">
                    {totalQuoteWithAddons !== undefined ? formatEur(totalQuoteWithAddons) : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                    2. Base cobrada colab.
                  </span>
                  <p className="text-sm font-bold tabular-nums text-[#005AA7]">
                    {formatEur(hybridBreakdown.totalTaxableBase)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#8a6328]">
                    Devengada (real)
                  </span>
                  <p className="text-sm font-bold tabular-nums text-[#8a6328]">
                    {formatEur(hybridBreakdown.totalAccrued)}
                  </p>
                  <p className="text-[9px] text-[#5a6470] tabular-nums">
                    Fijo: {formatEur(hybridBreakdown.fixedAccrued)} · Var.:{' '}
                    {formatEur(hybridBreakdown.variableAccrued)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#15803d]">
                    Máxima estimada
                  </span>
                  <p className="text-sm font-bold tabular-nums text-[#15803d]">
                    {computedCommission !== undefined ? formatEur(computedCommission) : '—'}
                  </p>
                  <p className="text-[9px] text-[#5a6470] tabular-nums">
                    Fact.: {formatEur(paymentsSummary.invoicedOrCollected)} · Cobr.:{' '}
                    {formatEur(paymentsSummary.collected)}
                  </p>
                </div>
              </div>

              {(cashLimitExceeded || commCashPaidTotal >= cashLimitEur) && (
                <div className="sm:col-span-2 flex items-start gap-2 border border-[#9b1c1c]/40 bg-[#fef2f2] px-3 py-2 text-xs text-[#9b1c1c]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Alerta límite de efectivo (≥ {formatEur(cashLimitEur)}, Ley 7/2012):</strong>{' '}
                    {cashLimitExceeded
                      ? `los cobros en efectivo del colaborador en esta obra suman ${formatEur(hybridBreakdown.totalCash)} (alcanzan o superan el límite legal de ${formatEur(cashLimitEur)}).`
                      : `los pagos de comisión en efectivo suman ${formatEur(commCashPaidTotal)} (alcanzan o superan el límite legal de ${formatEur(cashLimitEur)}).`}
                  </span>
                </div>
              )}

              {commissionBillingType === 'efectivo' && (
                <div className="sm:col-span-2 flex items-start gap-2 border border-[#C69A57]/50 bg-[#faf7f1] px-3 py-2 text-xs text-[#8a6328]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>Histórico heredado (sin factura — revisar con asesor):</strong> este
                    registro antiguo quedó guardado sin factura. Se conserva intacto para trazabilidad,
                    pero las nuevas comisiones deben emitirse siempre con factura.
                  </span>
                </div>
              )}

              {/* Partial payments / certifications */}
              <div className="sm:col-span-2 space-y-2.5 border border-[#005AA7]/25 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#005AA7]">
                      Pagos / certificaciones parciales ({commissionPayments.length})
                    </span>
                    <p className="text-[10px] text-[#5a6470]">
                      Si la empresa te paga en varias partes, registra cada abono con su fecha real;
                      Facturación colocará cada pago en su trimestre.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPayment}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#005AA7] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#004682]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir pago
                  </button>
                </div>

                {commissionPayments.length > 0 && (
                  <>
                    <div className="grid grid-cols-3 gap-2 border border-[#14263D]/10 bg-[#F5F6F7] px-3 py-2 text-[11px] tabular-nums">
                      <div>
                        <span className="text-[#5a6470]">Cobrado:</span>{' '}
                        <strong className="text-[#15803d]">
                          {formatEur(paymentsSummary.collected)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#5a6470]">Fact. pend. cobro:</span>{' '}
                        <strong className="text-[#005AA7]">
                          {formatEur(paymentsSummary.invoicedPending)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[#5a6470]">Sin asignar:</span>{' '}
                        <strong className="text-[#8a6328]">
                          {formatEur(paymentsSummary.remainingToAllocate)}
                        </strong>
                      </div>
                    </div>

                    <ul className="space-y-2">
                      {commissionPayments.map((payment, idx) => (
                        <li
                          key={payment.id}
                          className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-[#14263D]">
                              Pago {idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemovePayment(payment.id)}
                              aria-label={`Quitar pago ${idx + 1}`}
                              className="cursor-pointer text-[11px] font-semibold text-[#9b1c1c] hover:underline"
                            >
                              Eliminar
                            </button>
                          </div>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <input
                              type="date"
                              value={payment.date}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { date: e.target.value })
                              }
                              className={inputClass}
                            />
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={payment.amount || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  amount: Number(e.target.value.replace(',', '.')) || 0,
                                })
                              }
                              placeholder="Importe €"
                              className={`${inputClass} tabular-nums`}
                            />
                            <select
                              value={payment.paymentMethod || 'transferencia'}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  paymentMethod: e.target.value as CollabPaymentMethod,
                                })
                              }
                              className={inputClass}
                              aria-label="Medio de pago"
                            >
                              {COLLAB_PAYMENT_METHOD_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                  {COLLAB_PAYMENT_METHOD_LABELS[m]}
                                </option>
                              ))}
                            </select>
                            <select
                              value={payment.status}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, {
                                  status: e.target.value as CommissionStatus,
                                })
                              }
                              className={inputClass}
                            >
                              {payment.status === 'pendiente' && (
                                <option value="pendiente">Pendiente (heredado)</option>
                              )}
                              {ACTIVE_COMMISSION_STATUS_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {COMMISSION_STATUS_LABELS[opt]}
                                </option>
                              ))}
                            </select>
                          </div>
                          {payment.billingType === 'efectivo' && (
                            <p className="text-[10px] font-semibold text-[#8a6328]">
                              Histórico heredado (sin factura — revisar con asesor)
                            </p>
                          )}
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[160px_1fr]">
                            <input
                              type="text"
                              value={payment.invoiceNumber || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { invoiceNumber: e.target.value })
                              }
                              placeholder="Nº factura (obligatorio al facturar)"
                              className={`${inputClass} font-mono`}
                            />
                            <input
                              type="text"
                              value={payment.note || ''}
                              onChange={(e) =>
                                handleUpdatePayment(payment.id, { note: e.target.value })
                              }
                              placeholder="Concepto (ej. 1er hito fijo + variable, certificación 2...)"
                              className={inputClass}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              {commissionPayments.length === 0 && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Estado de comisión
                    </label>
                    <select
                      value={commissionStatus}
                      onChange={(e) => setCommissionStatus(e.target.value as CommissionStatus)}
                      className={inputClass}
                    >
                      {commissionStatus === 'pendiente' && (
                        <option value="pendiente">Pendiente (heredado)</option>
                      )}
                      {ACTIVE_COMMISSION_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {COMMISSION_STATUS_LABELS[opt]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Medio de pago (facturación obligatoria)
                    </label>
                    <select
                      value={commissionPaymentMethod}
                      onChange={(e) =>
                        setCommissionPaymentMethod(e.target.value as CollabPaymentMethod)
                      }
                      className={inputClass}
                    >
                      {COLLAB_PAYMENT_METHOD_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {COLLAB_PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Nº factura
                    </label>
                    <input
                      type="text"
                      value={invoiceNumber}
                      onChange={(e) => setInvoiceNumber(e.target.value)}
                      placeholder="Ej. 2027-001"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                      Fecha de factura / cobro
                    </label>
                    <input
                      type="date"
                      value={commissionPaidDate}
                      onChange={(e) => setCommissionPaidDate(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </>
              )}
              {collabInvoiceWa && (
                <div className="sm:col-span-2 flex items-end">
                  <a
                    href={collabInvoiceWa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-1.5 border border-[#15803d]/30 bg-white px-3 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WA recordatorio a colaborador
                  </a>
                </div>
              )}
            </div>
          </section>

          {/* Real collections by collaborator (from client) */}
          <section className="space-y-3 border border-[#005AA7]/25 bg-[#f4f8fc] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#005AA7]">
                  Cobros reales del colaborador al cliente ({collabPayments.length})
                </h3>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">
                  Magnitud distinta de tu comisión: registra cuánto dinero ha cobrado realmente el
                  colaborador del cliente y el justificante.
                </p>
              </div>
              <div className="text-right text-[11px] tabular-nums">
                <div className="font-bold text-[#005AA7]">
                  Cobrado: {formatEur(collabCollectedTotal)}
                </div>
                {collabPendingFromClient !== undefined && (
                  <div className="text-[#5a6470]">
                    Pendiente obra: {formatEur(collabPendingFromClient)}
                  </div>
                )}
              </div>
            </div>

            {collabPayments.length > 0 && (
              <ul className="divide-y divide-[#14263D]/10 border border-[#14263D]/12 bg-white">
                {collabPayments.map((cp, idx) => {
                  const rowBreak = hybridBreakdown.breakdown[idx];
                  return (
                    <li
                      key={cp.id}
                      className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tabular-nums text-[11px] font-semibold text-[#14263D]">
                            {cp.date}
                          </span>
                          {cp.method && (
                            <span className="border border-[#14263D]/15 bg-[#F5F6F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#14263D]">
                              {COLLAB_PAYMENT_METHOD_LABELS[cp.method]}
                            </span>
                          )}
                          {cp.reference ? (
                            <span className="font-mono text-[10px] text-[#005AA7]">
                              Just.: {cp.reference}
                            </span>
                          ) : (
                            <span className="border border-[#C69A57]/50 bg-[#faf7f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#8a6328]">
                              Sin justificante
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleCollabPaymentVerified(cp.id)}
                            className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-semibold ${
                              cp.verified
                                ? 'border-[#15803d]/35 bg-[#f4fbf6] text-[#15803d]'
                                : 'border-[#14263D]/15 bg-white text-[#5a6470]'
                            }`}
                          >
                            {cp.verified ? 'Verificado' : 'Marcar verificado'}
                          </button>
                          {rowBreak?.isFirstAccrual && (
                            <span className="border border-[#8a6328]/35 bg-[#faf7f1] px-1.5 py-0.5 text-[10px] font-bold text-[#8a6328]">
                              1er cobro · activa fijo
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] tabular-nums text-[#5a6470]">
                          Base imp.: <strong>{formatEur(rowBreak?.taxableBase ?? cp.amount)}</strong>
                          {rowBreak && rowBreak.obraVatAmount > 0
                            ? ` · IVA obra (info.): ${formatEur(rowBreak.obraVatAmount)}`
                            : ''}
                          {rowBreak
                            ? ` → Comisión dev.: ${formatEur(rowBreak.totalGenerated)} (fijo ${formatEur(rowBreak.fixedApplied)} + var. ${formatEur(rowBreak.variableApplied)})`
                            : ''}
                        </p>
                        {(cp.note || cp.recordedBy) && (
                          <p className="text-[10px] text-[#5a6470]">
                            {cp.note ? cp.note : ''}
                            {cp.note && cp.recordedBy ? ' · ' : ''}
                            {cp.recordedBy ? `Reg.: ${cp.recordedBy}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-bold tabular-nums text-[#005AA7]">
                          {formatEur(cp.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCollabPayment(cp.id)}
                          aria-label="Quitar cobro de colaborador"
                          className="cursor-pointer p-0.5 text-[#5a6470] hover:text-[#9b1c1c]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <input
                type="date"
                value={newCollabPayDate}
                onChange={(e) => setNewCollabPayDate(e.target.value)}
                className={inputClass}
                aria-label="Fecha del cobro"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={newCollabPayAmount}
                onChange={(e) => handleCollabPayAmountChange(e.target.value)}
                placeholder="Total recibido €"
                className={`${inputClass} tabular-nums`}
              />
              <div className="flex gap-1">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={newCollabPayBase}
                  onChange={(e) => setNewCollabPayBase(e.target.value)}
                  placeholder="Base sin IVA €"
                  className={`${inputClass} tabular-nums`}
                />
                <button
                  type="button"
                  onClick={handleSplitVatNewCollabPay}
                  title={`IVA obra ${newCollabPayVatRate}% aplicado automáticamente. Pulsa para alternar entre ${siteConfig.commissionConfig.defaultVatRate ?? 21}% y ${siteConfig.commissionConfig.defaultWorkReducedVatRate ?? 10}%.`}
                  className="shrink-0 cursor-pointer border border-[#005AA7]/30 bg-white px-1.5 text-[10px] font-bold text-[#005AA7] hover:bg-[#e6f0fa]"
                >
                  ÷{String(1 + newCollabPayVatRate / 100).replace('.', ',')}
                </button>
              </div>
              <input
                type="number"
                min={0}
                step="0.01"
                value={newCollabPayVat}
                onChange={(e) => setNewCollabPayVat(e.target.value)}
                placeholder="IVA obra € (info.)"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[135px_1fr_1fr]">
              <select
                value={newCollabPayMethod}
                onChange={(e) => setNewCollabPayMethod(e.target.value as CollabPaymentMethod)}
                className={inputClass}
              >
                {COLLAB_PAYMENT_METHOD_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {COLLAB_PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newCollabPayRef}
                onChange={(e) => setNewCollabPayRef(e.target.value)}
                placeholder="Justificante / nº factura / transf."
                className={inputClass}
              />
              <input
                type="text"
                value={newCollabPayNote}
                onChange={(e) => setNewCollabPayNote(e.target.value)}
                placeholder="Concepto (ej. anticipo, certificación...)"
                className={inputClass}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-[#14263D]">
                <input
                  type="checkbox"
                  checked={newCollabPayVerified}
                  onChange={(e) => setNewCollabPayVerified(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#15803d]"
                />
                Cobro verificado con justificante
              </label>
              <button
                type="button"
                onClick={handleAddCollabPayment}
                className="inline-flex cursor-pointer items-center gap-1 bg-[#005AA7] px-3 py-2 text-xs font-semibold text-white hover:bg-[#004682]"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir cobro
              </button>
            </div>
          </section>

          {/* Profitability & Acquisition cost */}
          <section className="grid grid-cols-1 gap-3 border border-[#15803d]/25 bg-[#f4fbf6] p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-[#15803d]">
                Coste de captación / gestión (€)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={acquisitionCost}
                onChange={(e) => setAcquisitionCost(e.target.value)}
                placeholder="Ej. 45 (Google Ads, gestión...)"
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div className="flex flex-col justify-center border border-[#15803d]/20 bg-white px-3 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5a6470]">
                Rentabilidad bruta del proyecto (sin impuestos)
              </span>
              <span
                className={`mt-0.5 text-base font-bold tabular-nums ${
                  projectNetProfit !== undefined && projectNetProfit < 0
                    ? 'text-[#9b1c1c]'
                    : 'text-[#15803d]'
                }`}
              >
                {projectNetProfit !== undefined ? formatEur(projectNetProfit) : '—'}
              </span>
              <span className="text-[10px] text-[#5a6470]">
                Comisión generada − coste de captación
              </span>
            </div>
          </section>

          {/* Incidents */}
          <section className="space-y-3 border border-[#9b1c1c]/20 bg-[#fef8f8] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#9b1c1c]">
                  Incidencias ({incidents.length})
                  {openIncidentsCount > 0 ? ` · ${openIncidentsCount} abiertas` : ''}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#5a6470]">
                  Cancelaciones, devoluciones, impagos o reclamaciones asociadas a este proyecto.
                </p>
              </div>
              {incidentsTotalAmount > 0 && (
                <span className="text-xs font-bold tabular-nums text-[#9b1c1c]">
                  Importe abierto: {formatEur(incidentsTotalAmount)}
                </span>
              )}
            </div>

            {incidents.length > 0 && (
              <ul className="space-y-2">
                {incidents.map((inc) => (
                  <li
                    key={inc.id}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/12 bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold tabular-nums text-[#5a6470]">
                          {inc.date}
                        </span>
                        <span className="border border-[#9b1c1c]/25 bg-[#fef2f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                          {INCIDENT_TYPE_LABELS[inc.type]}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleIncidentStatus(inc.id)}
                          className={`cursor-pointer border px-1.5 py-0.5 text-[10px] font-semibold ${
                            inc.status === 'abierta'
                              ? 'border-[#C69A57]/50 bg-[#faf7f1] text-[#8a6328]'
                              : 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
                          }`}
                        >
                          {INCIDENT_STATUS_LABELS[inc.status]} (cambiar)
                        </button>
                        {typeof inc.amount === 'number' && (
                          <span className="font-bold tabular-nums text-[#9b1c1c]">
                            {formatEur(inc.amount)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#333333]">{inc.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveIncident(inc.id)}
                      aria-label="Eliminar incidencia"
                      className="cursor-pointer p-0.5 text-[#5a6470] hover:text-[#9b1c1c]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[135px_125px_105px_1fr]">
              <select
                value={newIncidentType}
                onChange={(e) => setNewIncidentType(e.target.value as IncidentType)}
                className={inputClass}
              >
                {INCIDENT_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {INCIDENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newIncidentDate}
                onChange={(e) => setNewIncidentDate(e.target.value)}
                className={inputClass}
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={newIncidentAmount}
                onChange={(e) => setNewIncidentAmount(e.target.value)}
                placeholder="€ (opc.)"
                className={`${inputClass} tabular-nums`}
              />
              <input
                type="text"
                value={newIncidentNote}
                onChange={(e) => setNewIncidentNote(e.target.value)}
                placeholder="Detalle de la incidencia..."
                className={inputClass}
              />
            </div>
            <button
              type="button"
              onClick={handleAddIncident}
              className="inline-flex cursor-pointer items-center gap-1 border border-[#9b1c1c]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#9b1c1c] hover:bg-[#fef2f2]"
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar incidencia
            </button>
          </section>

          {/* Internal notes */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Notas internas
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Anotaciones privadas sobre llamadas, preferencias del cliente, condiciones..."
              className={`${inputClass} resize-y`}
            />
          </div>

          {/* Economic audit trail (collapsible) */}
          <section className="border border-[#14263D]/12 bg-[#F5F6F7]">
            <button
              type="button"
              onClick={() => setShowAuditLog((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-[#14263D]"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[#5a6470]" />
                Registro de auditoría económica ({auditEntries.length})
              </span>
              {showAuditLog ? (
                <ChevronUp className="h-3.5 w-3.5 text-[#5a6470]" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 text-[#5a6470]" />
              )}
            </button>
            {showAuditLog && (
              <div className="border-t border-[#14263D]/10 bg-white px-4 py-3 text-[11px]">
                {auditEntries.length === 0 ? (
                  <p className="text-[#5a6470]">
                    Sin cambios económicos registrados todavía. Cada modificación en tarifas, cobros o
                    liquidaciones quedará anotada automáticamente.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {[...auditEntries].reverse().map((entry) => (
                      <li
                        key={entry.id}
                        className="border-b border-[#14263D]/8 pb-1.5 last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] text-[#5a6470]">
                            {entry.at.slice(0, 16).replace('T', ' ')}
                          </span>
                          <span className="font-bold text-[#14263D]">{entry.field}</span>
                          <span className="text-[#5a6470]">por {entry.by}</span>
                        </div>
                        <p className="text-[#333333]">
                          {entry.oldValue ? `${entry.oldValue} → ` : ''}
                          {entry.newValue || ''}
                          {entry.reason ? ` · Motivo: ${entry.reason}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          {/* Work milestones & photos (synced to public /estado and collaborator portal) */}
          <section className="space-y-3 border border-[#14263D]/15 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                  Hitos de obra y progreso ({computeMilestoneProgress(milestones)}%)
                </h3>
                <p className="text-[11px] text-[#5a6470]">
                  Al guardar se sincroniza automáticamente con la página pública /estado del cliente.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {milestones.length === 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setMilestones(
                        DEFAULT_MILESTONE_TEMPLATES.map((tpl) => ({
                          id: createClientItemId('ms'),
                          phase: tpl.phase,
                          title: tpl.title,
                          completed: false,
                        })),
                      )
                    }
                    className="cursor-pointer border border-[#14263D]/20 bg-[#F5F6F7] px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#e8ecf1]"
                  >
                    Cargar plantilla estándar
                  </button>
                )}
                {selectedCollabObj && (
                  <button
                    type="button"
                    disabled={syncingPortalLead}
                    onClick={async () => {
                      setSyncingPortalLead(true);
                      try {
                        const syncedAt = new Date().toISOString();
                        await syncLeadToPortalProject(
                          {
                            ...lead,
                            status,
                            quoteAmount: parsedQuote,
                            commissionFixedAmount: parsedFixedAmount,
                            commissionPercent: parsedPct,
                            commissionStatus,
                            assignedDate: assignedDate || undefined,
                            milestonesJson: serializeWorkMilestones(milestones),
                            quoteAddonsJson: serializeQuoteAddons(quoteAddons),
                            collabPaymentsJson: serializeCollabPayments(collabPayments),
                          },
                          selectedCollabObj,
                        );
                        await updateAdminLead(lead.id, { portalSyncedAt: syncedAt });
                        onUpdated({ ...lead, portalSyncedAt: syncedAt, updatedAt: new Date() });
                        onNotify?.(`Proyecto ${lead.referenceId} sincronizado al portal del colaborador.`);
                      } catch (e) {
                        setSaveError(e instanceof Error ? e.message : 'No se pudo sincronizar al portal.');
                      } finally {
                        setSyncingPortalLead(false);
                      }
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/35 bg-[#f4f8fc] px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa] disabled:opacity-60"
                  >
                    {syncingPortalLead ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3 w-3" />
                    )}
                    Sincronizar portal
                  </button>
                )}
                {onIssueInvoice && (
                  <button
                    type="button"
                    onClick={() => onIssueInvoice(lead, selectedCollabObj)}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#C69A57] px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#d5aa68]"
                  >
                    <Receipt className="h-3 w-3" />
                    Emitir factura
                  </button>
                )}
              </div>
            </div>

            {lead.latestSurveyRating && (
              <div className="flex flex-wrap items-center gap-2 border border-[#C69A57]/40 bg-[#faf7f1] px-3 py-2 text-xs text-[#5a4218]">
                <Star className="h-3.5 w-3.5 fill-[#C69A57] text-[#C69A57]" />
                <span className="font-bold">Valoración del cliente: {lead.latestSurveyRating}/5</span>
                {lead.latestSurveyComment && <span>· «{lead.latestSurveyComment}»</span>}
              </div>
            )}

            <div className="space-y-2">
              {milestones.map((ms) => (
                <div
                  key={ms.id}
                  className="grid grid-cols-1 gap-2 border border-[#14263D]/10 bg-[#F5F6F7] p-2.5 sm:grid-cols-12 sm:items-center"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#14263D] sm:col-span-4">
                    <input
                      type="checkbox"
                      checked={ms.completed}
                      onChange={(e) =>
                        setMilestones((prev) =>
                          prev.map((m) =>
                            m.id === ms.id
                              ? {
                                  ...m,
                                  completed: e.target.checked,
                                  date: e.target.checked && !m.date ? getTodayMadridIso() : m.date,
                                }
                              : m,
                          ),
                        )
                      }
                      className="h-4 w-4 accent-[#15803d]"
                    />
                    <span className={ms.completed ? 'line-through text-[#5a6470]' : ''}>
                      [{ms.phase}] {ms.title}
                    </span>
                  </label>
                  <input
                    type="date"
                    value={ms.date || ''}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((m) =>
                          m.id === ms.id ? { ...m, date: e.target.value || undefined } : m,
                        ),
                      )
                    }
                    className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-2"
                  />
                  <select
                    value={ms.photoStage || 'durante'}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((m) =>
                          m.id === ms.id
                            ? { ...m, photoStage: e.target.value as 'antes' | 'durante' | 'despues' }
                            : m,
                        ),
                      )
                    }
                    className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-2"
                  >
                    <option value="antes">Antes</option>
                    <option value="durante">Durante</option>
                    <option value="despues">Después</option>
                  </select>
                  <input
                    type="url"
                    value={ms.photoUrl || ''}
                    onChange={(e) =>
                      setMilestones((prev) =>
                        prev.map((m) =>
                          m.id === ms.id ? { ...m, photoUrl: e.target.value || undefined } : m,
                        ),
                      )
                    }
                    placeholder="https://... foto"
                    className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px] sm:col-span-3"
                  />
                  <button
                    type="button"
                    onClick={() => setMilestones((prev) => prev.filter((m) => m.id !== ms.id))}
                    className="flex h-7 w-7 cursor-pointer items-center justify-center border border-[#9b1c1c]/20 text-[#9b1c1c] hover:bg-[#fef2f2] sm:col-span-1"
                    aria-label={`Eliminar hito ${ms.title}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={newMsPhase}
                onChange={(e) => setNewMsPhase(e.target.value)}
                placeholder="Fase"
                className={`${inputClass} sm:col-span-3`}
              />
              <input
                type="text"
                value={newMsTitle}
                onChange={(e) => setNewMsTitle(e.target.value)}
                placeholder="Nuevo hito (ej. Colocación suelo)"
                className={`${inputClass} sm:col-span-6`}
              />
              <button
                type="button"
                onClick={() => {
                  if (!newMsTitle.trim()) return;
                  setMilestones((prev) => [
                    ...prev,
                    {
                      id: createClientItemId('ms'),
                      phase: newMsPhase.trim() || 'Obra',
                      title: newMsTitle.trim(),
                      completed: false,
                    },
                  ]);
                  setNewMsTitle('');
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1 bg-[#14263D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5" />
                Añadir hito
              </button>
            </div>

            <input
              type="text"
              value={publicNoteDraft}
              onChange={(e) => setPublicNoteDraft(e.target.value)}
              placeholder="Nota pública breve visible para el cliente en /estado (sin datos internos)"
              className={inputClass}
            />
          </section>

          <LeadNotificationsCard
            lead={{ ...lead, name, email, phone, serviceType, status }}
            publicBaseUrl={opsSettings?.publicBaseUrl}
            onNotify={onNotify}
          />

          {opsSettings && onTokenCreated && onNotify && (
            <ApprovalLinksCard
              leadId={lead.id}
              leadReference={lead.referenceId}
              collaboratorId={collaboratorId || lead.collaboratorId}
              collaboratorName={collaboratorName || lead.collaboratorName}
              recipientName={name}
              recipientEmail={email}
              defaultTitle={`${lead.referenceId} · ${serviceType}`}
              defaultSummary={description.slice(0, 600)}
              defaultAmountExVat={totalQuoteWithAddons}
              existingTokens={approvalTokens.filter((t) => t.leadId === lead.id)}
              settings={opsSettings}
              adminEmail={adminEmail || 'admin'}
              allowedKinds={['ampliacion', 'presupuesto', 'encuesta']}
              onTokenCreated={onTokenCreated}
              onSyncApproved={async (tok) => {
                try {
                  if (tok.kind === 'encuesta' && tok.rating) {
                    await updateAdminLead(lead.id, {
                      latestSurveyRating: tok.rating,
                      latestSurveyComment: tok.decisionNote || null,
                    });
                    onUpdated({
                      ...lead,
                      latestSurveyRating: tok.rating,
                      latestSurveyComment: tok.decisionNote,
                      updatedAt: new Date(),
                    });
                    if (selectedCollabObj) {
                      const prevCount = selectedCollabObj.reviewsCount || 0;
                      const prevAvg = selectedCollabObj.avgRating || 0;
                      const nextCount = prevCount + 1;
                      const nextAvg = Math.round(((prevAvg * prevCount + tok.rating) / nextCount) * 100) / 100;
                      await updateAdminCollaborator(selectedCollabObj.id, {
                        avgRating: nextAvg,
                        reviewsCount: nextCount,
                      });
                      onCollabUpdated?.({
                        ...selectedCollabObj,
                        avgRating: nextAvg,
                        reviewsCount: nextCount,
                      });
                    }
                  }
                  await markApprovalSynced(tok.tokenId);
                  onTokenCreated();
                  onNotify('Respuesta online sincronizada en el expediente.');
                } catch {
                  setSaveError('No se pudo sincronizar la respuesta online.');
                }
              }}
              onNotify={onNotify}
            />
          )}

          {/* Contratos y protección comercial vinculados */}
          {(() => {
            const leadContracts = contracts.filter(
              (c) => c.leadId === lead.id || c.leadReference === lead.referenceId,
            );
            const leadProtections = protections.filter(
              (p) => p.leadId === lead.id || p.leadReference === lead.referenceId,
            );
            return (
              <section className="space-y-3 border border-[#005AA7]/25 bg-[#f4f8fc] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#005AA7]">
                    Contratos y protección comercial (12m) ({leadContracts.length + leadProtections.length})
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {onGenerateContract && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateContract({
                              type: 'acuerdo_proyecto',
                              collaboratorId: collaboratorId || lead.collaboratorId,
                              leadId: lead.id,
                            })
                          }
                          className="cursor-pointer border border-[#005AA7]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                        >
                          + Acuerdo proyecto
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateContract({
                              type: 'condiciones_cliente',
                              collaboratorId: collaboratorId || lead.collaboratorId,
                              leadId: lead.id,
                            })
                          }
                          className="cursor-pointer border border-[#14263D]/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
                        >
                          + Info cliente
                        </button>
                      </>
                    )}
                    {onOpenProtection && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenProtection({
                            leadId: lead.id,
                            collaboratorId: collaboratorId || lead.collaboratorId,
                          })
                        }
                        className="cursor-pointer bg-[#14263D] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1e3756]"
                      >
                        + Protección 12m
                      </button>
                    )}
                  </div>
                </div>
                {leadContracts.length === 0 && leadProtections.length === 0 ? (
                  <p className="text-xs text-[#5a6470]">
                    Sin documentos contractuales ni registro de protección 12m vinculados todavía a{' '}
                    {lead.referenceId}.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {leadContracts.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/10 bg-white px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenContract?.(c)}
                          className="min-w-0 cursor-pointer text-left hover:underline"
                        >
                          <span className="font-mono font-bold text-[#005AA7]">
                            {c.contractNumber}
                          </span>{' '}
                          <span className="font-semibold text-[#14263D]">
                            {CONTRACT_TYPE_SHORT_LABELS[c.type]}
                          </span>
                          <span className="ml-2 text-[10px] text-[#5a6470]">
                            {formatDateEsShort(c.issueDate)}
                          </span>
                        </button>
                        <div className="flex items-center gap-2">
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] font-semibold ${CONTRACT_STATUS_STYLES[c.status]}`}
                          >
                            {CONTRACT_STATUS_LABELS[c.status]}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadContractPdf(c, siteConfig.brandName, CONTRACT_LOGO_URL)
                            }
                            className="cursor-pointer border border-[#14263D]/20 bg-[#F5F6F7] px-2 py-0.5 text-[10px] font-semibold text-[#14263D] hover:bg-[#e6f0fa]"
                          >
                            PDF
                          </button>
                        </div>
                      </li>
                    ))}
                    {leadProtections.map((p) => {
                      const st = getEffectiveProtectionStatus(p);
                      return (
                        <li
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 border border-[#005AA7]/25 bg-white px-3 py-2"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onOpenProtection?.({
                                leadId: lead.id,
                                collaboratorId: p.collaboratorId,
                                record: p,
                              })
                            }
                            className="min-w-0 cursor-pointer text-left hover:underline"
                          >
                            <span className="font-mono font-bold text-[#005AA7]">
                              {p.protectionNumber}
                            </span>{' '}
                            <span className="font-semibold text-[#14263D]">
                              Protección 12m ({p.collaboratorName})
                            </span>
                            <span className="ml-2 text-[10px] text-[#5a6470]">
                              Hasta {formatDateEsShort(p.endDate)}
                            </span>
                          </button>
                          <span
                            className={`border px-1.5 py-0.5 text-[10px] font-semibold ${PROTECTION_STATUS_STYLES[st]}`}
                          >
                            {PROTECTION_STATUS_LABELS[st]}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })()}

          {/* Delete block (2-step inline) */}
          <div className="border-t border-[#14263D]/10 pt-4">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#9b1c1c] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar esta solicitud
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#9b1c1c]/25 bg-[#fef2f2] p-3 text-xs">
                <span className="font-semibold text-[#9b1c1c]">
                  ¿Seguro? Se borrará permanentemente {lead.referenceId}.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1 font-semibold text-[#14263D]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="inline-flex cursor-pointer items-center gap-1 bg-[#9b1c1c] px-3 py-1 font-semibold text-white disabled:opacity-60"
                  >
                    {deleting && <Loader2 className="h-3 w-3 animate-spin" />}
                    Confirmar borrado
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <div className="min-h-[1rem] text-xs">
            {saveError && <span className="font-semibold text-[#9b1c1c]">{saveError}</span>}
            {!saveError && saveMsg && (
              <span className="font-semibold text-[#15803d]">{saveMsg}</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Guardar cambios
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
