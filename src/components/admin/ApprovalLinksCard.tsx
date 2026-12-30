import { AlertTriangle, CheckCircle2, Copy, ExternalLink, Link2, Loader2, Mail, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  APPROVAL_KIND_LABELS,
  APPROVAL_STATUS_LABELS,
  APPROVAL_STATUS_STYLES,
  type ApprovalKind,
  type ApprovalTokenRecord,
  buildApprovalUrl,
  createApprovalToken,
} from '../../services/approvalsStore';
import { type AdminOperationalSettings, renderMessageTemplate } from '../../services/adminSettingsStore';
import { buildMailtoHref, sendAdminEmail } from '../../utils/adminEmailClient';
import { useSiteConfig } from '../SiteConfigProvider';

export interface ApprovalRecipientPreset {
  id: string;
  label: string;
  name: string;
  email?: string;
}

interface ApprovalLinksCardProps {
  leadId?: string;
  leadReference?: string;
  contractId?: string;
  contractNumber?: string;
  collaboratorId?: string;
  collaboratorName?: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPresets?: ApprovalRecipientPreset[];
  defaultTitle: string;
  defaultSummary: string;
  defaultAmountExVat?: number;
  contentHash?: string;
  docVersion?: string;
  existingTokens: ApprovalTokenRecord[];
  settings: AdminOperationalSettings;
  adminEmail: string;
  allowedKinds: ApprovalKind[];
  onTokenCreated: () => void;
  onSyncApproved?: (token: ApprovalTokenRecord) => void;
  onNotify: (msg: string) => void;
}

interface EmailFallbackState {
  tokenId: string;
  to: string;
  subject: string;
  text: string;
  mailtoHref: string;
  reason: string;
}

