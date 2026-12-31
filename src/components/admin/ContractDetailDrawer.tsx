import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  History,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  PenLine,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type AdminOperationalSettings } from '../../services/adminSettingsStore';
import {
  type ApprovalTokenRecord,
  buildApprovalUrl,
  createApprovalToken,
  markApprovalSynced,
} from '../../services/approvalsStore';
import { type CollaboratorRecord } from '../../services/collaboratorsStore';
import {
  deleteAdminContract,
  registerContractSignature,
  renewAdminContract,
  updateAdminContract,
} from '../../services/contractsStore';
import { getTodayMadridIso } from '../../services/leadsStore';
import { buildMailtoHref, sendAdminEmail } from '../../utils/adminEmailClient';
import { buildContractPdfBase64, downloadContractPdf } from '../../utils/contractPdf';
import {
  ALLOWED_STATUS_TRANSITIONS,
  CONTRACT_LOGO_URL,
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUS_STYLES,
  CONTRACT_TYPE_LABELS,
  type ContractRecord,
  type ContractStatus,
  formatDateEsShort,
  getEffectiveContractExpiryState,
  IMMUTABLE_CONTRACT_STATUSES,
  parseContractAuditLog,
  parseContractSignatures,
  parseContractSnapshot,
  SIGNATURE_METHOD_LABELS,
  SIGNATURE_METHOD_OPTIONS,
  type SignatureMethod,
  SIGNER_ROLE_LABELS,
  type SignerRole,
} from '../../utils/contractTemplates';
import {
  AUTOFIRMA_DOWNLOAD_URL,
  buildConfirmationEvidenceNote,
  buildExternalSignedRef,
  CONFIRMATION_CHANNEL_LABELS,
  type ConfirmationChannel,
  inspectPdfSignatureFile,
  type PdfSignatureInspection,
  VALIDE_VERIFY_URL,
} from '../../utils/pdfSignatureInspector';
import { SignaturePad } from '../SignaturePad';
import { useSiteConfig } from '../SiteConfigProvider';
import { ApprovalLinksCard, type ApprovalRecipientPreset } from './ApprovalLinksCard';

interface ContractDetailDrawerProps {
  contract: ContractRecord;
  allContracts: ContractRecord[];
  collaborators?: CollaboratorRecord[];
  adminEmail: string;
  approvalTokens?: ApprovalTokenRecord[];
  opsSettings?: AdminOperationalSettings;
  onTokenCreated?: () => void;
  onNotify?: (msg: string) => void;
  onUpdated: (message?: string) => void;
  onDeleted: (contractId: string) => void;
  onClose: () => void;
}

function formatActionError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const msg = err.message || '';
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'No tienes permisos suficientes en Firestore para modificar este contrato. Comprueba tu sesión de administrador.';
  }
  if (msg.startsWith('{') && msg.includes('"error"')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error) return `Error al guardar en la base de datos: ${parsed.error}`;
    } catch {
      // fall through
    }
  }
  return msg || fallback;
}

function normalizePhoneForWa(raw?: string): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9) return `34${digits}`;
  return digits;
}

