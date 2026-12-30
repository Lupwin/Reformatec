import { type CollaboratorRecord } from '../services/collaboratorsStore';
import { getLeadTotalQuote, getTodayMadridIso, type LeadRecord } from '../services/leadsStore';
import { type SiteConfig } from '../services/siteConfigStore';
import {
  type CommissionConfig,
  DEFAULT_COMMISSION_TIERS,
  parseCommissionTermsSnapshot,
  parseCustomTiersJson,
  resolveSuggestedTerms,
  sortTiers,
} from './commissions';

/** Logo transparente de Reformatec usado en contratos, vistas previas y página de firma. */
export const CONTRACT_LOGO_URL = '/assets/reformatec-contract-logo.png';

export type ContractType =
  | 'contrato_marco'
  | 'acuerdo_proyecto'
  | 'condiciones_cliente'
  | 'plantilla_ejecucion';

export const CONTRACT_TYPE_OPTIONS: ContractType[] = [
  'contrato_marco',
  'acuerdo_proyecto',
  'condiciones_cliente',
  'plantilla_ejecucion',
];

export const CONTRACT_TYPE_LABELS: Record<ContractType, string> = {
  contrato_marco: 'Contrato marco de colaboración',
  acuerdo_proyecto: 'Acuerdo de colaboración por proyecto',
  condiciones_cliente: 'Documento informativo para clientes',
  plantilla_ejecucion: 'Plantilla de contrato de ejecución de reforma',
};

export const CONTRACT_TYPE_SHORT_LABELS: Record<ContractType, string> = {
  contrato_marco: 'Contrato marco',
  acuerdo_proyecto: 'Acuerdo proyecto',
  condiciones_cliente: 'Condiciones cliente',
  plantilla_ejecucion: 'Ejecución (modelo)',
};

export type ContractStatus =
  | 'borrador'
  | 'pendiente_revision'
  | 'aprobado_internamente'
  | 'enviado'
  | 'pendiente_firma'
  | 'firmado_parcial'
  | 'firmado_total'
  | 'activo'
  | 'proximo_vencer'
  | 'vencido'
  | 'renovado'
  | 'suspendido'
  | 'rescindido'
  | 'anulado';

export const CONTRACT_STATUS_OPTIONS: ContractStatus[] = [
  'borrador',
  'pendiente_revision',
  'aprobado_internamente',
  'enviado',
  'pendiente_firma',
  'firmado_parcial',
  'firmado_total',
  'activo',
  'proximo_vencer',
  'vencido',
  'renovado',
  'suspendido',
  'rescindido',
  'anulado',
];

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente de revisión',
  aprobado_internamente: 'Aprobado internamente',
  enviado: 'Enviado',
  pendiente_firma: 'Pendiente de firma',
  firmado_parcial: 'Firmado parcialmente',
  firmado_total: 'Firmado totalmente',
  activo: 'Activo / vigente',
  proximo_vencer: 'Próximo a vencer',
  vencido: 'Vencido',
  renovado: 'Renovado',
  suspendido: 'Suspendido',
  rescindido: 'Rescindido',
  anulado: 'Anulado',
};

export const CONTRACT_STATUS_STYLES: Record<ContractStatus, string> = {
  borrador: 'border-[#14263D]/20 bg-[#F5F6F7] text-[#5a6470]',
  pendiente_revision: 'border-[#C69A57]/50 bg-[#faf7f1] text-[#8a6328]',
  aprobado_internamente: 'border-[#005AA7]/30 bg-[#f4f8fc] text-[#005AA7]',
  enviado: 'border-[#005AA7]/35 bg-[#e6f0fa] text-[#005AA7]',
  pendiente_firma: 'border-[#C69A57]/60 bg-[#fef9ec] text-[#8a6328]',
  firmado_parcial: 'border-[#005AA7]/45 bg-[#e6f0fa] text-[#005AA7]',
  firmado_total: 'border-[#15803d]/35 bg-[#f4fbf6] text-[#15803d]',
  activo: 'border-[#15803d]/45 bg-[#e9f8ee] text-[#15803d]',
  proximo_vencer: 'border-[#C69A57]/70 bg-[#fff7e6] text-[#8a6328]',
  vencido: 'border-[#9b1c1c]/40 bg-[#fef2f2] text-[#9b1c1c]',
  renovado: 'border-[#15803d]/35 bg-[#f4fbf6] text-[#15803d]',
  suspendido: 'border-[#9b1c1c]/30 bg-[#fef8f8] text-[#9b1c1c]',
  rescindido: 'border-[#9b1c1c]/45 bg-[#fef2f2] text-[#9b1c1c]',
  anulado: 'border-[#14263D]/25 bg-[#eef0f2] text-[#5a6470]',
};

/** Statuses where contract body text is legally immutable (no editing rendered content). */
export const IMMUTABLE_CONTRACT_STATUSES: ReadonlySet<ContractStatus> = new Set([
  'firmado_parcial',
  'firmado_total',
  'activo',
  'proximo_vencer',
  'vencido',
  'renovado',
  'rescindido',
]);

/** Valid operational state transitions enforcing that drafts cannot jump to signed/active. */
export const ALLOWED_STATUS_TRANSITIONS: Record<ContractStatus, ContractStatus[]> = {
  borrador: ['pendiente_revision', 'anulado'],
  pendiente_revision: ['borrador', 'aprobado_internamente', 'anulado'],
  aprobado_internamente: ['pendiente_revision', 'enviado', 'pendiente_firma', 'anulado'],
  enviado: ['pendiente_firma', 'firmado_parcial', 'firmado_total', 'anulado'],
  pendiente_firma: ['firmado_parcial', 'firmado_total', 'anulado'],
  firmado_parcial: ['firmado_total', 'suspendido', 'anulado'],
  firmado_total: ['activo', 'proximo_vencer', 'suspendido', 'rescindido'],
  activo: ['proximo_vencer', 'vencido', 'renovado', 'suspendido', 'rescindido'],
  proximo_vencer: ['renovado', 'vencido', 'activo', 'suspendido', 'rescindido'],
  vencido: ['renovado', 'rescindido', 'anulado'],
  renovado: ['activo', 'rescindido'],
  suspendido: ['activo', 'rescindido', 'anulado'],
  rescindido: [],
  anulado: [],
};

export type SignatureMethod =
  | 'firma_externa_pdf'
  | 'aceptacion_online'
  | 'aceptacion_email'
  | 'aceptacion_whatsapp'
  | 'proveedor_eidas_futuro';

export const SIGNATURE_METHOD_OPTIONS: SignatureMethod[] = [
  'firma_externa_pdf',
  'aceptacion_online',
  'aceptacion_email',
  'aceptacion_whatsapp',
  'proveedor_eidas_futuro',
];