export function ApprovalLinksCard({
  leadId,
  leadReference,
  contractId,
  contractNumber,
  collaboratorId,
  collaboratorName,
  recipientName,
  recipientEmail,
  recipientPresets,
  defaultTitle,
  defaultSummary,
  defaultAmountExVat,
  contentHash,
  docVersion,
  existingTokens,
  settings,
  adminEmail,
  allowedKinds,
  onTokenCreated,
  onSyncApproved,
  onNotify,
}: ApprovalLinksCardProps) {
  const { config } = useSiteConfig();
  const [kind, setKind] = useState<ApprovalKind>(allowedKinds[0] || 'ampliacion');
  const [targetName, setTargetName] = useState(recipientName || '');
  const [targetEmail, setTargetEmail] = useState(recipientEmail || '');
  const [creating, setCreating] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [lastUrl, setLastUrl] = useState<string | null>(null);
  const [inlineMsg, setInlineMsg] = useState<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  const [emailFallback, setEmailFallback] = useState<EmailFallbackState | null>(null);

  const isPrivatePreviewHost = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return /^ais-dev-/i.test(window.location.hostname);
  }, []);

  useEffect(() => {
    setTargetName(recipientName || '');
    setTargetEmail(recipientEmail || '');
    setInlineMsg(null);
    setEmailFallback(null);
  }, [contractId, leadId, recipientName, recipientEmail]);

  const handleCreate = async () => {
    setCreating(true);
    setInlineMsg(null);
    setEmailFallback(null);
    try {
      const isSurvey = kind === 'encuesta';
      const safeSummary = (defaultSummary || '').trim();
      const created = await createApprovalToken({
        kind,
        leadId,
        leadReference,
        contractId,
        contractNumber,
        collaboratorId,
        collaboratorName,
        title: isSurvey
          ? `Encuesta de satisfacción · ${leadReference || defaultTitle}`
          : defaultTitle,
        summaryText: isSurvey
          ? `Cuéntanos brevemente tu experiencia con la reforma ${leadReference || ''} coordinada por ${config.brandName}.`
          : safeSummary.length >= 2
            ? safeSummary
            : defaultTitle,
        recipientName: targetName.trim() || recipientName || 'Destinatario',
        recipientEmail: targetEmail.trim() || undefined,
        amountExVat: !isSurvey ? defaultAmountExVat : undefined,
        vatRate: config.commissionConfig?.defaultVatRate ?? 21,
        contentHash,
        docVersion,
        expiresInDays: isSurvey ? 30 : 14,
        publicBaseUrl: settings.publicBaseUrl,
        createdBy: adminEmail || 'admin',
      });
      setLastUrl(created.url);
      await navigator.clipboard?.writeText(created.url).catch(() => {});
      const msg = 'Enlace seguro creado y copiado al portapapeles.';
      setInlineMsg({ kind: 'ok', text: msg });
      onNotify(msg);
      onTokenCreated();
    } catch {
      const msg = 'No se pudo crear el enlace online.';
      setInlineMsg({ kind: 'error', text: msg });
      onNotify(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleSendTokenEmail = async (t: ApprovalTokenRecord) => {
    setInlineMsg(null);
    setEmailFallback(null);
    const to = (targetEmail || t.recipientEmail || recipientEmail || '').trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      const msg = 'Indica un correo electrónico válido en el campo superior antes de enviar.';
      setInlineMsg({ kind: 'error', text: msg });
      onNotify(msg);
      return;
    }
    setSendingId(t.id);
    const url = buildApprovalUrl(t.tokenId, settings.publicBaseUrl);
    const isSurvey = t.kind === 'encuesta';
    const subject = renderMessageTemplate(
      isSurvey ? settings.emailTemplates.surveySubject : settings.emailTemplates.approvalSubject,
      {
        titulo: t.title,
        ref: t.leadReference || t.contractNumber || '—',
        marca: config.brandName,
      },
    );
    const text = renderMessageTemplate(
      isSurvey ? settings.emailTemplates.surveyBody : settings.emailTemplates.approvalBody,
      {
        nombre: targetName.trim() || t.recipientName,
        titulo: t.title,
        ref: t.leadReference || t.contractNumber || '—',
        servicio: defaultTitle,
        enlace: url,
        caducidad: t.expiresAtIso,
        marca: config.brandName,
      },
    );
    try {
      const res = await sendAdminEmail({
        to,
        subject,
        text,
        senderName: config.brandName,
      });
      if (res.sent) {
        const msg = `Enlace enviado por email a ${to}.`;
        setInlineMsg({ kind: 'ok', text: msg });
        onNotify(msg);
      } else {
        setEmailFallback({
          tokenId: t.id,
          to,
          subject,
          text,
          mailtoHref: buildMailtoHref(to, subject, text),
          reason: res.message,
        });
        setInlineMsg({
          kind: 'warn',
          text: `${res.message} Usa «Abrir en mi correo» o copia el texto.`,
        });
        onNotify(res.message);
      }
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-3 border border-[#005AA7]/25 bg-[#eef5fb]/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-[#14263D]">
          <Link2 className="h-3.5 w-3.5 text-[#005AA7]" />
          Aprobación, firma o encuesta online
        </p>
        <div className="flex items-center gap-1.5">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as ApprovalKind)}
            className="border border-[#14263D]/20 bg-white px-2 py-1 text-[11px]"
          >
            {allowedKinds.map((k) => (
              <option key={k} value={k}>
                {APPROVAL_KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreate()}
            className="inline-flex cursor-pointer items-center gap-1 bg-[#005AA7] px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Link2 className="h-3 w-3" />}
            Crear enlace
          </button>
        </div>
      </div>

      {isPrivatePreviewHost && (
        <div className="flex items-start gap-2 border border-[#C69A57]/55 bg-[#faf7f1] px-2.5 py-2 text-[11px] text-[#5a4218]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a6328]" />
          <span>
            <strong>Aviso importante sobre el acceso sin Google:</strong> estás abriendo el panel
            desde la vista previa privada de desarrollo (<code>ais-dev-</code>), que exige cuenta
            de Google para entrar. El enlace público <code>/aprobar</code>{' '}
            <strong>no pide cuenta de Google</strong> cuando la web está publicada en su dominio
            público (los clientes con Hotmail, Outlook, Yahoo o correo corporativo pueden firmar
            directamente).
          </span>
        </div>
      )}

      {recipientPresets && recipientPresets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-[#5a6470]">Destinatario:</span>
          {recipientPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setTargetName(preset.name);
                setTargetEmail(preset.email || '');
              }}
              className={`cursor-pointer border px-2 py-0.5 text-[10px] font-semibold ${
                targetName === preset.name && targetEmail === (preset.email || '')
                  ? 'border-[#005AA7] bg-[#005AA7] text-white'
                  : 'border-[#14263D]/20 bg-white text-[#14263D] hover:bg-[#F5F6F7]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="text"
          value={targetName}
          onChange={(e) => setTargetName(e.target.value)}
          placeholder="Nombre del destinatario"
          className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] text-[#14263D] focus:border-[#005AA7] focus:outline-none"
        />
        <input
          type="email"
          value={targetEmail}
          onChange={(e) => setTargetEmail(e.target.value)}
          placeholder="Correo del destinatario"
          className="border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] text-[#14263D] focus:border-[#005AA7] focus:outline-none"
        />
      </div>

      {inlineMsg && (
        <div
          className={`border px-2.5 py-2 text-[11px] font-semibold ${
            inlineMsg.kind === 'ok'
              ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
              : inlineMsg.kind === 'error'
                ? 'border-[#9b1c1c]/30 bg-[#fef2f2] text-[#9b1c1c]'
                : 'border-[#C69A57]/55 bg-[#faf7f1] text-[#6b4a13]'
          }`}
        >
          {inlineMsg.text}
        </div>
      )}

      {emailFallback && (
        <div className="flex flex-wrap items-center gap-2 border border-[#005AA7]/25 bg-white px-2.5 py-2 text-[11px]">
          <span className="text-[#333333]">
            Alternativa para enviar a <strong>{emailFallback.to}</strong>:
          </span>
          <a
            href={emailFallback.mailtoHref}
            className="inline-flex items-center gap-1 bg-[#005AA7] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#00488a]"
          >
            <ExternalLink className="h-3 w-3" />
            Abrir en mi correo
          </a>
          <button
            type="button"
            onClick={() => {
              const full = `Para: ${emailFallback.to}\nAsunto: ${emailFallback.subject}\n\n${emailFallback.text}`;
              void navigator.clipboard?.writeText(full).catch(() => {});
              setInlineMsg({ kind: 'ok', text: 'Correo y enlace copiados al portapapeles.' });
              onNotify('Correo y enlace copiados.');
            }}
            className="inline-flex cursor-pointer items-center gap-1 border border-[#14263D]/20 bg-[#F5F6F7] px-2.5 py-1 text-[10px] font-semibold text-[#14263D] hover:bg-[#e8edf2]"
          >
            <Copy className="h-3 w-3" />
            Copiar texto
          </button>
        </div>
      )}

      {lastUrl && (
        <div className="flex items-center gap-2 border border-[#15803d]/30 bg-white px-2.5 py-1.5 text-[11px]">
          <span className="flex-1 truncate font-mono text-[#14263D]">{lastUrl}</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(lastUrl);
              setInlineMsg({ kind: 'ok', text: 'Enlace copiado al portapapeles.' });
              onNotify('Enlace copiado.');
            }}
            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#005AA7]"
          >
            <Copy className="h-3 w-3" /> Copiar
          </button>
        </div>
      )}

      {existingTokens.length > 0 && (
        <div className="space-y-1.5">
          {existingTokens.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 border border-[#14263D]/10 bg-white px-2.5 py-2 text-[11px]"
            >
              <div>
                <span className="font-semibold text-[#14263D]">{APPROVAL_KIND_LABELS[t.kind]}</span>
                <span className="ml-1.5 text-[#5a6470]">· vence {t.expiresAtIso}</span>
                {typeof t.rating === 'number' && (
                  <span className="ml-1.5 inline-flex items-center gap-0.5 font-bold text-[#8a6328]">
                    <Star className="h-3 w-3 fill-[#C69A57] text-[#C69A57]" /> {t.rating}/5
                  </span>
                )}
                <span className={`ml-2 border px-1.5 py-0.5 text-[10px] font-semibold ${APPROVAL_STATUS_STYLES[t.status]}`}>
                  {APPROVAL_STATUS_LABELS[t.status]}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      buildApprovalUrl(t.tokenId, settings.publicBaseUrl),
                    );
                    setInlineMsg({ kind: 'ok', text: 'Enlace copiado al portapapeles.' });
                    onNotify('Enlace copiado.');
                  }}
                  className="cursor-pointer border border-[#14263D]/20 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-[#F5F6F7]"
                >
                  Copiar
                </button>
                <button
                  type="button"
                  disabled={sendingId === t.id}
                  onClick={() => void handleSendTokenEmail(t)}
                  className="inline-flex cursor-pointer items-center gap-1 border border-[#005AA7]/30 px-1.5 py-0.5 text-[10px] font-semibold text-[#005AA7] hover:bg-[#eef5fb] disabled:opacity-60"
                >
                  {sendingId === t.id ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                  ) : (
                    <Mail className="h-2.5 w-2.5" />
                  )}
                  Email
                </button>
                {t.status === 'aprobado' && !t.syncedToRecord && onSyncApproved && (
                  <button
                    type="button"
                    onClick={() => onSyncApproved(t)}
                    className="inline-flex cursor-pointer items-center gap-0.5 bg-[#15803d] px-1.5 py-0.5 text-[10px] font-semibold text-white"
                  >
                    <CheckCircle2 className="h-2.5 w-2.5" /> Sincronizar
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
