import {
  type CollaboratorRecord,
  ENTITY_TYPE_LABELS,
} from '../../services/collaboratorsStore';
import {
  CLOSURE_REASON_LABELS,
  COMMISSION_BILLING_TYPE_LABELS,
  COMMISSION_MODE_LABELS,
  COMMISSION_STATUS_LABELS,
  getClientGroupKey,
  getLeadAccruedCommission,
  getLeadHybridBreakdown,
  getLeadTotalQuote,
  LEAD_STATUS_LABELS,
  type LeadRecord,
  type LeadStatus,
  parseCollabPayments,
  parseLeadIncidents,
  parseQuoteVersions,
  parseSentCollaborators,
  type SentCollaboratorStatus,
  sumCollabPayments,
} from '../../services/leadsStore';
export { getClientGroupKey };
import {
  COMMISSION_PAYMENT_METHOD_LABELS,
  parseCommissionTermsSnapshot,
  SNAPSHOT_SOURCE_LABELS,
} from '../../utils/commissions';
import { downloadCsv } from '../../utils/csv';

export const LEAD_STATUS_STYLES: Record<LeadStatus, string> = {
  nuevo: 'bg-[#e6f0fa] text-[#005AA7] border-[#005AA7]/25',
  buscando_colaborador: 'bg-[#faf4e8] text-[#8f6728] border-[#C69A57]/40',
  presupuestado: 'bg-[#eef2f6] text-[#14263D] border-[#14263D]/25',
  cerrado: 'bg-[#f4fbf6] text-[#15803d] border-[#15803d]/25',
};

export const LEAD_LOST_STYLE = 'bg-[#f3f4f6] text-[#4b5563] border-[#d1d5db]';

export const COLLAB_STATUS_STYLES: Record<CollaboratorRecord['status'], string> = {
  nuevo: 'bg-[#e6f0fa] text-[#005AA7] border-[#005AA7]/25',
  en_contacto: 'bg-[#faf4e8] text-[#8f6728] border-[#C69A57]/40',
  activo: 'bg-[#f4fbf6] text-[#15803d] border-[#15803d]/25',
  descartado: 'bg-[#fef2f2] text-[#9b1c1c] border-[#9b1c1c]/20',
};

export const SENT_STATUS_STYLES: Record<SentCollaboratorStatus, string> = {
  enviada: 'bg-[#f5f6f7] text-[#333333] border-[#14263D]/15',
  interesada: 'bg-[#e6f0fa] text-[#005AA7] border-[#005AA7]/25',
  rechazada: 'bg-[#fef2f2] text-[#9b1c1c] border-[#9b1c1c]/20',
  presupuesto: 'bg-[#faf4e8] text-[#8f6728] border-[#C69A57]/40',
  ganadora: 'bg-[#f4fbf6] text-[#15803d] border-[#15803d]/25',
};

export function formatDate(date: Date | null): string {
  if (!date) return 'Reciente';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(date: Date | null): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatEur(amount: number | undefined): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatPhoneForWa(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 9 && /^[6789]/.test(digits)) {
    return `34${digits}`;
  }
  return digits;
}

export function isStaleNewLead(lead: LeadRecord): boolean {
  if (lead.status !== 'nuevo' || !lead.createdAt) return false;
  return Date.now() - lead.createdAt.getTime() > 48 * 60 * 60 * 1000;
}

export interface InsuranceStatusInfo {
  state: 'none' | 'ok' | 'expiring' | 'expired';
  daysLeft: number | null;
  label: string;
}

export function getInsuranceStatus(
  collab: Pick<CollaboratorRecord, 'hasInsurance' | 'insuranceExpiryDate'>,
): InsuranceStatusInfo {
  const exp = collab.insuranceExpiryDate;
  if (!exp || !/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
    if (collab.hasInsurance) {
      return { state: 'ok', daysLeft: null, label: 'RC confirmado (sin fecha)' };
    }
    return { state: 'none', daysLeft: null, label: 'Sin confirmar' };
  }
  const [y, m, d] = exp.split('-').map(Number);
  const expiryMs = new Date(y, m - 1, d, 23, 59, 59).getTime();
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const daysLeft = Math.floor((expiryMs - todayStart) / (24 * 60 * 60 * 1000));
  if (daysLeft < 0) {
    return {
      state: 'expired',
      daysLeft,
      label: `RC vencido (${Math.abs(daysLeft)} d)`,
    };
  }
  if (daysLeft <= 30) {
    return {
      state: 'expiring',
      daysLeft,
      label: daysLeft === 0 ? 'RC vence hoy' : `RC vence en ${daysLeft} d`,
    };
  }
  return {
    state: 'ok',
    daysLeft,
    label: `RC vigente hasta ${d.toString().padStart(2, '0')}/${m.toString().padStart(2, '0')}/${y}`,
  };
}

