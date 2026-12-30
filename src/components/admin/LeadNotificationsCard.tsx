import { ExternalLink, Loader2, Mail, MessageCircle, Send } from 'lucide-react';
import { useState } from 'react';
import { useSiteConfig } from '../SiteConfigProvider';
import { type LeadRecord } from '../../services/leadsStore';
import { buildMailtoHref, sendAdminEmail } from '../../utils/adminEmailClient';
import { buildLeadStatusNotification } from '../../utils/leadStatusNotify';

interface LeadNotificationsCardProps {
  lead: LeadRecord;
  publicBaseUrl?: string;
  onNotify?: (msg: string) => void;
}

function buildWhatsAppHref(phone: string, text: string): string | null {
  const digits = phone.replace(/\D+/g, '');
  if (digits.length < 9) return null;
  const normalized = digits.length === 9 ? `34${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function LeadNotificationsCard({
  lead,
  publicBaseUrl,
  onNotify,
}: LeadNotificationsCardProps) {
  const { config } = useSiteConfig();
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [fallbackMailto, setFallbackMailto] = useState<string | null>(null);

  const payload = buildLeadStatusNotification({
    brandName: config.brandName,
    clientName: lead.name,
    referenceId: lead.referenceId,
    serviceType: lead.serviceType,
    status: lead.status,
    publicBaseUrl,
  });

  const waHref = buildWhatsAppHref(lead.phone, payload.body);

  const handleSendEmail = async () => {
    setFeedback(null);
    setFallbackMailto(null);
    if (!lead.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email.trim())) {
      setFeedback({ type: 'err', text: 'El expediente no tiene un email de cliente válido.' });
      return;
    }
    setSending(true);
    try {
      const res = await sendAdminEmail({
        to: lead.email.trim(),
        subject: payload.subject,
        text: payload.body,
        senderName: config.brandName,
        replyTo: config.contactEmail || undefined,
      });
      if (res.sent) {
        const msg = `Aviso de estado enviado por email a ${lead.email}.`;
        setFeedback({ type: 'ok', text: msg });
        onNotify?.(msg);
      } else {
        setFallbackMailto(buildMailtoHref(lead.email.trim(), payload.subject, payload.body));
        setFeedback({
          type: 'err',
          text: res.message || 'No se pudo enviar automáticamente. Usa el botón de correo manual.',
        });
      }
    } catch {
      setFallbackMailto(buildMailtoHref(lead.email.trim(), payload.subject, payload.body));
      setFeedback({
        type: 'err',
        text: 'Error de envío automático. Puedes abrir tu cliente de correo manual.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-2.5 border border-[#005AA7]/20 bg-[#f6f9fd] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-[#14263D]">Notificar cambio de estado al cliente</p>
          <p className="text-[11px] text-[#5a6470]">
            Incluye el enlace público de seguimiento{' '}
            <span className="font-mono text-[#005AA7]">/estado?ref={lead.referenceId}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSendEmail()}
            className="inline-flex cursor-pointer items-center gap-1 bg-[#14263D] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1e3756] disabled:opacity-60"
          >
            {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            Email estado
          </button>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 border border-[#15803d]/35 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#15803d] hover:bg-[#f4fbf6]"
            >
              <MessageCircle className="h-3 w-3" />
              WhatsApp
            </a>
          )}
          <a
            href={payload.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 border border-[#14263D]/20 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#14263D] hover:bg-[#F5F6F7]"
          >
            <ExternalLink className="h-3 w-3" />
            Ver enlace
          </a>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border px-2.5 py-1.5 text-[11px] ${
            feedback.type === 'ok'
              ? 'border-[#15803d]/30 bg-[#f4fbf6] text-[#15803d]'
              : 'border-[#C69A57]/45 bg-[#faf4e8] text-[#8a6328]'
          }`}
        >
          <span>{feedback.text}</span>
          {fallbackMailto && (
            <a
              href={fallbackMailto}
              className="inline-flex items-center gap-1 font-bold text-[#005AA7] underline"
            >
              <Mail className="h-3 w-3" />
              Abrir cliente de correo
            </a>
          )}
        </div>
      )}
    </section>
  );
}