export const SIGNATURE_METHOD_LABELS: Record<SignatureMethod, string> = {
  firma_externa_pdf: 'PDF firmado externamente',
  aceptacion_online: 'Aceptación online por enlace único',
  aceptacion_email: 'Aceptación por correo electrónico',
  aceptacion_whatsapp: 'Aceptación por WhatsApp / escrito',
  proveedor_eidas_futuro: 'Proveedor cualificado eIDAS (externo)',
};

export type SignerRole = 'reformatec' | 'colaborador' | 'cliente';

export const SIGNER_ROLE_LABELS: Record<SignerRole, string> = {
  reformatec: 'Reformatec / Plataforma',
  colaborador: 'Colaborador',
  cliente: 'Cliente',
};

export interface ContractSignatureEntry {
  id: string;
  signerRole: SignerRole;
  signerName: string;
  declaredId?: string;
  signedAt: string; // ISO string
  method: SignatureMethod;
  documentVersion: string;
  contentHash: string;
  consentNote?: string;
  validationStatus: 'registrada' | 'verificada_externamente' | 'pendiente_comprobacion';
  externalReference?: string; // ID/URL/filename metadata (never base64 blob)
  recordedBy: string;
}

export interface ContractAuditEntry {
  id: string;
  at: string;
  by: string;
  action: string;
  detail?: string;
}

export interface ContractOptionalClause {
  id: string;
  title: string;
  text: string;
  defaultEnabled?: boolean;
}

export interface ContractTemplateRecord {
  id: string;
  code: string;
  name: string;
  type: ContractType;
  version: string;
  active: boolean;
  requiresLegalReview: boolean;
  legalWarning: string;
  body: string;
  optionalClauses: ContractOptionalClause[];
  changeLog: string;
  updatedAt: Date | null;
  createdAt: Date | null;
}

export interface ContractCommercialSnapshot {
  contractType: ContractType;
  templateCode: string;
  templateVersion: string;
  brandName: string;
  legalOwnerName: string;
  legalOwnerId: string;
  collaboratorName?: string;
  collaboratorTaxId?: string;
  clientName?: string;
  leadReference?: string;
  projectService?: string;
  projectLocation?: string;
  initialQuote?: number;
  acceptedQuote?: number;
  acceptedQuoteDate?: string;
  fixedFee?: number;
  variablePercent?: number;
  commissionTierLabel?: string;
  commissionScheduleText?: string;
  taxableBaseRule?: string;
  protectionMonths?: number;
  capturedAt: string;
}

