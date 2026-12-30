import { auth } from '../lib/firebase';

export interface SendAdminEmailParams {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  senderName?: string;
  pdfFilename?: string;
  pdfBase64?: string;
}

export interface SendAdminEmailResult {
  sent: boolean;
  code?: string;
  message: string;
}

export async function sendAdminEmail(params: SendAdminEmailParams): Promise<SendAdminEmailResult> {
  try {
    const user = auth.currentUser;
    if (!user) {
      return {
        sent: false,
        code: 'UNAUTHENTICATED',
        message: 'Debes iniciar sesión para enviar correos.',
      };
    }
    const idToken = await user.getIdToken();
    const res = await fetch('/api/admin/send-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json()) as { sent?: boolean; code?: string; message?: string };
    return {
      sent: Boolean(data.sent),
      code: data.code,
      message:
        data.message ||
        (data.sent ? 'Correo enviado correctamente.' : 'No se pudo enviar el correo.'),
    };
  } catch {
    return {
      sent: false,
      code: 'NETWORK_ERROR',
      message: 'No se pudo conectar con el servidor de correo.',
    };
  }
}

export function buildMailtoHref(to: string, subject: string, body: string): string {
  const cleanTo = encodeURIComponent(to.trim());
  const cleanSub = encodeURIComponent(subject);
  const cleanBody = encodeURIComponent(body);
  return `mailto:${cleanTo}?subject=${cleanSub}&body=${cleanBody}`;
}