export function ContractDetailDrawer({
  contract,
  allContracts,
  collaborators = [],
  adminEmail,
  approvalTokens = [],
  opsSettings,
  onTokenCreated,
  onNotify,
  onUpdated,
  onDeleted,
  onClose,
}: ContractDetailDrawerProps) {
  const { config: siteConfig } = useSiteConfig();
  const isImmutable = IMMUTABLE_CONTRACT_STATUSES.has(contract.status);
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[contract.status] || [];
  const expiryState = getEffectiveContractExpiryState(contract);
  const snapshot = useMemo(
    () => parseContractSnapshot(contract.commercialSnapshotJson),
    [contract.commercialSnapshotJson],
  );
  const signatures = useMemo(
    () => parseContractSignatures(contract.signaturesJson),
    [contract.signaturesJson],
  );
  const auditEntries = useMemo(
    () => parseContractAuditLog(contract.auditLogJson),
    [contract.auditLogJson],
  );

  // Resolve collaborator email & phone from linked collaborator record
  const linkedCollab = useMemo(() => {
    if (contract.collaboratorId) {
      const byId = collaborators.find((c) => c.id === contract.collaboratorId);
      if (byId) return byId;
    }
    if (contract.collaboratorName) {
      const lower = contract.collaboratorName.trim().toLowerCase();
      return collaborators.find((c) => c.companyName.trim().toLowerCase() === lower);
    }
    return undefined;
  }, [collaborators, contract.collaboratorId, contract.collaboratorName]);

  const isClientPrimary =
    contract.type === 'condiciones_cliente' || contract.type === 'plantilla_ejecucion';

  const defaultRecipientRole: 'colaborador' | 'cliente' = isClientPrimary
    ? 'cliente'
    : linkedCollab || contract.collaboratorName
      ? 'colaborador'
      : 'cliente';

  const recipientPresets = useMemo<ApprovalRecipientPreset[]>(() => {
    const list: ApprovalRecipientPreset[] = [];
    if (contract.collaboratorName || linkedCollab) {
      list.push({
        id: 'colaborador',
        label: 'Colaborador',
        name: linkedCollab?.companyName || contract.collaboratorName || 'Colaborador',
        email: linkedCollab?.email || '',
      });
    }
    if (contract.clientName || contract.clientEmail) {
      list.push({
        id: 'cliente',
        label: 'Cliente',
        name: contract.clientName || 'Cliente',
        email: contract.clientEmail || '',
      });
    }
    return list;
  }, [contract.collaboratorName, contract.clientName, contract.clientEmail, linkedCollab]);

  const defaultRecipientName =
    (isClientPrimary
      ? contract.clientName || linkedCollab?.companyName || contract.collaboratorName
      : linkedCollab?.companyName || contract.collaboratorName || contract.clientName) ||
    'Destinatario';
  const defaultRecipientEmail = isClientPrimary
    ? contract.clientEmail || linkedCollab?.email || ''
    : linkedCollab?.email || contract.clientEmail || '';

  const [editedContent, setEditedContent] = useState(contract.renderedContent);
  const [notes, setNotes] = useState(contract.notes || '');
  const [validFrom, setValidFrom] = useState(contract.validFrom || '');
  const [validUntil, setValidUntil] = useState(contract.validUntil || '');
  const [autoRenew, setAutoRenew] = useState(contract.autoRenew);
  const [externalSignedDocRef, setExternalSignedDocRef] = useState(
    contract.externalSignedDocRef || '',
  );
  const [externalSignedDocNote, setExternalSignedDocNote] = useState(
    contract.externalSignedDocNote || '',
  );

  // Signature registration panel
  const [showSigPanel, setShowSigPanel] = useState(false);
  const [sigRole, setSigRole] = useState<SignerRole>(defaultRecipientRole);
  const [sigName, setSigName] = useState(defaultRecipientName);
  const [sigId, setSigId] = useState('');
  const [sigMethod, setSigMethod] = useState<SignatureMethod>('aceptacion_online');
  const [sigDate, setSigDate] = useState(() => getTodayMadridIso());
  const [sigExternalRef, setSigExternalRef] = useState('');
  const [sigExternalId, setSigExternalId] = useState('');
  const [sigConfirmChannel, setSigConfirmChannel] = useState<ConfirmationChannel>('ninguno');
  const [sigConfirmRef, setSigConfirmRef] = useState('');
  const [sigValidatedExternal, setSigValidatedExternal] = useState(false);
  const [pdfInspection, setPdfInspection] = useState<PdfSignatureInspection | null>(null);
  const [inspectingPdf, setInspectingPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [sigConsentNote, setSigConsentNote] = useState('');
  const [hasDrawnSig, setHasDrawnSig] = useState(false);
  const [drawnSigDataUrl, setDrawnSigDataUrl] = useState<string | null>(null);
  const [sigTargetStatus, setSigTargetStatus] = useState<
    'firmado_parcial' | 'firmado_total' | 'activo'
  >('firmado_total');

  // Send contract panel
  const [showSendPanel, setShowSendPanel] = useState(false);
  const [sendTarget, setSendTarget] = useState<'colaborador' | 'cliente' | 'otro'>(
    defaultRecipientRole,
  );
  const [sendToName, setSendToName] = useState(defaultRecipientName);
  const [sendToEmail, setSendToEmail] = useState(defaultRecipientEmail);
  const [sendToPhone, setSendToPhone] = useState(
    isClientPrimary ? contract.clientPhone || linkedCollab?.phone || '' : linkedCollab?.phone || contract.clientPhone || '',
  );
  const [sendSubject, setSendSubject] = useState(
    `${contract.contractNumber} · ${contract.title}`,
  );
  const [sendBody, setSendBody] = useState(
    `Hola,\n\nTe enviamos el documento «${contract.title}» (${contract.contractNumber}) para su revisión y firma.\n\nQuedamos a tu disposición para cualquier consulta.\n\nUn saludo,\n${siteConfig.brandName}`,
  );
  const [attachPdf, setAttachPdf] = useState(true);
  const [includeSignLink, setIncludeSignLink] = useState(true);
  const [lastWaHref, setLastWaHref] = useState<string | null>(null);
  const [sendFallbackMailto, setSendFallbackMailto] = useState<string | null>(null);

  const isPrivatePreviewHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return /^ais-dev-/i.test(window.location.hostname);
  }, []);

  const [showAudit, setShowAudit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Keep form fields synced when switching between contracts
  useEffect(() => {
    setEditedContent(contract.renderedContent);
    setNotes(contract.notes || '');
    setValidFrom(contract.validFrom || '');
    setValidUntil(contract.validUntil || '');
    setAutoRenew(contract.autoRenew);
    setExternalSignedDocRef(contract.externalSignedDocRef || '');
    setExternalSignedDocNote(contract.externalSignedDocNote || '');
    setSigRole(defaultRecipientRole);
    setSigName(defaultRecipientName);
    setSendTarget(defaultRecipientRole);
    setSendToName(defaultRecipientName);
    setSendToEmail(defaultRecipientEmail);
    setSendToPhone(
      isClientPrimary
        ? contract.clientPhone || linkedCollab?.phone || ''
        : linkedCollab?.phone || contract.clientPhone || '',
    );
    setSendSubject(`${contract.contractNumber} · ${contract.title}`);
    setPdfInspection(null);
    setSigExternalRef('');
    setSigExternalId('');
    setSigConfirmChannel('ninguno');
    setSigConfirmRef('');
    setSigValidatedExternal(false);
    setLastWaHref(null);
    setSendFallbackMailto(null);
    setError(null);
    setFeedback(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contract.id]);

  // Keep editable body synced when contract content updates externally
  useEffect(() => {
    setEditedContent(contract.renderedContent);
  }, [contract.renderedContent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const getSuggestedSignerInfo = (role: SignerRole) => {
    if (role === 'reformatec') {
      return {
        name: siteConfig.legalOwnerName || siteConfig.brandName,
        id: siteConfig.legalOwnerId || '',
      };
    }
    if (role === 'colaborador') {
      return {
        name: linkedCollab?.companyName || contract.collaboratorName || '',
        id: linkedCollab?.taxId || '',
      };
    }
    return {
      name: contract.clientName || '',
      id: '',
    };
  };

  const handleSigRoleChange = (nextRole: SignerRole) => {
    setSigRole(nextRole);
    const info = getSuggestedSignerInfo(nextRole);
    if (info.name) setSigName(info.name);
    setSigId(info.id);
  };

  const openQuickPlatformSign = () => {
    const info = getSuggestedSignerInfo('reformatec');
    setSigRole('reformatec');
    setSigName(info.name);
    setSigId(info.id);
    setSigMethod('aceptacion_online');
    setSigTargetStatus(signatures.length >= 1 ? 'firmado_total' : 'firmado_parcial');
    setShowSendPanel(false);
    setShowSigPanel(true);
    setError(null);
  };

  const openFnmtSignFlow = () => {
    const info = getSuggestedSignerInfo(defaultRecipientRole);
    setSigRole(defaultRecipientRole);
    if (info.name) setSigName(info.name);
    setSigId(info.id);
    setSigMethod('certificado_fnmt_clave');
    setSigConfirmChannel('email');
    setSigTargetStatus(signatures.length >= 1 ? 'firmado_total' : 'firmado_parcial');
    setShowSendPanel(false);
    setShowSigPanel(true);
    setError(null);
  };

  const handleInspectSignedPdf = async (file: File) => {
    setInspectingPdf(true);
    setError(null);
    setFeedback(null);
    try {
      const result = await inspectPdfSignatureFile(file);
      setPdfInspection(result);
      if (!result.isPdf) {
        setError(result.summary);
        return;
      }
      const generatedRef = buildExternalSignedRef(result, sigExternalId);
      setSigExternalRef(generatedRef);
      setExternalSignedDocRef(generatedRef);
      if (result.signingDateHint) {
        setSigDate(result.signingDateHint);
      }
      if (result.status === 'firma_detectada') {
        setFeedback(
          `Firma PDF detectada${result.authorityHints.length ? ` (${result.authorityHints.join(', ')})` : ''}. Referencia y SHA-256 rellenados automáticamente.`,
        );
      } else {
        setFeedback(
          'PDF analizado: no se detectó diccionario de firma incrustado (PAdES/PKCS#7). Se guardó su SHA-256 como referencia; revísalo en VALIDe antes de marcarlo como verificado.',
        );
      }
    } catch (e) {
      setError(formatActionError(e, 'No se pudo analizar el PDF firmado.'));
    } finally {
      setInspectingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const applyFnmtSendTemplate = () => {
    setSendSubject(`${contract.contractNumber} · ${contract.title} (Firma FNMT / Cl@ve)`);
    setSendBody(
      `Hola${sendToName.trim() ? ` ${sendToName.trim()}` : ''},\n\nTe enviamos el documento «${contract.title}» (${contract.contractNumber}) para su firma con certificado digital FNMT / DNIe o Cl@ve Firma.\n\nPasos:\n1. Descarga el PDF adjunto.\n2. Fírmalo digitalmente con AutoFirma (https://firmaelectronica.gob.es/Home/Descargas.html), Adobe Acrobat o Cl@ve Firma.\n3. Respóndenos a este mismo correo o por WhatsApp adjuntando el PDF firmado.\n\nUn saludo,\n${siteConfig.brandName}`,
    );
    setAttachPdf(true);
    setFeedback('Plantilla de instrucciones FNMT / Cl@ve aplicada al mensaje.');
  };

  const selectSendRecipient = (target: 'colaborador' | 'cliente' | 'otro') => {
    setSendTarget(target);
    setLastWaHref(null);
    if (target === 'colaborador') {
      setSendToName(linkedCollab?.companyName || contract.collaboratorName || '');
      setSendToEmail(linkedCollab?.email || '');
      setSendToPhone(linkedCollab?.phone || '');
    } else if (target === 'cliente') {
      setSendToName(contract.clientName || '');
      setSendToEmail(contract.clientEmail || '');
      setSendToPhone(contract.clientPhone || '');
    }
  };

  const handleSaveMetadata = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await updateAdminContract(
        contract,
        {
          notes,
          validFrom: validFrom || null,
          validUntil: validUntil || null,
          autoRenew,
          externalSignedDocRef: externalSignedDocRef || null,
          externalSignedDocNote: externalSignedDocNote || null,
          ...(!isImmutable && editedContent !== contract.renderedContent
            ? { renderedContent: editedContent }
            : {}),
        },
        adminEmail,
        'Expediente actualizado',
        !isImmutable && editedContent !== contract.renderedContent
          ? 'Contenido actualizado (nueva huella SHA-256)'
          : 'Metadatos actualizados',
      );
      setFeedback('Cambios guardados.');
      onUpdated('Contrato actualizado.');
    } catch (e) {
      setError(formatActionError(e, 'No se pudo guardar el contrato.'));
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (nextStatus: ContractStatus) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const patch: Parameters<typeof updateAdminContract>[1] = { status: nextStatus };
      if (nextStatus === 'enviado' && !contract.sentAt) {
        patch.sentAt = new Date().toISOString();
        patch.sentChannel = 'email';
      }
      await updateAdminContract(contract, patch, adminEmail);
      setFeedback(`Estado cambiado a ${CONTRACT_STATUS_LABELS[nextStatus]}.`);
      onUpdated(`Contrato ${contract.contractNumber} → ${CONTRACT_STATUS_LABELS[nextStatus]}`);
    } catch (e) {
      setError(formatActionError(e, 'No se pudo cambiar el estado.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSignature = async () => {
    if (!sigName.trim()) {
      setError('Indica el nombre del firmante o declarante.');
      return;
    }
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const confirmationSummary = buildConfirmationEvidenceNote(
        sigConfirmChannel,
        sigConfirmRef,
        pdfInspection,
      );
      const combinedNote = [
        sigConsentNote.trim(),
        hasDrawnSig ? 'Firma manuscrita trazada en pantalla.' : '',
        pdfInspection?.isPdf
          ? `PDF ${pdfInspection.fileName}: ${
              pdfInspection.status === 'firma_detectada'
                ? 'firma digital PAdES/PKCS#7 detectada'
                : 'sin diccionario de firma detectado'
            }${pdfInspection.authorityHints.length ? ` (${pdfInspection.authorityHints.join('/')})` : ''}.`
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      const resolvedExternalRef =
        sigExternalRef.trim() ||
        (pdfInspection?.isPdf
          ? buildExternalSignedRef(pdfInspection, sigExternalId)
          : sigExternalId.trim()) ||
        externalSignedDocRef.trim() ||
        undefined;
      const resolvedExternalDocNote = [externalSignedDocNote.trim(), confirmationSummary]
        .filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx && (idx === 0 || !arr[0].includes(part)))
        .join(' · ')
        .slice(0, 600) || undefined;
      const validationStatus: 'registrada' | 'verificada_externamente' | 'pendiente_comprobacion' =
        sigMethod === 'proveedor_eidas_futuro' ||
        (sigMethod === 'certificado_fnmt_clave' && sigValidatedExternal)
          ? 'verificada_externamente'
          : sigMethod === 'certificado_fnmt_clave' && pdfInspection?.status === 'sin_firma'
            ? 'pendiente_comprobacion'
            : 'registrada';

      await registerContractSignature(
        contract,
        {
          signerRole: sigRole,
          signerName: sigName.trim(),
          declaredId: sigId.trim() || undefined,
          signedAt: `${sigDate}T12:00:00.000Z`,
          method: sigMethod,
          consentNote: combinedNote || undefined,
          validationStatus,
          externalReference: resolvedExternalRef,
          signedPdfSha256: pdfInspection?.isPdf ? pdfInspection.sha256 : undefined,
          confirmationChannel: sigConfirmChannel === 'ninguno' ? undefined : sigConfirmChannel,
          confirmationRef: sigConfirmRef.trim() || undefined,
        },
        {
          targetStatus: sigTargetStatus,
          externalSignedDocRef: resolvedExternalRef,
          externalSignedDocNote: resolvedExternalDocNote,
        },
        adminEmail,
      );
      if (resolvedExternalRef) setExternalSignedDocRef(resolvedExternalRef);
      if (resolvedExternalDocNote) setExternalSignedDocNote(resolvedExternalDocNote);
      setShowSigPanel(false);
      setSigConsentNote('');
      setSigExternalRef('');
      setSigExternalId('');
      setSigConfirmChannel('ninguno');
      setSigConfirmRef('');
      setSigValidatedExternal(false);
      setPdfInspection(null);
      setHasDrawnSig(false);
      setFeedback('Firma y evidencia registradas correctamente.');
      onUpdated(`Firma registrada en ${contract.contractNumber}.`);
    } catch (e) {
      setError(formatActionError(e, 'No se pudo registrar la firma.'));
    } finally {
      setBusy(false);
    }
  };

  const ensureSigningUrlForSend = async (
    recipientName: string,
    recipientEmail?: string,
  ): Promise<string | null> => {
    const existingPending = approvalTokens.find(
      (t) =>
        t.contractId === contract.id &&
        t.status === 'pendiente' &&
        (!recipientEmail ||
          !t.recipientEmail ||
          t.recipientEmail.toLowerCase() === recipientEmail.toLowerCase()),
    );
    if (existingPending) {
      return buildApprovalUrl(existingPending.tokenId, opsSettings?.publicBaseUrl);
    }
    const created = await createApprovalToken({
      kind: 'contrato',
      contractId: contract.id,
      contractNumber: contract.contractNumber,
      leadId: contract.leadId,
      leadReference: contract.leadReference,
      collaboratorId: contract.collaboratorId,
      collaboratorName: contract.collaboratorName,
      title: `${contract.contractNumber} · ${contract.title}`,
      summaryText: (contract.renderedContent || contract.title).slice(0, 5800),
      recipientName: recipientName.trim() || 'Destinatario',
      recipientEmail: recipientEmail?.trim() || undefined,
      contentHash: contract.contentHash,
      docVersion: contract.templateVersion || '1.0',
      expiresInDays: 14,
      publicBaseUrl: opsSettings?.publicBaseUrl,
      createdBy: adminEmail || 'admin',
    });
    onTokenCreated?.();
    return created.url;
  };

  const markContractSent = async (channel: 'email' | 'whatsapp', detail: string) => {
    const canTransitionToSent = allowedNext.includes('enviado');
    await updateAdminContract(
      contract,
      {
        ...(canTransitionToSent ? { status: 'enviado' } : {}),
        sentAt: new Date().toISOString(),
        sentChannel: channel,
      },
      adminEmail,
      `Documento enviado (${channel})`,
      detail,
    );
  };

  const handleSendEmail = async () => {
    const to = sendToEmail.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setError('Indica un correo electrónico válido para el destinatario.');
      return;
    }
    setSending(true);
    setError(null);
    setFeedback(null);
    try {
      let signUrl: string | null = null;
      if (includeSignLink) {
        signUrl = await ensureSigningUrlForSend(sendToName, to);
      }
      const finalText = signUrl
        ? `${sendBody.trim()}\n\nEnlace seguro para revisar y firmar online:\n${signUrl}\n`
        : sendBody.trim();

      let pdfFilename: string | undefined;
      let pdfBase64: string | undefined;
      if (attachPdf) {
        const pdf = await buildContractPdfBase64(
          contract,
          siteConfig.brandName,
          CONTRACT_LOGO_URL,
        );
        pdfFilename = pdf.filename;
        pdfBase64 = pdf.base64;
      }

      const res = await sendAdminEmail({
        to,
        subject: sendSubject.trim() || `${contract.contractNumber} · ${contract.title}`,
        text: finalText,
        senderName: siteConfig.brandName,
        pdfFilename,
        pdfBase64,
      });

      if (res.sent) {
        setSendFallbackMailto(null);
        await markContractSent('email', `Enviado a ${to}${signUrl ? ' con enlace de firma' : ''}`);
        const msg = `Contrato ${contract.contractNumber} enviado por email a ${to}.`;
        setFeedback(msg);
        onNotify?.(msg);
        onUpdated(msg);
      } else {
        // Fallback: download PDF and expose a real clickable mailto link (not blocked by iframe)
        if (attachPdf) {
          await downloadContractPdf(contract, siteConfig.brandName, CONTRACT_LOGO_URL);
        }
        const href = buildMailtoHref(
          to,
          sendSubject.trim() || `${contract.contractNumber} · ${contract.title}`,
          finalText,
        );
        setSendFallbackMailto(href);
        const notice = `${res.message}${attachPdf ? ' El PDF ya se ha descargado para adjuntarlo.' : ''} Pulsa «Abrir en mi correo».`;
        setFeedback(notice);
        onNotify?.(notice);
      }
    } catch (e) {
      setError(formatActionError(e, 'No se pudo enviar el contrato por email.'));
    } finally {
      setSending(false);
    }
  };

  const handlePrepareWhatsApp = async () => {
    const phoneDigits = normalizePhoneForWa(sendToPhone);
    if (!phoneDigits) {
      setError('Indica un teléfono válido para enviar por WhatsApp.');
      return;
    }
    setSending(true);
    setError(null);
    setFeedback(null);
    try {
      let signUrl: string | null = null;
      if (includeSignLink) {
        signUrl = await ensureSigningUrlForSend(sendToName, sendToEmail || undefined);
      }
      const waText = [
        `Hola${sendToName.trim() ? ` ${sendToName.trim()}` : ''},`,
        `te enviamos el documento *${contract.title}* (${contract.contractNumber}) de ${siteConfig.brandName}.`,
        signUrl ? `Puedes revisarlo y firmarlo online en:\n${signUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const href = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(waText)}`;
      setLastWaHref(href);
      await markContractSent('whatsapp', `Preparado envío WhatsApp a +${phoneDigits}`);
      setFeedback('Enlace de WhatsApp listo. Pulsa el botón verde para abrir el chat.');
      onUpdated(`Contrato ${contract.contractNumber} preparado para WhatsApp.`);
    } catch (e) {
      setError(formatActionError(e, 'No se pudo preparar el enlace de WhatsApp.'));
    } finally {
      setSending(false);
    }
  };

  const handleRenew = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await renewAdminContract(contract, allContracts, adminEmail, 12);
      onUpdated(`Renovación creada: ${res.newNumber} (pendiente de revisión).`);
      onClose();
    } catch (e) {
      setError(formatActionError(e, 'No se pudo renovar el contrato.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await deleteAdminContract(contract.id);
      onDeleted(contract.id);
    } catch (e) {
      setError(formatActionError(e, 'No se pudo eliminar el expediente.'));
      setBusy(false);
    }
  };

  const inputClass =
    'w-full border border-[#14263D]/20 bg-white px-3 py-2 text-xs text-[#14263D] focus:border-[#005AA7] focus:outline-none';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0e1b2c]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Expediente contractual ${contract.contractNumber}`}
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#14263D]/12 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#005AA7]">
                {contract.contractNumber}
              </span>
              <span
                className={`border px-2 py-0.5 text-[11px] font-semibold ${CONTRACT_STATUS_STYLES[contract.status]}`}
              >
                {CONTRACT_STATUS_LABELS[contract.status]}
              </span>
              {isImmutable && (
                <span className="inline-flex items-center gap-1 border border-[#15803d]/35 bg-[#f4fbf6] px-2 py-0.5 text-[10px] font-semibold text-[#15803d]">
                  <Lock className="h-3 w-3" />
                  Contenido inalterable
                </span>
              )}
              {expiryState === 'expiring' && (
                <span className="border border-[#C69A57]/60 bg-[#fff7e6] px-2 py-0.5 text-[10px] font-semibold text-[#8a6328]">
                  Próximo a vencer
                </span>
              )}
              {expiryState === 'expired' && (
                <span className="border border-[#9b1c1c]/40 bg-[#fef2f2] px-2 py-0.5 text-[10px] font-semibold text-[#9b1c1c]">
                  Vencido
                </span>
              )}
            </div>
            <h2 className="mt-1 truncate text-base font-bold text-[#14263D]">{contract.title}</h2>
            <p className="text-xs text-[#5a6470]">
              {CONTRACT_TYPE_LABELS[contract.type]} · Plantilla {contract.templateCode} v
              {contract.templateVersion} · Emisión: {formatDateEsShort(contract.issueDate)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar contrato"
            className="cursor-pointer border border-[#14263D]/15 p-2 text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Quick actions bar */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void downloadContractPdf(
                  contract,
                  siteConfig.brandName,
                  CONTRACT_LOGO_URL,
                  drawnSigDataUrl
                    ? [{ signerName: sigName || siteConfig.brandName, dataUrl: drawnSigDataUrl }]
                    : undefined,
                )
              }
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1e3756]"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar PDF
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSendPanel((v) => !v);
                setShowSigPanel(false);
                setError(null);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/40 bg-[#eef5fb] px-3.5 py-2 text-xs font-semibold text-[#005AA7] hover:bg-[#dfecf8]"
            >
              <Send className="h-3.5 w-3.5" />
              Enviar contrato
            </button>

            <button
              type="button"
              onClick={openQuickPlatformSign}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
            >
              <PenLine className="h-3.5 w-3.5" />
              Firmar como {siteConfig.brandName}
            </button>

            <button
              type="button"
              onClick={openFnmtSignFlow}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/45 bg-[#f4f8fc] px-3.5 py-2 text-xs font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Firma FNMT / Cl@ve
            </button>

            <button
              type="button"
              onClick={() => {
                setShowSigPanel((v) => !v);
                setShowSendPanel(false);
                setError(null);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#15803d]/40 bg-[#f4fbf6] px-3.5 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#e7f7ec]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Registrar firma / evidencia
            </button>

            {(contract.type === 'contrato_marco' ||
              contract.status === 'proximo_vencer' ||
              contract.status === 'vencido') &&
              contract.status !== 'anulado' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRenew()}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[#005AA7]/35 bg-[#f4f8fc] px-3.5 py-2 text-xs font-semibold text-[#005AA7] hover:bg-[#e6f0fa] disabled:opacity-60"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Renovar (+12 meses)
                </button>
              )}
          </div>

          {/* Inline top feedback / error so it is always immediately visible */}
          {error && (
            <div className="border border-[#9b1c1c]/30 bg-[#fef2f2] px-3.5 py-2.5 text-xs font-semibold text-[#9b1c1c]">
              {error}
            </div>
          )}
          {!error && feedback && (
            <div className="border border-[#15803d]/30 bg-[#f4fbf6] px-3.5 py-2.5 text-xs font-semibold text-[#15803d]">
              {feedback}
            </div>
          )}

          {/* Direct Send Contract Panel (Email with PDF + Sign Link / WhatsApp) */}
          {showSendPanel && (
            <section className="space-y-3 border border-[#005AA7]/35 bg-[#eef5fb]/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#005AA7]">
                    Enviar contrato al colaborador o cliente
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[#35506d]">
                    Adjunta el PDF con el logo de {siteConfig.brandName} e incluye el enlace seguro
                    para que pueda leerlo y firmarlo online.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSendPanel(false)}
                  className="cursor-pointer p-1 text-[#5a6470] hover:text-[#14263D]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-[#14263D]">Para:</span>
                {(contract.collaboratorName || linkedCollab) && (
                  <button
                    type="button"
                    onClick={() => selectSendRecipient('colaborador')}
                    className={`cursor-pointer border px-2.5 py-1 font-semibold ${
                      sendTarget === 'colaborador'
                        ? 'border-[#005AA7] bg-[#005AA7] text-white'
                        : 'border-[#14263D]/20 bg-white text-[#14263D]'
                    }`}
                  >
                    Colaborador
                  </button>
                )}
                {(contract.clientName || contract.clientEmail) && (
                  <button
                    type="button"
                    onClick={() => selectSendRecipient('cliente')}
                    className={`cursor-pointer border px-2.5 py-1 font-semibold ${
                      sendTarget === 'cliente'
                        ? 'border-[#005AA7] bg-[#005AA7] text-white'
                        : 'border-[#14263D]/20 bg-white text-[#14263D]'
                    }`}
                  >
                    Cliente
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => selectSendRecipient('otro')}
                  className={`cursor-pointer border px-2.5 py-1 font-semibold ${
                    sendTarget === 'otro'
                      ? 'border-[#005AA7] bg-[#005AA7] text-white'
                      : 'border-[#14263D]/20 bg-white text-[#14263D]'
                  }`}
                >
                  Otro destinatario
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Nombre
                  </label>
                  <input
                    type="text"
                    value={sendToName}
                    onChange={(e) => setSendToName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Email *
                  </label>
                  <input
                    type="email"
                    value={sendToEmail}
                    onChange={(e) => setSendToEmail(e.target.value)}
                    placeholder="correo@empresa.es"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Teléfono (WhatsApp)
                  </label>
                  <input
                    type="tel"
                    value={sendToPhone}
                    onChange={(e) => setSendToPhone(e.target.value)}
                    placeholder="600 000 000"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Asunto
                </label>
                <input
                  type="text"
                  value={sendSubject}
                  onChange={(e) => setSendSubject(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                  Mensaje
                </label>
                <textarea
                  rows={4}
                  value={sendBody}
                  onChange={(e) => setSendBody(e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#14263D]">
                <div className="flex flex-wrap gap-4">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={attachPdf}
                      onChange={(e) => setAttachPdf(e.target.checked)}
                      className="h-4 w-4 accent-[#005AA7]"
                    />
                    Adjuntar PDF con logo
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={includeSignLink}
                      onChange={(e) => setIncludeSignLink(e.target.checked)}
                      className="h-4 w-4 accent-[#005AA7]"
                    />
                    Incluir enlace seguro de firma online
                  </label>
                </div>
                <button
                  type="button"
                  onClick={applyFnmtSendTemplate}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/35 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#005AA7] hover:bg-[#e6f0fa]"
                >
                  <FileCheck2 className="h-3 w-3" />
                  Plantilla FNMT / Cl@ve
                </button>
              </div>

              {includeSignLink && isPrivatePreviewHost && (
                <div className="flex items-start gap-2 border border-[#C69A57]/55 bg-[#faf7f1] px-2.5 py-2 text-[11px] text-[#5a4218]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a6328]" />
                  <span>
                    Estás en la vista previa privada (<code>ais-dev-</code>), que exige cuenta de
                    Google. Cuando publiques la web en su dominio final, cualquier cliente o
                    colaborador (Outlook, Hotmail, correo propio…) podrá firmar sin cuenta Google.
                  </span>
                </div>
              )}

              {sendFallbackMailto && (
                <div className="flex flex-wrap items-center gap-2 border border-[#005AA7]/25 bg-white px-3 py-2 text-[11px]">
                  <span className="text-[#333333]">SMTP no activo en el servidor:</span>
                  <a
                    href={sendFallbackMailto}
                    className="inline-flex items-center gap-1 bg-[#005AA7] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#00488a]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Abrir en mi correo
                  </a>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {lastWaHref ? (
                  <a
                    href={lastWaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 bg-[#15803d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#126b32]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Abrir WhatsApp ahora
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handlePrepareWhatsApp()}
                    className="inline-flex cursor-pointer items-center gap-1.5 border border-[#15803d]/40 bg-white px-3.5 py-2 text-xs font-semibold text-[#15803d] hover:bg-[#f4fbf6] disabled:opacity-60"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Preparar WhatsApp
                  </button>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendEmail()}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#005AA7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#00488a] disabled:opacity-60"
                >
                  {sending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  Enviar por email
                </button>
              </div>
            </section>
          )}

          {contract.requiresLegalReview && (
            <div className="flex items-start gap-2 border border-[#C69A57]/50 bg-[#faf7f1] p-3 text-xs text-[#5a4218]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6328]" />
              <p>
                <strong>Aviso legal:</strong> Documento sujeto a revisión jurídica por abogado
                mercantil / consumo español antes de su firma definitiva.
              </p>
            </div>
          )}

          {/* Workflow state transition controls */}
          {allowedNext.length > 0 && (
            <section className="space-y-2 border border-[#14263D]/12 bg-[#F5F6F7] p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#5a6470]">
                Cambiar estado del expediente (flujo controlado)
              </p>
              <div className="flex flex-wrap gap-2">
                {allowedNext.map((next) => (
                  <button
                    key={next}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleTransition(next)}
                    className={`inline-flex cursor-pointer items-center gap-1 border bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#eef2f6] disabled:opacity-60 ${
                      next === 'anulado' || next === 'rescindido'
                        ? 'border-[#9b1c1c]/30 text-[#9b1c1c]'
                        : next === 'activo' || next === 'firmado_total'
                          ? 'border-[#15803d]/40 text-[#15803d]'
                          : 'border-[#14263D]/20 text-[#14263D]'
                    }`}
                  >
                    {next === 'enviado' && <Send className="h-3 w-3" />}
                    {next === 'activo' && <CheckCircle2 className="h-3 w-3" />}
                    {CONTRACT_STATUS_LABELS[next]}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[#5a6470]">
                Por seguridad, un documento en preparación no puede pasar a firmado ni activo sin registrar al menos
                una evidencia de firma o aceptación.
              </p>
            </section>
          )}

          {/* eIDAS-ready signature / evidence recorder */}
          {showSigPanel && (
            <section className="space-y-3 border border-[#15803d]/35 bg-[#f4fbf6] p-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                  Registrar firma o evidencia de aceptación
                </h3>
                <p className="mt-0.5 text-[11px] text-[#355a42]">
                  Se registra la firma, versión, fecha/hora y huella SHA-256 del documento
                  (compatible con futuro proveedor cualificado eIDAS).
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Rol firmante
                  </label>
                  <select
                    value={sigRole}
                    onChange={(e) => handleSigRoleChange(e.target.value as SignerRole)}
                    className={inputClass}
                  >
                    <option value="colaborador">Colaborador</option>
                    <option value="reformatec">{siteConfig.brandName} / Plataforma</option>
                    <option value="cliente">Cliente</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Método de evidencia
                  </label>
                  <select
                    value={sigMethod}
                    onChange={(e) => setSigMethod(e.target.value as SignatureMethod)}
                    className={inputClass}
                  >
                    {SIGNATURE_METHOD_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {SIGNATURE_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Nombre del firmante *
                  </label>
                  <input
                    type="text"
                    value={sigName}
                    onChange={(e) => setSigName(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    DNI / CIF declarado (opcional)
                  </label>
                  <input
                    type="text"
                    value={sigId}
                    onChange={(e) => setSigId(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Fecha de firma / aceptación
                  </label>
                  <input
                    type="date"
                    value={sigDate}
                    onChange={(e) => setSigDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Estado resultante
                  </label>
                  <select
                    value={sigTargetStatus}
                    onChange={(e) =>
                      setSigTargetStatus(
                        e.target.value as 'firmado_parcial' | 'firmado_total' | 'activo',
                      )
                    }
                    className={inputClass}
                  >
                    <option value="firmado_parcial">Firmado parcialmente</option>
                    <option value="firmado_total">Firmado totalmente</option>
                    <option value="activo">Activo / vigente</option>
                  </select>
                </div>
                {(sigMethod === 'certificado_fnmt_clave' || sigMethod === 'firma_externa_pdf') && (
                  <div className="space-y-3 border border-[#005AA7]/30 bg-white p-3.5 sm:col-span-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#005AA7]">
                          Firma con certificado digital FNMT / DNIe / Cl@ve sobre el PDF
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#5a6470]">
                          1) Descarga el PDF oficial, 2) fírmalo con AutoFirma, Adobe o Cl@ve
                          Firma, 3) selecciona el PDF devuelto para extraer su SHA-256 y comprobar
                          el bloque de firma (se analiza en tu navegador, no se sube el binario a
                          Firestore).
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void downloadContractPdf(
                            contract,
                            siteConfig.brandName,
                            CONTRACT_LOGO_URL,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1.5 border border-[#14263D]/25 bg-[#F5F6F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#e8edf2]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        1. Descargar PDF para firmar
                      </button>

                      <input
                        ref={pdfInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleInspectSignedPdf(file);
                        }}
                      />
                      <button
                        type="button"
                        disabled={inspectingPdf}
                        onClick={() => pdfInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center gap-1.5 bg-[#005AA7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#004682] disabled:opacity-60"
                      >
                        {inspectingPdf ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        2. Comprobar PDF firmado (local)
                      </button>

                      <a
                        href={VALIDE_VERIFY_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-[#15803d]/35 bg-[#f4fbf6] px-2.5 py-1.5 text-[11px] font-semibold text-[#15803d] hover:bg-[#e7f7ec]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Validar en VALIDe
                      </a>

                      <a
                        href={AUTOFIRMA_DOWNLOAD_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5a6470] hover:bg-[#F5F6F7]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        AutoFirma
                      </a>
                    </div>

                    {pdfInspection && pdfInspection.isPdf && (
                      <div
                        className={`space-y-1 border p-2.5 text-[11px] ${
                          pdfInspection.status === 'firma_detectada'
                            ? 'border-[#15803d]/35 bg-[#f4fbf6] text-[#14532d]'
                            : 'border-[#C69A57]/55 bg-[#faf7f1] text-[#5a4218]'
                        }`}
                      >
                        <p className="font-bold">
                          {pdfInspection.status === 'firma_detectada'
                            ? `Firma PAdES/PKCS#7 detectada${
                                pdfInspection.authorityHints.length
                                  ? ` · ${pdfInspection.authorityHints.join(' / ')}`
                                  : ''
                              }`
                            : 'Sin diccionario de firma digital detectado en el PDF'}
                        </p>
                        <p className="break-all font-mono text-[10px]">
                          Archivo: {pdfInspection.fileName} · SHA-256: {pdfInspection.sha256}
                        </p>
                        {(pdfInspection.signerNameHint || pdfInspection.signingDateHint) && (
                          <p>
                            {pdfInspection.signerNameHint
                              ? `Indicio firmante: ${pdfInspection.signerNameHint}`
                              : ''}
                            {pdfInspection.signerNameHint && pdfInspection.signingDateHint
                              ? ' · '
                              : ''}
                            {pdfInspection.signingDateHint
                              ? `Fecha firma: ${pdfInspection.signingDateHint}`
                              : ''}
                          </p>
                        )}
                        <p className="text-[10px] opacity-85">{pdfInspection.summary}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                          ID certificado / CSV / transacción VALIDe (opcional)
                        </label>
                        <input
                          type="text"
                          value={sigExternalId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setSigExternalId(nextId);
                            if (pdfInspection?.isPdf) {
                              const nextRef = buildExternalSignedRef(pdfInspection, nextId);
                              setSigExternalRef(nextRef);
                              setExternalSignedDocRef(nextRef);
                            }
                          }}
                          placeholder="Ej. CSV, ID VALIDe, Signaturit o carpeta Drive"
                          className={inputClass}
                        />
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 self-end border border-[#15803d]/30 bg-[#f4fbf6] px-2.5 py-2 text-[11px] font-semibold text-[#15803d]">
                        <input
                          type="checkbox"
                          checked={sigValidatedExternal}
                          onChange={(e) => setSigValidatedExternal(e.target.checked)}
                          className="h-4 w-4 accent-[#15803d]"
                        />
                        Validada en VALIDe / Adobe / proveedor
                      </label>
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <SignaturePad
                    onChange={setHasDrawnSig}
                    onSignatureDataUrl={setDrawnSigDataUrl}
                    height={105}
                    label="Firma manuscrita (opcional — se estampa al descargar PDF)"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Referencia externa / nombre PDF firmado / ID certificado o proveedor
                  </label>
                  <input
                    type="text"
                    value={sigExternalRef}
                    onChange={(e) => setSigExternalRef(e.target.value)}
                    placeholder="Ej. CT-2026-0001_firmado.pdf | FNMT | SHA256:... o URL Drive"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Confirmación recibida por
                  </label>
                  <select
                    value={sigConfirmChannel}
                    onChange={(e) => setSigConfirmChannel(e.target.value as ConfirmationChannel)}
                    className={inputClass}
                  >
                    {(Object.keys(CONFIRMATION_CHANNEL_LABELS) as ConfirmationChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {CONFIRMATION_CHANNEL_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Referencia del correo o WhatsApp de confirmación
                  </label>
                  <input
                    type="text"
                    value={sigConfirmRef}
                    onChange={(e) => setSigConfirmRef(e.target.value)}
                    placeholder="Ej. Email de juan@empresa.es (31/12/2026 11:05) / WA confirmado"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                    Detalle / evidencia de consentimiento
                  </label>
                  <input
                    type="text"
                    value={sigConsentNote}
                    onChange={(e) => setSigConsentNote(e.target.value)}
                    placeholder="Ej. Copia firmada archivada en carpeta Drive / Contratos 2026"
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSigPanel(false)}
                  className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1.5 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRegisterSignature()}
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-[#15803d] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#126b32] disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirmar registro de firma
                </button>
              </div>
            </section>
          )}

          {/* Metadata & Snapshot */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="border border-[#14263D]/12 bg-[#F5F6F7] p-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#5a6470]">
                Partes vinculadas
              </p>
              <p className="mt-1 font-semibold text-[#14263D]">
                Colab.: {contract.collaboratorName || '—'}
                {linkedCollab?.email && (
                  <span className="ml-1 font-normal text-[#5a6470]">({linkedCollab.email})</span>
                )}
              </p>
              <p className="text-[#333333]">
                Cliente: {contract.clientName || '—'}
                {contract.clientEmail && (
                  <span className="ml-1 text-[#5a6470]">({contract.clientEmail})</span>
                )}
              </p>
              <p className="font-mono text-[#005AA7]">
                Proyecto: {contract.leadReference || '—'}
              </p>
            </div>
            <div className="border border-[#C69A57]/40 bg-[#faf7f1] p-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#8a6328]">
                Snapshot comercial inalterable
              </p>
              {snapshot ? (
                contract.type === 'contrato_marco' &&
                !contract.leadReference &&
                typeof snapshot.fixedFee !== 'number' ? (
                  <>
                    <p className="mt-1 font-semibold text-[#14263D]">
                      Escala de tramos según contrato marco
                    </p>
                    <p className="text-[11px] text-[#5a4218]">
                      Las comisiones exactas se cierran en cada proyecto · Protección{' '}
                      {snapshot.protectionMonths ?? 12} meses
                    </p>
                  </>
                ) : typeof snapshot.fixedFee === 'number' ? (
                  <>
                    <p className="mt-1 font-semibold text-[#14263D]">
                      {snapshot.fixedFee} € fijo + {snapshot.variablePercent ?? 0}% variable
                    </p>
                    <p className="text-[11px] text-[#5a4218]">
                      {snapshot.commissionTierLabel || '—'} · Protección{' '}
                      {snapshot.protectionMonths ?? 12} meses
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[#5a6470]">
                    {snapshot.commissionTierLabel || 'Sin snapshot numérico.'}
                  </p>
                )
              ) : (
                <p className="mt-1 text-[#5a6470]">Sin snapshot numérico.</p>
              )}
            </div>
          </div>

          {/* Dates & external signed ref */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Vigencia desde
              </label>
              <input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Vigencia hasta
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className={inputClass}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 self-end border border-[#14263D]/12 bg-[#F5F6F7] px-3 py-2 text-xs font-semibold text-[#14263D]">
              <input
                type="checkbox"
                checked={autoRenew}
                onChange={(e) => setAutoRenew(e.target.checked)}
                className="h-4 w-4 accent-[#14263D]"
              />
              Aviso renovación
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold text-[#14263D]">
                  Archivo / ref. PDF firmado o ID FNMT / Cl@ve
                </label>
                <a
                  href={VALIDE_VERIFY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#005AA7] hover:underline"
                >
                  VALIDe
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
              <input
                type="text"
                value={externalSignedDocRef}
                onChange={(e) => setExternalSignedDocRef(e.target.value)}
                placeholder="Ej. CT-2026-0001_firmado.pdf | FNMT | SHA256:... o URL Drive"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#14263D]">
                Correo / WhatsApp de confirmación y custodia
              </label>
              <input
                type="text"
                value={externalSignedDocNote}
                onChange={(e) => setExternalSignedDocNote(e.target.value)}
                placeholder="Ej. Email recibido 31/12/2026 + WA 11:05 · PDF en Drive"
                className={inputClass}
              />
            </div>
          </div>

          {/* Registered signatures */}
          <section className="space-y-2 border border-[#14263D]/12 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                Firmas y evidencias registradas ({signatures.length})
              </h3>
              <span className="font-mono text-[10px] text-[#5a6470]">
                SHA-256: {contract.contentHash.slice(0, 20)}…
              </span>
            </div>
            {signatures.length === 0 ? (
              <p className="text-xs text-[#5a6470]">
                Aún no se han registrado firmas ni aceptaciones para este expediente.
              </p>
            ) : (
              <ul className="space-y-2">
                {signatures.map((sig) => (
                  <li
                    key={sig.id}
                    className="border border-[#15803d]/25 bg-[#f4fbf6] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#15803d]">
                        {SIGNER_ROLE_LABELS[sig.signerRole]} · {sig.signerName}
                        {sig.declaredId ? ` (${sig.declaredId})` : ''}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`border px-1.5 py-0.5 text-[10px] font-semibold ${
                            sig.validationStatus === 'verificada_externamente'
                              ? 'border-[#005AA7]/35 bg-[#eef5fb] text-[#005AA7]'
                              : sig.validationStatus === 'pendiente_comprobacion'
                                ? 'border-[#C69A57]/50 bg-[#faf7f1] text-[#8a6328]'
                                : 'border-[#15803d]/30 bg-white text-[#15803d]'
                          }`}
                        >
                          {sig.validationStatus === 'verificada_externamente'
                            ? 'Verificada externamente'
                            : sig.validationStatus === 'pendiente_comprobacion'
                              ? 'Pendiente comprobación'
                              : 'Registrada'}
                        </span>
                        <span className="font-mono text-[10px] text-[#5a6470]">
                          {sig.signedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#333333]">
                      Método: {SIGNATURE_METHOD_LABELS[sig.method]} · v{sig.documentVersion}
                      {sig.externalReference ? ` · Ref.: ${sig.externalReference}` : ''}
                    </p>
                    {sig.signedPdfSha256 && (
                      <p className="mt-0.5 break-all font-mono text-[10px] text-[#005AA7]">
                        SHA-256 PDF firmado: {sig.signedPdfSha256}
                      </p>
                    )}
                    {(sig.confirmationChannel || sig.confirmationRef) && (
                      <p className="mt-0.5 text-[11px] font-medium text-[#14263D]">
                        Confirmación{' '}
                        {sig.confirmationChannel
                          ? CONFIRMATION_CHANNEL_LABELS[sig.confirmationChannel]
                          : 'recibida'}
                        {sig.confirmationRef ? `: ${sig.confirmationRef}` : ''}
                      </p>
                    )}
                    {sig.consentNote && (
                      <p className="mt-0.5 text-[11px] text-[#5a6470]">{sig.consentNote}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {opsSettings && onTokenCreated && onNotify && (
            <ApprovalLinksCard
              contractId={contract.id}
              contractNumber={contract.contractNumber}
              leadId={contract.leadId}
              leadReference={contract.leadReference}
              collaboratorId={contract.collaboratorId}
              collaboratorName={contract.collaboratorName}
              recipientName={defaultRecipientName}
              recipientEmail={defaultRecipientEmail}
              recipientPresets={recipientPresets}
              defaultTitle={`${contract.contractNumber} · ${contract.title}`}
              defaultSummary={(contract.renderedContent || contract.title).slice(0, 5800)}
              contentHash={contract.contentHash}
              docVersion={contract.templateVersion || '1.0'}
              existingTokens={approvalTokens.filter((t) => t.contractId === contract.id)}
              settings={opsSettings}
              adminEmail={adminEmail}
              allowedKinds={['contrato']}
              onTokenCreated={onTokenCreated}
              onSyncApproved={async (tok) => {
                try {
                  const tokEmail = (tok.recipientEmail || '').toLowerCase();
                  const isCollabToken = Boolean(
                    (linkedCollab?.email && tokEmail === linkedCollab.email.toLowerCase()) ||
                      (contract.collaboratorName &&
                        tok.recipientName.toLowerCase() ===
                          contract.collaboratorName.toLowerCase()),
                  );
                  const isClientToken = Boolean(
                    (contract.clientEmail && tokEmail === contract.clientEmail.toLowerCase()) ||
                      (contract.clientName &&
                        tok.recipientName.toLowerCase() === contract.clientName.toLowerCase()),
                  );
                  const inferredRole: SignerRole = isClientToken
                    ? 'cliente'
                    : isCollabToken
                      ? 'colaborador'
                      : isClientPrimary
                        ? 'cliente'
                        : 'colaborador';

                  const nextExpectedStatus =
                    signatures.length >= 1 ? 'firmado_total' : 'firmado_parcial';
                  await registerContractSignature(
                    contract,
                    {
                      signerRole: inferredRole,
                      signerName: tok.decisionByName || tok.recipientName,
                      declaredId: tok.decisionByIdDoc || undefined,
                      signedAt: tok.decidedAt
                        ? tok.decidedAt.toISOString()
                        : new Date().toISOString(),
                      method: 'aceptacion_online',
                      consentNote:
                        tok.decisionNote || 'Aceptación online verificada mediante enlace único.',
                      validationStatus: 'registrada',
                      externalReference: `token:${tok.tokenId.slice(0, 12)}`,
                    },
                    {},
                    adminEmail,
                  );
                  await markApprovalSynced(tok.tokenId);
                  onTokenCreated();
                  onUpdated(
                    nextExpectedStatus === 'firmado_total'
                      ? `Firma online sincronizada: ${contract.contractNumber} firmado totalmente.`
                      : `Firma online sincronizada: ${contract.contractNumber} firmado parcialmente (falta la otra parte).`,
                  );
                } catch (e) {
                  setError(formatActionError(e, 'No se pudo sincronizar la firma online.'));
                }
              }}
              onNotify={onNotify}
            />
          )}

          {/* Branded Document Header + Rendered text */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-[#14263D]">
                Texto del documento{' '}
                {isImmutable
                  ? '(solo lectura — bloqueado)'
                  : '(editable en preparación/revisión)'}
              </label>
            </div>
            <div className="overflow-hidden border border-[#14263D]/15 bg-white">
              <div className="flex items-center justify-between gap-3 border-b-2 border-[#C69A57] bg-[#14263D] px-4 py-3 text-white">
                <div className="flex items-center gap-3">
                  <img
                    src={CONTRACT_LOGO_URL}
                    alt={siteConfig.brandName}
                    className="h-10 w-auto shrink-0 object-contain"
                  />
                  <div>
                    <p className="text-xs font-bold tracking-wide">
                      {siteConfig.brandName.toUpperCase()}
                    </p>
                    <p className="text-[10px] uppercase tracking-wide text-white/75">
                      {CONTRACT_TYPE_LABELS[contract.type]}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold text-white/90">
                  {contract.contractNumber}
                </span>
              </div>
              {isImmutable ? (
                <div className="max-h-96 overflow-y-auto bg-[#F5F6F7] p-4">
                  <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[#222222]">
                    {contract.renderedContent}
                  </pre>
                </div>
              ) : (
                <textarea
                  rows={12}
                  value={editedContent}
                  onChange={(e) => setEditedContent(e.target.value)}
                  className="w-full resize-y border-0 bg-white px-4 py-3 font-mono text-[11px] leading-relaxed text-[#14263D] focus:outline-none"
                />
              )}
            </div>
          </section>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#14263D]">
              Notas internas
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputClass} resize-y`}
            />
          </div>

          {/* Audit log */}
          <section className="border border-[#14263D]/12 bg-[#F5F6F7]">
            <button
              type="button"
              onClick={() => setShowAudit((v) => !v)}
              className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-xs font-bold text-[#14263D]"
            >
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[#5a6470]" />
                Historial de auditoría ({auditEntries.length})
              </span>
              <span className="text-[11px] font-normal text-[#5a6470]">
                {showAudit ? 'Ocultar' : 'Mostrar'}
              </span>
            </button>
            {showAudit && (
              <ul className="divide-y divide-[#14263D]/10 border-t border-[#14263D]/10 bg-white px-4 py-2 text-[11px]">
                {[...auditEntries].reverse().map((a) => (
                  <li key={a.id} className="py-2">
                    <span className="font-mono text-[10px] text-[#5a6470]">
                      {a.at.slice(0, 16).replace('T', ' ')}
                    </span>{' '}
                    · <strong className="text-[#14263D]">{a.action}</strong> ({a.by})
                    {a.detail && <p className="text-[#5a6470]">{a.detail}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Delete (2-step inline) */}
          <div className="border-t border-[#14263D]/10 pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#9b1c1c] hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar expediente
              </button>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border border-[#9b1c1c]/30 bg-[#fef2f2] p-3 text-xs">
                <span className="font-semibold text-[#9b1c1c]">
                  ¿Eliminar {contract.contractNumber} permanentemente?
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="cursor-pointer border border-[#14263D]/20 bg-white px-3 py-1 font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete()}
                    className="cursor-pointer bg-[#9b1c1c] px-3 py-1 font-semibold text-white"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#14263D]/12 bg-[#F5F6F7] px-6 py-3.5">
          <div className="text-xs">
            {error && <span className="font-semibold text-[#9b1c1c]">{error}</span>}
            {!error && feedback && <span className="font-semibold text-[#15803d]">{feedback}</span>}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer border border-[#14263D]/20 bg-white px-4 py-2 text-xs font-semibold text-[#14263D]"
            >
              Cerrar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveMetadata()}
              className="inline-flex cursor-pointer items-center gap-1.5 bg-[#14263D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Guardar cambios
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