export interface ContractRecord {
  id: string;
  contractNumber: string; // CT-YYYY-NNNN
  title: string;
  type: ContractType;
  status: ContractStatus;
  templateId?: string;
  templateCode: string;
  templateVersion: string;
  requiresLegalReview: boolean;
  collaboratorId?: string;
  collaboratorName?: string;
  leadId?: string;
  leadReference?: string;
  clientGroupKey?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  issueDate: string; // YYYY-MM-DD
  validFrom?: string; // YYYY-MM-DD
  validUntil?: string; // YYYY-MM-DD
  autoRenew: boolean;
  sentAt?: string; // ISO
  sentChannel?: 'email' | 'whatsapp' | 'manual';
  renderedContent: string;
  particularClauses?: string;
  selectedOptionalClauseIds: string[];
  contentHash: string; // SHA-256 hex
  commercialSnapshotJson: string;
  signaturesJson: string;
  externalSignedDocRef?: string; // filename / external doc ref (never base64 blob)
  externalSignedDocNote?: string;
  auditLogJson: string;
  notes?: string;
  renewedFromContractId?: string;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type CommercialProtectionStatus =
  | 'activa'
  | 'proxima_vencer'
  | 'vencida'
  | 'excluida_preexistente'
  | 'incidencia';

export const PROTECTION_STATUS_OPTIONS: CommercialProtectionStatus[] = [
  'activa',
  'proxima_vencer',
  'vencida',
  'excluida_preexistente',
  'incidencia',
];

export const PROTECTION_STATUS_LABELS: Record<CommercialProtectionStatus, string> = {
  activa: 'Activa',
  proxima_vencer: 'Próxima a vencer (≤30d)',
  vencida: 'Vencida',
  excluida_preexistente: 'Excluida (cliente preexistente)',
  incidencia: 'Con incidencia',
};

export const PROTECTION_STATUS_STYLES: Record<CommercialProtectionStatus, string> = {
  activa: 'border-[#15803d]/40 bg-[#e9f8ee] text-[#15803d]',
  proxima_vencer: 'border-[#C69A57]/60 bg-[#fff7e6] text-[#8a6328]',
  vencida: 'border-[#14263D]/25 bg-[#eef0f2] text-[#5a6470]',
  excluida_preexistente: 'border-[#005AA7]/30 bg-[#f4f8fc] text-[#005AA7]',
  incidencia: 'border-[#9b1c1c]/40 bg-[#fef2f2] text-[#9b1c1c]',
};

export interface LinkedSubsequentProject {
  leadReference: string;
  date: string;
  amount?: number;
  note: string;
}

export interface CommercialProtectionRecord {
  id: string;
  protectionNumber: string; // PR-YYYY-NNNN
  status: CommercialProtectionStatus;
  scopeType: 'particular' | 'b2b_cuenta';
  b2bScopeDetail?: string;
  clientGroupKey?: string;
  clientName: string;
  clientContact?: string;
  collaboratorId?: string;
  collaboratorName: string;
  leadId?: string;
  leadReference?: string;
  contractId?: string;
  contractNumber?: string;
  presentationDate: string; // YYYY-MM-DD (inicio de los 12 meses)
  endDate: string; // YYYY-MM-DD (+12 meses)
  durationMonths: number;
  zoneOrProperty: string;
  serviceSpecialty: string;
  presentationEvidence: string;
  preexistingDeclared: boolean;
  preexistingNote?: string;
  commissionSnapshotText: string;
  linkedProjectsJson: string;
  notes?: string;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface ContractVariableMeta {
  key: string;
  label: string;
}

export const AVAILABLE_TEMPLATE_VARIABLES: ContractVariableMeta[] = [
  { key: 'contrato_ref', label: 'Referencia del contrato (CT-AAAA-NNNN)' },
  { key: 'fecha_emision', label: 'Fecha de emisión' },
  { key: 'vigencia_desde', label: 'Inicio de vigencia' },
  { key: 'vigencia_hasta', label: 'Fin de vigencia' },
  { key: 'marca', label: 'Nombre comercial / marca' },
  { key: 'titular_nombre', label: 'Titular / razón social de la plataforma' },
  { key: 'titular_id', label: 'NIF/CIF de la plataforma' },
  { key: 'titular_domicilio', label: 'Domicilio fiscal de la plataforma' },
  { key: 'titular_ciudad', label: 'Ciudad / plaza de la plataforma' },
  { key: 'titular_registro', label: 'Datos registrales' },
  { key: 'titular_rep', label: 'Representante legal de la plataforma' },
  { key: 'titular_rep_cargo', label: 'Cargo del representante' },
  { key: 'titular_rep_id', label: 'DNI/NIE del representante (opcional)' },
  { key: 'titular_email', label: 'Email de facturación / notificaciones' },
  { key: 'titular_tel', label: 'Teléfono de contacto' },
  { key: 'colab_empresa', label: 'Razón social / empresa colaboradora' },
  { key: 'colab_cif', label: 'CIF/NIF colaborador' },
  { key: 'colab_domicilio', label: 'Domicilio fiscal colaborador' },
  { key: 'colab_rep', label: 'Representante / contacto colaborador' },
  { key: 'colab_rep_cargo', label: 'Cargo representante colaborador' },
  { key: 'colab_rep_id', label: 'DNI/NIE representante colaborador (opcional)' },
  { key: 'colab_email', label: 'Email colaborador' },
  { key: 'colab_tel', label: 'Teléfono colaborador' },
  { key: 'colab_zonas', label: 'Zonas de actuación' },
  { key: 'colab_especialidades', label: 'Especialidades' },
  { key: 'colab_seguro', label: 'Seguro RC (aseguradora, póliza y vencimiento)' },
  { key: 'lead_ref', label: 'Referencia del proyecto (RF-AAAA-NNNN)' },
  { key: 'cliente_nombre', label: 'Nombre del cliente' },
  { key: 'cliente_email', label: 'Email del cliente' },
  { key: 'cliente_tel', label: 'Teléfono del cliente' },
  { key: 'proyecto_tipo', label: 'Tipo de reforma' },
  { key: 'proyecto_ubicacion', label: 'Dirección / zona de ejecución' },
  { key: 'proyecto_descripcion', label: 'Descripción de los trabajos' },
  { key: 'presupuesto_inicial', label: 'Presupuesto inicial / presentado (€)' },
  { key: 'presupuesto_aceptado', label: 'Presupuesto aceptado (€)' },
  { key: 'fecha_aceptacion', label: 'Fecha de aceptación del presupuesto' },
  { key: 'fecha_inicio_obra', label: 'Fecha estimada de inicio' },
  { key: 'comision_fija', label: 'Comisión fija (€ sin IVA)' },
  { key: 'comision_variable', label: 'Comisión variable (%)' },
  { key: 'comision_tramo', label: 'Tramo de comisión aplicado' },
  { key: 'tabla_comisiones', label: 'Tabla completa de tramos y comisiones vigentes' },
  { key: 'comision_base_regla', label: 'Regla de base imponible' },
  { key: 'iva_porcentaje', label: 'IVA aplicable (%)' },
  { key: 'limite_efectivo', label: 'Límite legal pagos en efectivo (€)' },
  { key: 'proteccion_meses', label: 'Plazo de protección comercial (meses)' },
  { key: 'clausulas_particulares', label: 'Condiciones particulares' },
];

export const CLIENT_PROTECTION_CLAUSE_12M = `CLÁUSULA DE RECONOCIMIENTO DE CLIENTE PRESENTADO Y PROTECCIÓN FRENTE A LA ELUSIÓN COMERCIAL (12 MESES)

1. Objeto y reconocimiento: Toda persona física o jurídica, comunidad de propietarios, agencia inmobiliaria, administrador de fincas o inmueble concreto cuyos datos identificativos, necesidad de obra o solicitud comercial hayan sido comunicados por {{marca}} a {{colab_empresa}} quedará registrado como «Cliente Presentado» mediante referencia interna ({{lead_ref}} o expediente de protección PR-AAAA-NNNN).

2. Plazo de protección (12 meses): Durante los doce (12) meses siguientes a la fecha de la primera presentación documentada por {{marca}}, cualquier contratación, obra, fase sucesiva, ampliación, trabajo adicional o encargo directo celebrado entre dicho Cliente Presentado y {{colab_empresa}} (o sociedades/profesionales vinculados a su grupo o socios) devengará la correspondiente comisión híbrida pactada (fijo único aplicable si no se hubiera devengado previamente + porcentaje variable sobre la base neta efectivamente cobrada).

3. Alcance en cuentas B2B e inmobiliarias: Cuando el Cliente Presentado sea una empresa, inmobiliaria, gestora o administrador de fincas, la protección se aplicará a los contactos comerciales, inmuebles, fincas o líneas de servicio concretamente documentados en la presentación o en el anexo de cuenta.

4. Exclusión por relación comercial preexistente: Quedarán excluidos únicamente aquellos clientes respecto de los cuales {{colab_empresa}} acredite documentalmente, en el plazo máximo de cinco (5) días hábiles desde la presentación y por escrito, que ya mantenía una relación contractual vigente o un presupuesto formal en curso durante los seis (6) meses anteriores a la presentación realizada por {{marca}}.

5. Prohibición de elusión y deber de información: {{colab_empresa}} se compromete a no eludir ni intentar eludir la intermediación de {{marca}} mediante contrataciones directas, sociedades interpuestas o desviación de facturación durante el periodo de protección, y a informar en un plazo máximo de diez (10) días naturales de cualquier presupuesto aceptado, ampliación, modificación o cobro recibido del Cliente Presentado.`;

export const DEFAULT_TEMPLATES_SEED: Array<Omit<ContractTemplateRecord, 'id' | 'createdAt' | 'updatedAt'>> = [
  {
    code: 'PL-MARCO-V1',
    name: 'Contrato marco de colaboración comercial (Borrador v1.0)',
    type: 'contrato_marco',
    version: '1.0',
    active: true,
    requiresLegalReview: true,
    legalWarning:
      'BORRADOR SUJETO A REVISIÓN JURÍDICA. Se recomienda su revisión por un abogado mercantil español (en particular, encaje frente a la Ley 12/1992 sobre Contrato de Agencia, cláusula penal y no elusión) antes de su firma en producción.',
    changeLog: 'Versión inicial conforme a reglas híbridas (fijo + %) y protección comercial de 12 meses.',
    optionalClauses: [
      {
        id: 'exclusividad_zona',
        title: 'Prioridad territorial no exclusiva',
        text: 'Las partes acuerdan que {{marca}} podrá priorizar el envío de oportunidades en las zonas {{colab_zonas}} a {{colab_empresa}} siempre que mantenga estándares de calidad, respuesta inferior a 48 horas y seguro RC vigente, sin que ello constituya exclusiva absoluta.',
        defaultEnabled: false,
      },
      {
        id: 'b2b_cuentas',
        title: 'Extensión a cuentas B2B y administradores de fincas',
        text: 'Para oportunidades procedentes de agencias inmobiliarias, administradores de fincas o empresas gestoras, la protección comercial se documentará por cuenta, contacto y edificio/cartera concreta presentada.',
        defaultEnabled: true,
      },
    ],
    body: `CONTRATO MARCO DE COLABORACIÓN E INTERMEDIACIÓN COMERCIAL
Referencia: {{contrato_ref}} | Fecha de emisión: {{fecha_emision}} | Vigencia: {{vigencia_desde}} a {{vigencia_hasta}}

AVISO IMPORTANTE: Borrador de trabajo sujeto a revisión jurídica previa por asesor legal cualificado en España.

1. PARTES INTERVINIENTES
De una parte, {{titular_nombre}} (en adelante, «{{marca}}»), con NIF/CIF {{titular_id}}, domicilio fiscal en {{titular_domicilio}} ({{titular_ciudad}}), datos registrales {{titular_registro}}, representada por {{titular_rep}} en calidad de {{titular_rep_cargo}}{{titular_rep_id}}, correo electrónico {{titular_email}} y teléfono {{titular_tel}}.

De otra parte, {{colab_empresa}} (en adelante, «EL COLABORADOR»), con CIF/NIF {{colab_cif}}, domicilio fiscal en {{colab_domicilio}}, representada por {{colab_rep}} en calidad de {{colab_rep_cargo}}{{colab_rep_id}}, correo electrónico {{colab_email}} y teléfono {{colab_tel}}.

2. OBJETO Y NATURALEZA DE LA RELACIÓN
{{marca}} capta, analiza y cualifica solicitudes de reforma y las pone a disposición de profesionales y empresas independientes. EL COLABORADOR evalúa las oportunidades, emite su propio presupuesto, contrata directamente con el cliente y ejecuta materialmente los trabajos.
La relación entre las partes es estrictamente mercantil e independiente, sin que exista relación laboral, sociedad, representación orgánica ni facultad de obligar a la otra parte. {{marca}} NO ejecuta materialmente las reformas ni actúa como contratista.

3. ESPECIALIDADES Y ZONAS DE ACTUACIÓN
Especialidades habituales: {{colab_especialidades}}.
Zonas / provincias de actuación: {{colab_zonas}}.

4. PROCEDIMIENTO DE RECEPCIÓN Y ACEPTACIÓN DE OPORTUNIDADES
{{marca}} enviará un resumen técnico de la solicitud con su referencia única. EL COLABORADOR podrá aceptarla o rechazarla según su disponibilidad. La aceptación obliga a contactar al cliente de forma diligente e informar a {{marca}} del estado de la visita, presupuesto presentado y aceptación o descarte.

5. OBLIGACIONES DE {{marca}}
- Gestionar los canales de captación y cualificación inicial de solicitudes.
- Facilitar información veraz disponible del proyecto y documentar la presentación comercial.
- Emitir factura legal por toda comisión devengada con arreglo a la normativa fiscal española.

6. OBLIGACIONES DE EL COLABORADOR
- Mantener al día sus obligaciones fiscales, laborales, de Seguridad Social y licencias/habilitaciones profesionales.
- Contratar y mantener vigente un seguro de Responsabilidad Civil adecuado ({{colab_seguro}}).
- Presupuestar, contratar, facturar y garantizar directamente la obra frente al cliente final.
- Comunicar con transparencia a {{marca}} los presupuestos aceptados, ampliaciones, modificaciones y cobros reales recibidos.

7. CONDICIONES ECONÓMICAS — MARCO DE TRAMOS Y COMISIÓN HÍBRIDA
El presente contrato marco habilita la recepción y gestión comercial de oportunidades de reforma. Las comisiones exactas de cada obra se confirman y congelan individualmente al aceptar el cliente el presupuesto correspondiente, mediante su Acuerdo de Colaboración por Proyecto (donde queda fijado el importe exacto según el presupuesto real aceptado o el pacto particular alcanzado).

Escala orientativa vigente de comisiones híbridas (importes sin IVA):
{{tabla_comisiones}}

Reglas generales aplicables a cada proyecto cerrado con un cliente presentado por {{marca}}:
- Componente fijo único por proyecto: se devenga una sola vez al recibir EL COLABORADOR el primer cobro real del cliente (anticipo o primer hito).
- Componente variable: porcentaje aplicado sobre la base imponible neta (sin IVA de la obra) efectivamente cobrada por EL COLABORADOR.
- Conservación de tramo y ampliaciones: una vez cerrado un proyecto, el tramo pactado se mantiene durante toda su vida; las ampliaciones o extras vinculados al mismo expediente y cliente dentro de los 6–12 meses siguientes aplican únicamente el porcentaje variable del tramo original sin repetir el fijo, salvo pacto expreso por escrito.
- Segunda obra independiente: para una nueva obra independiente del mismo cliente o inmueble contratada en fecha posterior dentro del plazo de protección, se aplicará un componente fijo reducido al 50 % del tramo correspondiente más el porcentaje variable, salvo acuerdo particular distinto.
- Canal recurrente (inmobiliarias y administradores de fincas): podrá pactarse mediante anexo un perfil negociado con fijo simbólico o exento a cambio de un porcentaje variable competitivo vinculado al volumen aportado, remunerando exclusivamente sobre cobros efectivamente liquidados.
- Facturación obligatoria: toda comisión comercial se documentará mediante factura con el IVA correspondiente ({{iva_porcentaje}} %) y retención si procede, independientemente del medio de pago. En pagos físicos en efectivo se respetará estrictamente el límite legal vigente en España ({{limite_efectivo}} € por operación completa IVA incluido, sumando fraccionamientos).

8. ${CLIENT_PROTECTION_CLAUSE_12M}

9. CONFIDENCIALIDAD Y PROTECCIÓN DE DATOS (RGPD / LOPDGDD)
Cada parte actuará como responsable independiente del tratamiento respecto a los datos personales que gestione conforme a la normativa vigente (Reglamento UE 2016/679 y LO 3/2018). EL COLABORADOR únicamente utilizará los datos de los clientes presentados para estudiar, presupuestar y, en su caso, ejecutar el encargo solicitado, manteniendo estricta confidencialidad sobre la información comercial y técnica compartida.

10. RESPONSABILIDAD POR TRABAJOS Y RECLAMACIONES
EL COLABORADOR asume en exclusiva la responsabilidad civil, técnica, contractual y de garantías por las obras, materiales, retrasos o vicios ocultos frente al cliente final y frente a terceros, manteniendo indemne a {{marca}} de cualquier reclamación derivada de la ejecución material de los trabajos.

11. DURACIÓN, RENOVACIÓN, TERMINACIÓN Y PROYECTOS ACTIVOS
El presente contrato tendrá vigencia desde {{vigencia_desde}} hasta {{vigencia_hasta}}. Podrá prorrogarse mediante renovación expresa o acuerdo escrito. Cualquiera de las partes podrá resolverlo con un preaviso escrito de treinta (30) días naturales. La terminación no extinguirá las obligaciones de información, liquidación de comisiones ni la protección comercial de doce (12) meses respecto de los clientes presentados y proyectos activos con anterioridad a la fecha efectiva de terminación.

12. RESOLUCIÓN DE CONFLICTOS Y LEGISLACIÓN APLICABLE
El presente contrato se rige por la legislación española. Las partes intentarán resolver de buena fe cualquier controversia antes de acudir a los Juzgados y Tribunales competentes conforme a derecho (plaza de referencia: {{titular_ciudad}}).

13. CONDICIONES PARTICULARES
{{clausulas_particulares}}

14. FIRMAS Y EVIDENCIA DE ACEPTACIÓN
Leído y conforme por ambas partes en prueba de aceptación en la fecha y mediante el procedimiento de firma o evidencia documental registrado en el expediente {{contrato_ref}}.

Por {{marca}}: {{titular_rep}} ({{titular_nombre}})
Por EL COLABORADOR: {{colab_rep}} ({{colab_empresa}})`,
  },
  {
    code: 'PL-PROY-V1',
    name: 'Acuerdo de colaboración por proyecto (Borrador v1.0)',
    type: 'acuerdo_proyecto',
    version: '1.0',
    active: true,
    requiresLegalReview: true,
    legalWarning:
      'BORRADOR SUJETO A REVISIÓN JURÍDICA. Este acuerdo congela las condiciones comerciales del proyecto RF-AAAA-NNNN; revisa que los importes y el alcance coincidan con el presupuesto aceptado.',
    changeLog: 'Versión inicial vinculada a solicitudes RF-AAAA-NNNN con snapshot inalterable.',
    optionalClauses: [
      {
        id: 'ampliaciones_expresas',
        title: 'Regla de ampliaciones y extras',
        text: 'Toda partida adicional o ampliación aprobada por el cliente mantendrá el porcentaje variable congelado en este acuerdo ({{comision_variable}} %), sin repetirse el componente fijo.',
        defaultEnabled: true,
      },
    ],
    body: `ACUERDO DE COLABORACIÓN Y CONDICIONES COMERCIALES POR PROYECTO
Referencia contrato: {{contrato_ref}} | Referencia proyecto: {{lead_ref}} | Fecha: {{fecha_emision}}

AVISO: Borrador de trabajo sujeto a revisión jurídica previa.

1. PARTES Y DATOS DEL PROYECTO
Plataforma intermediaria: {{titular_nombre}} ({{marca}}), NIF/CIF {{titular_id}}, representada por {{titular_rep}}.
Colaborador asignado: {{colab_empresa}}, CIF/NIF {{colab_cif}}, domicilio {{colab_domicilio}}, representado por {{colab_rep}}.
Cliente presentado: {{cliente_nombre}} (tel. {{cliente_tel}} · email {{cliente_email}}).
Tipo de reforma: {{proyecto_tipo}}.
Dirección / zona de ejecución: {{proyecto_ubicacion}}.
Descripción de los trabajos: {{proyecto_descripcion}}.
Fecha estimada de inicio: {{fecha_inicio_obra}}.

2. PRESUPUESTO Y REFERENCIA ECONÓMICA
- Presupuesto inicial / presentado: {{presupuesto_inicial}}.
- Presupuesto aceptado por el cliente (sin IVA si así se especifica en ficha): {{presupuesto_aceptado}}.
- Fecha de aceptación: {{fecha_aceptacion}}.

3. CONDICIONES COMERCIALES INALTERABLES CONGELADAS PARA ESTE PROYECTO
Las partes dejan constancia expresa e inalterable de las condiciones de remuneración de {{marca}} para el proyecto {{lead_ref}}:
- Modalidad: Comisión híbrida (fijo único + porcentaje variable).
- Tramo congelado: {{comision_tramo}}.
- Componente fijo único (sin IVA): {{comision_fija}} € (devengado una sola vez con el primer cobro real del colaborador).
- Componente variable: {{comision_variable}} % sobre la base neta efectivamente cobrada por EL COLABORADOR ({{comision_base_regla}}).
- Impuestos: a la comisión se le añadirá el IVA legal aplicable ({{iva_porcentaje}} %) mediante factura emitida en plazo.
- Medios de pago: cualquier medio legal admitido. En efectivo, límite legal máximo {{limite_efectivo}} € por operación.

Cualquier modificación posterior en las tarifas generales de {{marca}} o en el perfil habitual de {{colab_empresa}} NO alterará las condiciones congeladas en el presente acuerdo.

4. PROTECCIÓN COMERCIAL DEL CLIENTE (12 MESES)
EL COLABORADOR reconoce expresamente que {{cliente_nombre}} es un Cliente Presentado por {{marca}} con fecha documentada. Durante doce (12) meses desde la primera presentación documentada, cualquier ampliación, segunda fase o contratación directa vinculada a este cliente o inmueble devengará las condiciones comerciales aquí pactadas.

5. RESPONSABILIDAD Y FACTURACIÓN DE LA OBRA
El cliente contrata y paga directamente a {{colab_empresa}}, quien asume en exclusiva la emisión de facturas de obra, ejecución técnica, prevención de riesgos, licencias y garantías legales.

6. CONDICIONES PARTICULARES Y OBSERVACIONES
{{clausulas_particulares}}

Por {{marca}}: {{titular_rep}}
Por EL COLABORADOR: {{colab_rep}} ({{colab_empresa}})`,
  },
  {
    code: 'PL-CLI-V1',
    name: 'Documento informativo y condiciones del servicio para clientes (Borrador v1.0)',
    type: 'condiciones_cliente',
    version: '1.0',
    active: true,
    requiresLegalReview: true,
    legalWarning:
      'BORRADOR SUJETO A REVISIÓN JURÍDICA. Revisa la adaptación a la normativa española de consumidores y usuarios (TRLGDCU) y RGPD antes de su envío sistemático.',
    changeLog: 'Versión inicial explicativa del papel de intermediación de Reformatec.',
    optionalClauses: [
      {
        id: 'comunicacion_estados',
        title: 'Seguimiento comercial por WhatsApp y correo',
        text: 'El cliente acepta recibir actualizaciones sobre el estado de su solicitud {{lead_ref}} por teléfono, correo electrónico o WhatsApp en los datos facilitados.',
        defaultEnabled: true,
      },
    ],
    body: `DOCUMENTO INFORMATIVO Y CONDICIONES DEL SERVICIO DE INTERMEDIACIÓN
Referencia documento: {{contrato_ref}} | Solicitud: {{lead_ref}} | Fecha: {{fecha_emision}}

AVISO: Borrador de trabajo sujeto a revisión jurídica.

1. QUIÉNES SOMOS Y QUÉ HACEMOS
{{marca}} ({{titular_nombre}}, NIF/CIF {{titular_id}}, {{titular_ciudad}}, email {{titular_email}}) es una plataforma independiente de intermediación comercial y coordinación de solicitudes de reforma.
Nuestro servicio para el cliente consiste en escuchar tu necesidad, cualificar la solicitud y ponerte en contacto con profesionales o empresas colaboradoras adecuados para tu proyecto.

2. QUÉ NO HACE {{marca}}
{{marca}} NO ejecuta materialmente las reformas, NO vende materiales, NO cobra el importe de las obras ni asume la dirección facultativa, los plazos de obra, las licencias ni las garantías técnicas de los trabajos realizados.

3. QUIÉN PRESUPUESTA, CONTRATA, FACTURA Y GARANTIZA
Una vez presentado el profesional o empresa colaboradora (en su caso, {{colab_empresa}}):
- Es el profesional quien visita, elabora el presupuesto definitivo y presenta su contrato de ejecución de obra.
- Tú contratas y pagas directamente al profesional o empresa elegida.
- Es el profesional quien emite las facturas de la reforma y responde directamente de la correcta ejecución, seguros y garantías legales.

4. REMUNERACIÓN DE LA INTERMEDIACIÓN
El servicio de presentación y conexión inicial no tiene coste directo adicional para ti como cliente. {{marca}} percibe una remuneración comercial facturada directamente a la empresa colaboradora en caso de que el proyecto se materialice.

5. PROTECCIÓN DE TUS DATOS PERSONALES (RGPD)
Los datos de tu solicitud ({{cliente_nombre}} — {{proyecto_tipo}} en {{proyecto_ubicacion}}) se tratan con la finalidad de gestionar la intermediación y únicamente se comunican a los colaboradores seleccionados para preparar tu presupuesto. Puedes ejercer tus derechos de acceso, rectificación, supresión y oposición escribiendo a {{titular_email}}.

6. OBSERVACIONES Y ACLARACIONES
{{clausulas_particulares}}

Conocimiento y aceptación del cliente ({{cliente_nombre}}) — Expediente {{contrato_ref}}.`,
  },
  {
    code: 'PL-EJEC-V1',
    name: 'Plantilla de contrato de ejecución de reforma — Cliente / Colaborador (Pendiente revisión)',
    type: 'plantilla_ejecucion',
    version: '1.0',
    active: true,
    requiresLegalReview: true,
    legalWarning:
      'PLANTILLA MODELO — PENDIENTE DE REVISIÓN JURÍDICA Y ADAPTACIÓN AL CASO CONCRETO. Este modelo regula la relación directa entre Cliente y Colaborador. Reformatec NO es parte contratante ni ejecutora de la reforma.',
    changeLog: 'Modelo orientativo inicial de obra directa entre cliente y colaborador.',
    optionalClauses: [
      {
        id: 'penalizacion_retraso',
        title: 'Cláusula opcional de revisión de plazos',
        text: 'Las partes pactan revisar semanalmente el avance de la obra y documentar por escrito cualquier prórroga motivada por causas ajenas al contratista, cambios de materiales o suministros.',
        defaultEnabled: false,
      },
    ],
    body: `CONTRATO DE EJECUCIÓN DE REFORMA / OBRA (MODELO ORIENTATIVO)
Referencia orientativa: {{contrato_ref}} | Proyecto: {{lead_ref}} | Fecha: {{fecha_emision}}

*** ATENCIÓN: PLANTILLA PENDIENTE DE REVISIÓN JURÍDICA Y ADAPTACIÓN AL CASO CONCRETO ***
{{marca}} ({{titular_nombre}}) NO es parte de este contrato, NO ejecuta la obra ni asume responsabilidad técnica o económica sobre su ejecución.

1. PARTES CONTRATANTES
EL CLIENTE / COMITENTE: {{cliente_nombre}}, teléfono {{cliente_tel}}, email {{cliente_email}}. (Completar NIF/NIE y domicilio antes de firmar.)
EL CONTRATISTA / EMPRESA EJECUTORA: {{colab_empresa}}, CIF/NIF {{colab_cif}}, domicilio {{colab_domicilio}}, representada por {{colab_rep}}, seguro RC {{colab_seguro}}.

2. OBJETO Y DESCRIPCIÓN DE LOS TRABAJOS
Ejecución de la reforma de tipo «{{proyecto_tipo}}» en la dirección/zona {{proyecto_ubicacion}}, conforme al presupuesto detallado adjunto aceptado en fecha {{fecha_aceptacion}}.
Alcance resumido: {{proyecto_descripcion}}.

3. PRECIO, IVA Y FORMA DE PAGO
Presupuesto total acordado: {{presupuesto_aceptado}} (indicar expresamente base imponible e IVA aplicable antes de la firma).
Los pagos se realizarán directamente entre EL CLIENTE y EL CONTRATISTA mediante los hitos acordados por escrito (respetando el límite legal vigente para pagos en efectivo: {{limite_efectivo}} €).

4. PLAZOS DE EJECUCIÓN
Fecha prevista de inicio: {{fecha_inicio_obra}}.
Duración estimada y fecha prevista de finalización: [COMPLETAR ANTES DE FIRMAR].

5. MODIFICACIONES Y TRABAJOS ADICIONALES
Cualquier partida adicional o variación de alcance deberá aprobarse previamente por escrito con su importe y plazo antes de ejecutarse.

6. LICENCIAS, SEGURIDAD Y SEGUROS
El contratista declara disponer de los medios, altas laborales y seguro de Responsabilidad Civil en vigor. Las partes definirán antes de iniciar la obra la titularidad y tramitación de permisos municipales o de la comunidad de propietarios.

7. GARANTÍAS Y LEGISLACIÓN
El contratista responde de la calidad de los materiales y de la ejecución conforme a la normativa civil y de edificación española vigente.

8. CONDICIONES PARTICULARES
{{clausulas_particulares}}

Firma de EL CLIENTE: ________________________
Firma de EL CONTRATISTA ({{colab_empresa}}): ________________________`,
  },
];

export function formatDateEsShort(iso?: string): string {
  if (!iso) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  }
  return iso;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : getTodayMadridIso();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCMonth(dt.getUTCMonth() + months);
  return dt.toISOString().slice(0, 10);
}

export function daysUntilIso(isoDate?: string, todayIso?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const ref = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso) ? todayIso : getTodayMadridIso();
  const [y1, m1, d1] = ref.split('-').map(Number);
  const [y2, m2, d2] = isoDate.split('-').map(Number);
  const diff = Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1);
  return Math.floor(diff / (24 * 60 * 60 * 1000));
}