export function isLeadWon(lead: LeadRecord): boolean {
  if (lead.status !== 'cerrado') return false;
  // Legacy closed records without closureReason count as won ONLY if commission/quote exists
  if (!lead.closureReason) {
    return typeof lead.commissionAmount === 'number' && lead.commissionAmount > 0;
  }
  return lead.closureReason === 'ganada';
}

export function isLeadLost(lead: LeadRecord): boolean {
  return lead.status === 'cerrado' && !isLeadWon(lead);
}

export function getQuarterInfo(isoDateOrDate: string | Date | null): { year: number; quarter: 1 | 2 | 3 | 4; key: string } | null {
  let d: Date | null = null;
  if (typeof isoDateOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(isoDateOrDate)) {
    const [y, m, day] = isoDateOrDate.split('-').map(Number);
    d = new Date(y, m - 1, day);
  } else if (isoDateOrDate instanceof Date) {
    d = isoDateOrDate;
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  const quarter = (Math.floor(d.getMonth() / 3) + 1) as 1 | 2 | 3 | 4;
  return { year, quarter, key: `${year}-T${quarter}` };
}

export function getLeadBillingDate(lead: LeadRecord): Date | string | null {
  return lead.commissionPaidDate || lead.updatedAt || lead.createdAt;
}

export interface ClientGroup {
  key: string;
  name: string;
  email: string;
  phone: string;
  location: string;
  leads: LeadRecord[];
  latestDate: Date | null;
  totalQuoted: number;
  totalContracted: number;
  totalCollabCollected: number;
  totalAccruedCommission: number;
  totalCommissionConfirmed: number;
}

export function buildClientGroups(leads: LeadRecord[]): ClientGroup[] {
  const map = new Map<string, ClientGroup>();
  for (const lead of leads) {
    const key = getClientGroupKey(lead);
    const existing = map.get(key);
    const totalQuote = getLeadTotalQuote(lead) ?? 0;
    const won = isLeadWon(lead);
    const leadQuote = !isLeadLost(lead) ? totalQuote : 0;
    const leadContracted = won ? totalQuote : 0;
    const leadCollabCollected = sumCollabPayments(parseCollabPayments(lead.collabPaymentsJson));
    const leadAccrued = getLeadAccruedCommission(lead);
    const leadComm = won && typeof lead.commissionAmount === 'number' ? lead.commissionAmount : 0;
    if (!existing) {
      map.set(key, {
        key,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        location: lead.location,
        leads: [lead],
        latestDate: lead.createdAt,
        totalQuoted: leadQuote,
        totalContracted: leadContracted,
        totalCollabCollected: leadCollabCollected,
        totalAccruedCommission: leadAccrued,
        totalCommissionConfirmed: leadComm,
      });
    } else {
      existing.leads.push(lead);
      existing.totalQuoted += leadQuote;
      existing.totalContracted += leadContracted;
      existing.totalCollabCollected += leadCollabCollected;
      existing.totalAccruedCommission += leadAccrued;
      existing.totalCommissionConfirmed += leadComm;
      if (lead.createdAt && (!existing.latestDate || lead.createdAt > existing.latestDate)) {
        existing.latestDate = lead.createdAt;
        existing.name = lead.name || existing.name;
        existing.phone = lead.phone || existing.phone;
        existing.location = lead.location || existing.location;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const ta = a.latestDate?.getTime() || 0;
    const tb = b.latestDate?.getTime() || 0;
    return tb - ta;
  });
}

export interface CollaboratorStats {
  assignedCount: number;
  sentCount: number;
  quotedCount: number;
  wonCount: number;
  closeRatePercent: number | null;
  totalQuoted: number;
  totalCommission: number;
  linkedLeads: LeadRecord[];
}

export function computeCollaboratorStats(
  collab: CollaboratorRecord,
  leads: LeadRecord[],
): CollaboratorStats {
  const normalizedName = collab.companyName.trim().toLowerCase();
  const linkedMap = new Map<string, LeadRecord>();
  let assignedCount = 0;
  let sentCount = 0;
  let quotedCount = 0;
  let wonCount = 0;
  let totalQuoted = 0;
  let totalCommission = 0;

  for (const lead of leads) {
    const isAssigned =
      (lead.collaboratorId && lead.collaboratorId === collab.id) ||
      (!lead.collaboratorId &&
        Boolean(lead.collaboratorName) &&
        lead.collaboratorName!.trim().toLowerCase() === normalizedName);

    const sentEntries = parseSentCollaborators(lead.sentCollaborators);
    const matchingSent = sentEntries.filter(
      (entry) => entry.name.trim().toLowerCase() === normalizedName,
    );

    if (matchingSent.length > 0) {
      sentCount += 1;
      if (
        matchingSent.some(
          (entry) => entry.status === 'presupuesto' || entry.status === 'ganadora',
        )
      ) {
        quotedCount += 1;
      }
      linkedMap.set(lead.id, lead);
    }

    if (isAssigned) {
      assignedCount += 1;
      linkedMap.set(lead.id, lead);
      if (typeof lead.quoteAmount === 'number' && Number.isFinite(lead.quoteAmount)) {
        totalQuoted += lead.quoteAmount;
        if (matchingSent.length === 0) quotedCount += 1;
      }
      if (isLeadWon(lead)) {
        wonCount += 1;
        if (typeof lead.commissionAmount === 'number' && Number.isFinite(lead.commissionAmount)) {
          totalCommission += lead.commissionAmount;
        }
      }
    }
  }

  const denominator = Math.max(assignedCount, quotedCount);
  const closeRatePercent = denominator > 0 ? Math.round((wonCount / denominator) * 100) : null;

  return {
    assignedCount,
    sentCount,
    quotedCount,
    wonCount,
    closeRatePercent,
    totalQuoted: Math.round(totalQuoted * 100) / 100,
    totalCommission: Math.round(totalCommission * 100) / 100,
    linkedLeads: Array.from(linkedMap.values()).sort(
      (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0),
    ),
  };
}

// Editable WhatsApp templates (persisted locally in browser localStorage)
const WA_TEMPLATES_KEY = 'reformatec_wa_templates_v1';

export interface WaTemplatesConfig {
  senderName: string;
  firstContact: string;
  followUp: string;
  askPhotos: string;
  invoiceReminder: string;
  collabPitch: string;
}

export function slugifyBrandPrefix(brandName?: string): string {
  const clean = (brandName || 'reformatec')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return clean || 'reformatec';
}

export function getDefaultWaTemplates(
  brandName: string = 'Reformatec',
  businessMode: 'intermediacion' | 'ejecucion_directa' = 'intermediacion',
): WaTemplatesConfig {
  const firstContact =
    businessMode === 'ejecucion_directa'
      ? 'Hola {nombre}, soy {remitente}. Hemos recibido tu solicitud de {servicio} en {zona} (ref. {ref}). ¿Cuándo te viene bien comentar brevemente los detalles para preparar tu presupuesto?'
      : 'Hola {nombre}, soy {remitente}. Hemos recibido tu solicitud de {servicio} en {zona} (ref. {ref}). ¿Cuándo te viene bien comentar brevemente los detalles para buscar la mejor empresa colaboradora?';
  return {
    senderName: brandName,
    firstContact,
    followUp:
      'Hola {nombre}, soy {remitente}. Te escribo para hacer seguimiento de tu solicitud de {servicio} en {zona} (ref. {ref}). ¿Pudiste valorar la propuesta o necesitas que resolvamos alguna duda?',
    askPhotos:
      'Hola {nombre}, soy {remitente}. Para agilizar la valoración de tu {servicio} en {zona} (ref. {ref}), ¿podrías enviarnos 3 o 4 fotos actuales del espacio o un plano sencillo con medidas aproximadas?',
    invoiceReminder:
      'Hola {contacto}, soy {remitente}. Te escribo respecto a la obra cerrada {ref} ({servicio} en {zona}). Te envío recordatorio de la comisión acordada ({comision}){factura} para su gestión cuando te venga bien. ¡Gracias!',
    collabPitch:
      'Hola {contacto}, soy {remitente}. Tenemos una nueva oportunidad de {servicio} en {zona} (ref. {ref}). ¿Tenéis disponibilidad para valorarla y preparar presupuesto?',
  };
}

export const DEFAULT_WA_TEMPLATES: WaTemplatesConfig = getDefaultWaTemplates('Reformatec', 'intermediacion');

export function loadWaTemplates(): WaTemplatesConfig {
  if (typeof window === 'undefined') return DEFAULT_WA_TEMPLATES;
  try {
    const raw = window.localStorage.getItem(WA_TEMPLATES_KEY);
    if (!raw) return DEFAULT_WA_TEMPLATES;
    const parsed = JSON.parse(raw) as Partial<WaTemplatesConfig>;
    return {
      senderName: typeof parsed.senderName === 'string' && parsed.senderName.trim() ? parsed.senderName : DEFAULT_WA_TEMPLATES.senderName,
      firstContact: typeof parsed.firstContact === 'string' && parsed.firstContact.trim() ? parsed.firstContact : DEFAULT_WA_TEMPLATES.firstContact,
      followUp: typeof parsed.followUp === 'string' && parsed.followUp.trim() ? parsed.followUp : DEFAULT_WA_TEMPLATES.followUp,
      askPhotos: typeof parsed.askPhotos === 'string' && parsed.askPhotos.trim() ? parsed.askPhotos : DEFAULT_WA_TEMPLATES.askPhotos,
      invoiceReminder: typeof parsed.invoiceReminder === 'string' && parsed.invoiceReminder.trim() ? parsed.invoiceReminder : DEFAULT_WA_TEMPLATES.invoiceReminder,
      collabPitch: typeof parsed.collabPitch === 'string' && parsed.collabPitch.trim() ? parsed.collabPitch : DEFAULT_WA_TEMPLATES.collabPitch,
    };
  } catch {
    return DEFAULT_WA_TEMPLATES;
  }
}

export function saveWaTemplates(config: WaTemplatesConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WA_TEMPLATES_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage issues
  }
}

export function applyWaTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(v);
  }
  return out;
}

