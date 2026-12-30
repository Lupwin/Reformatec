import crypto from 'crypto';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  createGmailTransporter,
  getClientFromAddress,
  getEmailConfigStatus,
  getGmailUser,
  getPublicContactEmail,
  isNetworkLevelError,
  normalizeGmailAppPassword,
} from './leadService.js';
import { checkDistributedRateLimit } from './rateLimit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAPPED_ADMIN_EMAIL = 'reformatec01.es@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebasePublicConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebasePublicConfig | null = null;
function getFirebaseConfig(): FirebasePublicConfig {
  if (cachedConfig) return cachedConfig;
  const candidates = [
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ];
  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebasePublicConfig;
      cachedConfig = raw;
      return raw;
    }
  }
  throw new Error('Firebase configuration file not found.');
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
async function getGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  if (!forceRefresh && cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    throw new Error('Unable to fetch Google signing certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  cachedCerts = { certs, expiresAt: Date.now() + Math.min(Math.max(ttlMs, 60_000), 6 * 3600_000) };
  return certs;
}

export interface VerifiedCaller {
  uid: string;
  email: string;
  role: string;
}

function base64UrlToBuffer(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseAdminCaller(
  authHeader: string | undefined,
): Promise<{ ok: true; caller: VerifiedCaller } | { ok: false; status: number; message: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, message: 'Sesión no autenticada.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    return { ok: false, status: 401, message: 'Token de sesión inválido.' };
  }

  try {
    const header = JSON.parse(base64UrlToBuffer(parts[0]).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(base64UrlToBuffer(parts[1]).toString('utf-8')) as {
      iss?: string;
      aud?: string;
      exp?: number;
      iat?: number;
      sub?: string;
      user_id?: string;
      email?: string;
      email_verified?: boolean;
    };

    const { projectId, firestoreDatabaseId } = getFirebaseConfig();
    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, message: 'Firma de token no válida.' };
    }
    let certs = await getGoogleCerts(false);
    let cert = certs[header.kid];
    if (!cert) {
      certs = await getGoogleCerts(true);
      cert = certs[header.kid];
    }
    if (!cert) {
      return { ok: false, status: 401, message: 'Certificado de sesión desconocido.' };
    }

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const validSig = verifier.verify(cert, base64UrlToBuffer(parts[2]));
    if (!validSig) {
      return { ok: false, status: 401, message: 'Firma de sesión inválida.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) {
      return { ok: false, status: 401, message: 'Token no válido para este proyecto.' };
    }
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
      return { ok: false, status: 401, message: 'Emisor de token no válido.' };
    }
    if (!payload.exp || payload.exp <= nowSec) {
      return { ok: false, status: 401, message: 'La sesión ha caducado. Vuelve a iniciar sesión.' };
    }
    if (payload.email_verified !== true || !payload.email) {
      return { ok: false, status: 403, message: 'Correo electrónico no verificado.' };
    }

    const uid = String(payload.sub || payload.user_id || '').trim();
    const email = payload.email.trim().toLowerCase();
    if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      return { ok: false, status: 401, message: 'Identificador de usuario no válido.' };
    }

    if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      return { ok: true, caller: { uid, email, role: 'superadmin' } };
    }

    // Check /admins/{uid} via Firestore REST API using caller's own verified ID token (no IAM needed)
    const dbId = encodeURIComponent(firestoreDatabaseId || '(default)');
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId,
    )}/databases/${dbId}/documents/admins/${encodeURIComponent(uid)}`;
    const adminRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!adminRes.ok) {
      return { ok: false, status: 403, message: 'No tienes permisos para enviar correos administrativos.' };
    }
    const adminDoc = (await adminRes.json()) as {
      fields?: {
        role?: { stringValue?: string };
        active?: { booleanValue?: boolean };
      };
    };
    const role = adminDoc.fields?.role?.stringValue || '';
    const active = adminDoc.fields?.active?.booleanValue !== false;
    if (!active || !['superadmin', 'admin', 'gestor', 'facturacion'].includes(role)) {
      return { ok: false, status: 403, message: 'Tu rol actual no permite enviar correos.' };
    }

    return { ok: true, caller: { uid, email, role } };
  } catch {
    return { ok: false, status: 401, message: 'No se pudo verificar la sesión actual.' };
  }
}

export const adminEmailSchema = z.object({
  to: z
    .string()
    .trim()
    .email('Correo destinatario no válido.')
    .max(160)
    .refine((v) => !/[\r\n]/.test(v), 'Correo no válido.'),
  subject: z
    .string()
    .trim()
    .min(2, 'El asunto es obligatorio.')
    .max(180)
    .transform((v) => v.replace(/[\r\n]+/g, ' ').trim()),
  text: z.string().trim().min(5, 'El mensaje está vacío.').max(12000),
  replyTo: z
    .string()
    .trim()
    .email()
    .max(160)
    .optional(),
  senderName: z
    .string()
    .trim()
    .max(80)
    .transform((v) => v.replace(/[\r\n"<>]+/g, ' ').trim())
    .optional(),
  pdfFilename: z
    .string()
    .trim()
    .max(120)
    .transform((name) => name.replace(/[^\w.\-]/g, '_'))
    .optional(),
  pdfBase64: z.string().max(4_000_000).optional(),
});

export type AdminEmailPayload = z.infer<typeof adminEmailSchema>;

// Rate limit per admin uid (max 30 emails / 15 min), Upstash-backed when configured
export async function checkAdminMailRateLimit(key: string): Promise<boolean> {
  return checkDistributedRateLimit({
    namespace: 'admin_mail',
    key,
    maxRequests: 30,
    windowSeconds: 15 * 60,
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildAdminEmailHtml(subject: string, text: string, brand: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 12px;line-height:1.6;color:#2c3643;">${escapeHtml(block).replace(/\n/g, '<br/>')}</p>`)
    .join('');
  return `<!DOCTYPE html><html lang="es"><body style="margin:0;padding:24px;background:#F5F6F7;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d9dfe6;">
    <div style="background:#14263D;padding:20px 24px;border-bottom:3px solid #C69A57;">
      <div style="color:#ffffff;font-size:18px;font-weight:700;letter-spacing:0.4px;">${escapeHtml(brand)}</div>
      <div style="color:#d6e0ec;font-size:12px;margin-top:4px;">${escapeHtml(subject)}</div>
    </div>
    <div style="padding:24px;">${paragraphs}</div>
    <div style="padding:14px 24px;background:#F5F6F7;border-top:1px solid #e2e8f0;font-size:11px;color:#5a6470;">
      Comunicación enviada desde el panel de gestión de ${escapeHtml(brand)}.
    </div>
  </div></body></html>`;
}