/** Generates the full readable commission tier schedule for framework contracts. */
export function formatCommissionScheduleText(
  commissionConfig?: CommissionConfig,
  collab?: CollaboratorRecord,
): string {
  const customTiers = collab ? parseCustomTiersJson(collab.customCommissionTiersJson) : [];
  const sourceTiers =
    customTiers.length > 0
      ? customTiers
      : sortTiers(
          commissionConfig?.tiers && commissionConfig.tiers.length > 0
            ? commissionConfig.tiers
            : DEFAULT_COMMISSION_TIERS,
        );

  const lines = sourceTiers.map((t) => {
    const fixedText =
      t.negotiated && t.fixedFee <= 0
        ? 'fijo a convenir'
        : `${t.fixedFee.toLocaleString('es-ES', { maximumFractionDigits: 2 })} € fijo`;
    const pctText = `${t.variablePercent.toLocaleString('es-ES', { maximumFractionDigits: 2 })} % variable`;
    const suffix = t.negotiated ? ' (negociable según proyecto)' : '';
    return `- ${t.label}: ${fixedText} + ${pctText}${suffix}`;
  });

  if (customTiers.length > 0) {
    lines.unshift('(Escala personalizada pactada para este colaborador)');
  } else if (
    collab &&
    ((typeof collab.defaultFixedFee === 'number' && collab.defaultFixedFee > 0) ||
      (typeof collab.defaultCommissionPercent === 'number' && collab.defaultCommissionPercent > 0))
  ) {
    const fixedPart =
      typeof collab.defaultFixedFee === 'number' && collab.defaultFixedFee > 0
        ? `${collab.defaultFixedFee.toLocaleString('es-ES', { maximumFractionDigits: 2 })} € fijo`
        : 'fijo según tramo';
    const pctPart =
      typeof collab.defaultCommissionPercent === 'number' && collab.defaultCommissionPercent > 0
        ? `${collab.defaultCommissionPercent.toLocaleString('es-ES', { maximumFractionDigits: 2 })} % variable`
        : 'variable según tramo';
    lines.unshift(`(Tarifa preferente asignada al colaborador: ${fixedPart} + ${pctPart}; escala general de referencia:)`);
  }

  return lines.join('\n');
}