// Formula-safe CSV exports
export function exportLeadsToCsv(leads: LeadRecord[], brandName?: string): void {
  const headers = [
    'Referencia',
    'Fecha',
    'Estado',
    'Motivo cierre',
    'Tipo reforma',
    'Ubicacion',
    'Superficie m2',
    'Plazo',
    'Presupuesto orientativo',
    'Nombre',
    'Telefono',
    'Email',
    'Origen',
    'Adjuntos',
    'Colaborador',
    'Fecha asignacion',
    'Fecha presupuesto aceptado',
    'Presupuesto inicial EUR',
    'Presupuesto total EUR',
    'Versiones presupuesto',
    'Modalidad comision',
    'Origen tarifa (snapshot)',
    'Tramo comision',
    'Motivo ajuste tarifa',
    'Comision %',
    'Comision fija EUR',
    'Comision maxima estimada EUR',
    'Base imponible cobrada colab. EUR',
    'Comision devengada real EUR',
    'Cobrado por colaborador EUR',
    'Coste captacion EUR',
    'Rentabilidad bruta EUR',
    'Incidencias abiertas',
    'Incidencias resueltas',
    'Regimen facturacion',
    'Medio pago comision',
    'Etiqueta historico heredado',
    'Estado comision',
    'Num factura',
    'Fecha cobro/factura',
    'Proximo seguimiento',
    'Envios colaboradores',
    'Descripcion',
    'Notas internas',
  ];
  const rows = leads.map((lead) => {
    const totalQuote = getLeadTotalQuote(lead);
    const collabCollected = sumCollabPayments(parseCollabPayments(lead.collabPaymentsJson));
    const breakdown = getLeadHybridBreakdown(lead);
    const snapshot = parseCommissionTermsSnapshot(lead.commissionTermsSnapshotJson);
    const versions = parseQuoteVersions(lead.quoteVersionsJson);
    const incidents = parseLeadIncidents(lead.incidentsJson);
    const openIncidents = incidents.filter((inc) => inc.status === 'abierta').length;
    const resolvedIncidents = incidents.filter((inc) => inc.status === 'resuelta').length;
    const acqCost = typeof lead.acquisitionCost === 'number' ? lead.acquisitionCost : 0;
    const grossProfit =
      typeof lead.commissionAmount === 'number'
        ? Math.round((lead.commissionAmount - acqCost) * 100) / 100
        : acqCost > 0
          ? Math.round(-acqCost * 100) / 100
          : '';
    const isLegacyCash = lead.commissionBillingType === 'efectivo';
    return [
      lead.referenceId,
      lead.createdAt ? lead.createdAt.toISOString().slice(0, 10) : '',
      LEAD_STATUS_LABELS[lead.status] || lead.status,
      lead.closureReason ? CLOSURE_REASON_LABELS[lead.closureReason] : '',
      lead.serviceType,
      lead.location,
      lead.surfaceM2 ?? '',
      lead.timeline,
      lead.budget,
      lead.name,
      lead.phone,
      lead.email,
      lead.source || '',
      lead.attachmentsCount ?? 0,
      lead.collaboratorName || '',
      lead.assignedDate || '',
      lead.acceptedQuoteDate || '',
      lead.quoteAmount ?? '',
      totalQuote ?? '',
      versions.map((v) => `${v.versionLabel} (${v.date}): ${v.amount}€`).join(' ; '),
      COMMISSION_MODE_LABELS[lead.commissionMode || 'porcentaje'],
      snapshot ? SNAPSHOT_SOURCE_LABELS[snapshot.source] : '',
      lead.commissionTierLabel || snapshot?.tierLabel || '',
      lead.commissionOverrideReason || snapshot?.overrideReason || '',
      lead.commissionPercent ?? '',
      lead.commissionFixedAmount ?? '',
      lead.commissionAmount ?? '',
      breakdown.totalTaxableBase || '',
      breakdown.totalAccrued || '',
      collabCollected || '',
      lead.acquisitionCost ?? '',
      grossProfit,
      openIncidents || '',
      resolvedIncidents || '',
      COMMISSION_BILLING_TYPE_LABELS[lead.commissionBillingType || 'facturable'],
      lead.commissionPaymentMethod
        ? COMMISSION_PAYMENT_METHOD_LABELS[lead.commissionPaymentMethod]
        : '',
      isLegacyCash ? 'HISTORICO_SIN_FACTURA_REVISAR' : '',
      lead.commissionStatus ? COMMISSION_STATUS_LABELS[lead.commissionStatus] : '',
      lead.invoiceNumber || '',
      lead.commissionPaidDate || '',
      lead.nextFollowUpDate || '',
      (lead.sentCollaborators || '').replace(/\n/g, ' ; '),
      lead.description,
      lead.notes || '',
    ];
  });
  downloadCsv(`${slugifyBrandPrefix(brandName)}-solicitudes-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

export function exportClientsToCsv(groups: ClientGroup[], brandName?: string): void {
  const headers = [
    'Nombre',
    'Email',
    'Telefono',
    'Ultima zona',
    'Num solicitudes',
    'Ultima fecha',
    'Valor presupuestado EUR',
    'Valor contratado EUR',
    'Cobrado por colaboradores EUR',
    'Comision devengada EUR',
    'Comision estimada/confirmada EUR',
    'Referencias',
  ];
  const rows = groups.map((g) => [
    g.name,
    g.email,
    g.phone,
    g.location,
    g.leads.length,
    g.latestDate ? g.latestDate.toISOString().slice(0, 10) : '',
    g.totalQuoted || '',
    g.totalContracted || '',
    g.totalCollabCollected || '',
    g.totalAccruedCommission || '',
    g.totalCommissionConfirmed || '',
    g.leads.map((l) => l.referenceId).join(', '),
  ]);
  downloadCsv(`${slugifyBrandPrefix(brandName)}-clientes-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

export function exportCollaboratorsToCsv(
  collaborators: CollaboratorRecord[],
  leads: LeadRecord[],
  brandName?: string,
): void {
  const headers = [
    'Empresa',
    'Contacto',
    'Tipo perfil',
    'Telefono',
    'Email',
    'Zonas',
    'Especialidades',
    'Capacidad mensual',
    'Web / IG',
    'Seguro RC',
    'Vencimiento RC',
    'Estado',
    'Comision fija EUR',
    'Comision habitual %',
    'Fecha vigencia condiciones',
    'Especialidades tarifa',
    'Contrato aceptado',
    'Fecha aceptacion contrato',
    'Proximo seguimiento',
    'Origen',
    'Enviadas',
    'Asignadas',
    'Ganadas',
    'Comision generada EUR',
    'Notas internas',
  ];
  const rows = collaborators.map((c) => {
    const st = computeCollaboratorStats(c, leads);
    return [
      c.companyName,
      c.contactName,
      c.entityType ? ENTITY_TYPE_LABELS[c.entityType] : '',
      c.phone,
      c.email,
      c.provinces,
      c.specialties,
      c.monthlyCapacity || '',
      c.website || '',
      c.hasInsurance ? 'Sí' : 'No confirmado',
      c.insuranceExpiryDate || '',
      c.status,
      c.defaultFixedFee ?? '',
      c.defaultCommissionPercent ?? '',
      c.commissionEffectiveDate || '',
      c.commissionSpecialties || '',
      c.contractAccepted ? 'Sí' : 'No',
      c.contractAcceptedDate || '',
      c.nextFollowUpDate || '',
      c.source || '',
      st.sentCount,
      st.assignedCount,
      st.wonCount,
      st.totalCommission || '',
      c.internalNotes || '',
    ];
  });
  downloadCsv(`${slugifyBrandPrefix(brandName)}-colaboradores-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
}

export function exportBillingToCsv(
  rowsData: {
    quarter: string;
    date: string;
    billingType: string;
    paymentMethod?: string;
    legacyTag?: string;
    invoiceNumber: string;
    referenceId: string;
    collaboratorName: string;
    serviceType: string;
    commissionMode?: string;
    tierLabel?: string;
    fixedFee?: number;
    variablePercent?: number;
    snapshotSource?: string;
    overrideReason?: string;
    totalQuote?: number;
    collabCollected?: number;
    taxableBaseCollected?: number;
    accruedCommission?: number;
    acquisitionCost?: number;
    baseAmount: number;
    ivaAmount: number;
    irpfAmount: number;
    netAmount: number;
    status: string;
  }[],
  label: string,
  brandName?: string,
): void {
  const headers = [
    'Trimestre',
    'Fecha',
    'Regimen facturacion',
    'Medio de pago',
    'Etiqueta historico heredado',
    'Num factura',
    'Referencia',
    'Colaborador',
    'Tipo reforma',
    'Modalidad comision',
    'Tramo aplicado',
    'Fijo EUR',
    'Variable %',
    'Origen tarifa (snapshot)',
    'Motivo ajuste',
    'Valor reforma contratada EUR',
    'Cobrado colaborador EUR',
    'Base imponible cobrada colab. EUR',
    'Comision devengada real EUR',
    'Coste captacion EUR',
    'Base comision EUR',
    'IVA EUR',
    'IRPF EUR',
    'Neto comision EUR',
    'Estado cobro',
  ];
  const rows = rowsData.map((r) => [
    r.quarter,
    r.date,
    r.billingType,
    r.paymentMethod || '',
    r.legacyTag || '',
    r.invoiceNumber,
    r.referenceId,
    r.collaboratorName,
    r.serviceType,
    r.commissionMode || '',
    r.tierLabel || '',
    r.fixedFee !== undefined ? r.fixedFee.toFixed(2) : '',
    r.variablePercent !== undefined ? String(r.variablePercent) : '',
    r.snapshotSource || '',
    r.overrideReason || '',
    r.totalQuote !== undefined ? r.totalQuote.toFixed(2) : '',
    r.collabCollected !== undefined ? r.collabCollected.toFixed(2) : '',
    r.taxableBaseCollected !== undefined ? r.taxableBaseCollected.toFixed(2) : '',
    r.accruedCommission !== undefined ? r.accruedCommission.toFixed(2) : '',
    r.acquisitionCost !== undefined ? r.acquisitionCost.toFixed(2) : '',
    r.baseAmount.toFixed(2),
    r.ivaAmount.toFixed(2),
    r.irpfAmount.toFixed(2),
    r.netAmount.toFixed(2),
    r.status,
  ]);
  downloadCsv(`${slugifyBrandPrefix(brandName)}-facturacion-${label}.csv`, headers, rows);
}