export async function deliverAdminEmail(
  payload: AdminEmailPayload,
): Promise<{ sent: boolean; code?: string; message: string }> {
  const status = getEmailConfigStatus();
  if (!status.configured) {
    return {
      sent: false,
      code: 'EMAIL_NOT_CONFIGURED',
      message: 'El envío SMTP no está configurado todavía. Puedes abrir tu cliente de correo o configurar Gmail/Resend/SMTP en las variables de entorno.',
    };
  }

  const brand = payload.senderName || 'Reformatec';
  const publicEmail = getPublicContactEmail();
  const replyTo = payload.replyTo || publicEmail;
  const html = buildAdminEmailHtml(payload.subject, payload.text, brand);

  const hasPdf = Boolean(payload.pdfBase64 && payload.pdfFilename);
  let pdfBuffer: Buffer | undefined;
  if (hasPdf && payload.pdfBase64) {
    const cleanB64 = payload.pdfBase64.replace(/^data:application\/pdf;base64,/, '').trim();
    if (cleanB64.length <= 10 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
      return {
        sent: false,
        code: 'INVALID_PDF',
        message: 'El archivo PDF adjunto no es válido o está corrupto.',
      };
    }
    pdfBuffer = Buffer.from(cleanB64, 'base64');
    if (pdfBuffer.length > 3 * 1024 * 1024) {
      return { sent: false, code: 'PDF_TOO_LARGE', message: 'El PDF adjunto supera el límite de 3 MB.' };
    }
  }

  const filename = payload.pdfFilename?.endsWith('.pdf')
    ? payload.pdfFilename
    : `${payload.pdfFilename || 'documento'}.pdf`;

  try {
    if (status.provider === 'gmail') {
      const user = getGmailUser();
      const { cleaned: pass } = normalizeGmailAppPassword(process.env.GMAIL_APP_PASSWORD || '');
      const from = getClientFromAddress('gmail', user);
      const ports: Array<465 | 587> = [465, 587];
      let lastErr: unknown = null;
      for (let i = 0; i < ports.length; i++) {
        const port = ports[i];
        try {
          const transporter = createGmailTransporter(user, pass, port);
          await transporter.sendMail({
            from,
            to: payload.to,
            replyTo,
            subject: payload.subject,
            text: payload.text,
            html,
            attachments: pdfBuffer
              ? [{ filename, content: pdfBuffer, contentType: 'application/pdf' }]
              : undefined,
          });
          return { sent: true, message: 'Correo enviado correctamente.' };
        } catch (err) {
          lastErr = err;
          if (!isNetworkLevelError(err)) {
            break;
          }
        }
      }
      if (lastErr && isNetworkLevelError(lastErr)) {
        return {
          sent: false,
          code: 'DELIVERY_FAILED',
          message:
            'No se pudo conectar con Gmail SMTP (puertos 465/587). Configura Resend en producción o revisa la red.',
        };
      }
      return {
        sent: false,
        code: 'DELIVERY_FAILED',
        message: 'Gmail rechazó el envío. Verifica GMAIL_USER y la contraseña de aplicación de 16 caracteres.',
      };
    }

    if (status.provider === 'resend') {
      const apiKey = (process.env.RESEND_API_KEY || '').trim();
      const from = getClientFromAddress('resend', publicEmail);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from,
          to: [payload.to],
          reply_to: replyTo,
          subject: payload.subject,
          text: payload.text,
          html,
          attachments: pdfBuffer
            ? [{ filename, content: pdfBuffer.toString('base64') }]
            : undefined,
        }),
      });
      if (!res.ok) {
        return { sent: false, code: 'DELIVERY_FAILED', message: 'El proveedor de correo rechazó el envío.' };
      }
      return { sent: true, message: 'Correo enviado correctamente.' };
    }

    // Generic SMTP
    const host = process.env.SMTP_HOST!.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true' || port === 465;
    const user = process.env.SMTP_USER!.trim();
    const pass = process.env.SMTP_PASS!.trim();
    const from = getClientFromAddress('smtp', user);
    const transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) ? port : 587,
      secure,
      auth: { user, pass },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from,
      to: payload.to,
      replyTo,
      subject: payload.subject,
      text: payload.text,
      html,
      attachments: pdfBuffer
        ? [{ filename, content: pdfBuffer, contentType: 'application/pdf' }]
        : undefined,
    });
    return { sent: true, message: 'Correo enviado correctamente.' };
  } catch {
    return {
      sent: false,
      code: 'DELIVERY_FAILED',
      message: 'No se pudo enviar el correo en este momento. Comprueba la configuración SMTP.',
    };
  }
}