export function buildTemplateVariables(params: {
  siteConfig: SiteConfig;
  contractNumber: string;
  issueDate: string;
  validFrom?: string;
  validUntil?: string;
  collab?: CollaboratorRecord;
  lead?: LeadRecord;
  overrides?: Partial<Record<string, string>>;
}): Record<string, string> {
  const { siteConfig, contractNumber, issueDate, validFrom, validUntil, collab, lead, overrides } =
    params;

  const baseBudget = lead?.quoteAmount ?? 0;
  const snapshot = lead ? parseCommissionTermsSnapshot(lead.commissionTermsSnapshotJson) : null;
  const suggested = resolveSuggestedTerms(baseBudget, siteConfig.commissionConfig, collab);

  const fixedFee = snapshot?.fixedFee ?? lead?.commissionFixedAmount ?? suggested.fixedFee;
  const variablePercent =
    snapshot?.variablePercent ?? lead?.commissionPercent ?? suggested.variablePercent;
  const tierLabel = snapshot?.tierLabel || lead?.commissionTierLabel || suggested.tierLabel;
  const totalQuote = lead ? getLeadTotalQuote(lead) : undefined;

  const insuranceSummary = collab
    ? [
        collab.hasInsurance ? 'Seguro RC declarado' : 'Sin seguro RC confirmado',
        collab.insuranceInsurer ? `Aseguradora: ${collab.insuranceInsurer}` : '',
        collab.insurancePolicyNumber ? `Póliza: ${collab.insurancePolicyNumber}` : '',
        collab.insuranceExpiryDate ? `Vence: ${formatDateEsShort(collab.insuranceExpiryDate)}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '[PENDIENTE DE COMPLETAR]';

  const vars: Record<string, string> = {
    contrato_ref: contractNumber || 'CT-BORRADOR',
    fecha_emision: formatDateEsShort(issueDate),
    vigencia_desde: formatDateEsShort(validFrom || issueDate),
    vigencia_hasta: validUntil ? formatDateEsShort(validUntil) : addMonthsToIsoDate(validFrom || issueDate, 12).split('-').reverse().join('/'),
    marca: siteConfig.brandName || 'Reformatec',
    titular_nombre: siteConfig.legalOwnerName || '[COMPLETAR RAZÓN SOCIAL]',
    titular_id: siteConfig.legalOwnerId || '[COMPLETAR NIF/CIF]',
    titular_domicilio:
      siteConfig.legalFiscalAddress || siteConfig.legalOwnerAddress || '[COMPLETAR DOMICILIO FISCAL]',
    titular_ciudad: siteConfig.legalOwnerCity || 'España',
    titular_registro: siteConfig.legalRegistryData || '[N/A o completar datos registrales]',
    titular_rep: siteConfig.legalRepName || siteConfig.legalOwnerName || '[COMPLETAR REPRESENTANTE]',
    titular_rep_cargo: siteConfig.legalRepRole || 'Titular / Dirección',
    titular_rep_id: siteConfig.legalRepId ? ` (ID: ${siteConfig.legalRepId})` : '',
    titular_email: siteConfig.legalBillingEmail || siteConfig.contactEmail || '[COMPLETAR EMAIL]',
    titular_tel: siteConfig.whatsappDisplay || '[COMPLETAR TELÉFONO]',
    colab_empresa: collab?.companyName || lead?.collaboratorName || '[COMPLETAR EMPRESA COLABORADORA]',
    colab_cif: collab?.taxId || '[COMPLETAR CIF/NIF]',
    colab_domicilio: collab?.fiscalAddress || '[COMPLETAR DOMICILIO FISCAL]',
    colab_rep: collab?.legalRepName || collab?.contactName || '[COMPLETAR REPRESENTANTE]',
    colab_rep_cargo: collab?.legalRepRole || 'Representante / Gerente',
    colab_rep_id: collab?.legalRepId ? ` (ID: ${collab.legalRepId})` : '',
    colab_email: collab?.email || '[COMPLETAR EMAIL]',
    colab_tel: collab?.phone || '[COMPLETAR TELÉFONO]',
    colab_zonas: collab?.provinces || lead?.location || '[COMPLETAR ZONAS]',
    colab_especialidades: collab?.specialties || lead?.serviceType || '[COMPLETAR ESPECIALIDADES]',
    colab_seguro: insuranceSummary,
    lead_ref: lead?.referenceId || '—',
    cliente_nombre: lead?.name || '[COMPLETAR CLIENTE]',
    cliente_email: lead?.email || '[COMPLETAR EMAIL CLIENTE]',
    cliente_tel: lead?.phone || '[COMPLETAR TELÉFONO CLIENTE]',
    proyecto_tipo: lead?.serviceType || '[COMPLETAR TIPO DE REFORMA]',
    proyecto_ubicacion: lead?.location || '[COMPLETAR UBICACIÓN]',
    proyecto_descripcion: lead?.description || '[COMPLETAR DESCRIPCIÓN DE LOS TRABAJOS]',
    presupuesto_inicial:
      typeof lead?.quoteAmount === 'number'
        ? `${lead.quoteAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
        : lead?.budget || '[POR DETERMINAR]',
    presupuesto_aceptado:
      typeof totalQuote === 'number'
        ? `${totalQuote.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
        : '[POR DETERMINAR]',
    fecha_aceptacion: lead?.acceptedQuoteDate
      ? formatDateEsShort(lead.acceptedQuoteDate)
      : '[PENDIENTE]',
    fecha_inicio_obra: lead?.assignedDate ? formatDateEsShort(lead.assignedDate) : '[POR ACORDAR]',
    comision_fija: fixedFee.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
    comision_variable: variablePercent.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
    comision_tramo: tierLabel,
    tabla_comisiones: formatCommissionScheduleText(siteConfig.commissionConfig, collab),
    comision_base_regla:
      'Importes netos (sin IVA de la reforma) efectivamente cobrados por el colaborador',
    iva_porcentaje: String(siteConfig.commissionConfig?.defaultVatRate ?? 21),
    limite_efectivo: (siteConfig.commissionConfig?.cashLimitEur ?? 1000).toLocaleString('es-ES'),
    proteccion_meses: '12',
    clausulas_particulares: 'Sin condiciones particulares adicionales.',
  };

  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v !== undefined) vars[k] = v;
    }
  }
  return vars;
}

export function renderContractText(
  templateBody: string,
  vars: Record<string, string>,
  optionalClauses: ContractOptionalClause[] = [],
  selectedOptionalIds: string[] = [],
): string {
  const replaceVars = (input: string) =>
    input.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (match, key: string) => {
      const normalized = key.toLowerCase();
      return Object.prototype.hasOwnProperty.call(vars, normalized) ? vars[normalized] : match;
    });

  let out = replaceVars(templateBody.trim());
  const enabled = optionalClauses.filter((c) => selectedOptionalIds.includes(c.id));
  if (enabled.length > 0) {
    const appendix = enabled
      .map((c, idx) => `ANEXO OPCIONAL ${idx + 1} — ${c.title.toUpperCase()}\n${replaceVars(c.text)}`)
      .join('\n\n');
    out = `${out}\n\n${appendix}`;
  }
  return out;
}

export async function computeSha256Hex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error(
      'Tu navegador o entorno no admite firma criptográfica SHA-256 (requiere HTTPS o Node 22+).',
    );
  }
  const hashBuffer = await subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function parseContractSignatures(raw?: string): ContractSignatureEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContractSignatureEntry[]) : [];
  } catch {
    return [];
  }
}

export function parseContractAuditLog(raw?: string): ContractAuditEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContractAuditEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendContractAudit(
  existingJson: string | undefined,
  by: string,
  action: string,
  detail?: string,
): string {
  const list = parseContractAuditLog(existingJson);
  const entry: ContractAuditEntry = {
    id: `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    by: by.slice(0, 120),
    action: action.slice(0, 120),
    ...(detail ? { detail: detail.slice(0, 300) } : {}),
  };
  const next = [...list, entry].slice(-60);
  return JSON.stringify(next);
}

export function parseContractSnapshot(raw?: string): ContractCommercialSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ContractCommercialSnapshot) : null;
  } catch {
    return null;
  }
}

export function parseLinkedSubsequentProjects(raw?: string): LinkedSubsequentProject[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LinkedSubsequentProject[]) : [];
  } catch {
    return [];
  }
}

export function getEffectiveProtectionStatus(
  record: CommercialProtectionRecord,
  todayIso?: string,
): CommercialProtectionStatus {
  if (record.status === 'excluida_preexistente' || record.status === 'incidencia') {
    return record.status;
  }
  const days = daysUntilIso(record.endDate, todayIso);
  if (days === null) return record.status;
  if (days < 0) return 'vencida';
  if (days <= 30) return 'proxima_vencer';
  return 'activa';
}

export function getEffectiveContractExpiryState(
  contract: ContractRecord,
  todayIso?: string,
): 'ok' | 'expiring' | 'expired' | 'none' {
  if (
    !contract.validUntil ||
    contract.status === 'anulado' ||
    contract.status === 'rescindido' ||
    contract.status === 'borrador' ||
    contract.status === 'pendiente_revision'
  ) {
    return 'none';
  }
  const days = daysUntilIso(contract.validUntil, todayIso);
  if (days === null) return 'none';
  if (days < 0) return 'expired';
  if (days <= 30) return 'expiring';
  return 'ok';
}

export function hasValidMarcoContractForCollab(
  contracts: ContractRecord[],
  collaboratorId?: string,
  collaboratorName?: string,
): boolean {
  if (!collaboratorId && !collaboratorName?.trim()) return false;
  const lowName = (collaboratorName || '').trim().toLowerCase();
  return contracts.some((c) => {
    if (c.type !== 'contrato_marco') return false;
    const matches =
      (collaboratorId && c.collaboratorId === collaboratorId) ||
      (lowName && (c.collaboratorName || '').trim().toLowerCase() === lowName);
    if (!matches) return false;
    if (c.status === 'activo' || c.status === 'firmado_total' || c.status === 'renovado') {
      return getEffectiveContractExpiryState(c) !== 'expired';
    }
    if (c.status === 'proximo_vencer') return true;
    return false;
  });
}
