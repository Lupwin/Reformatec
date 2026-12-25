import { getEmailConfigStatus } from '../server/leadService.js';

interface VercelRequestLike {
  method?: string;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
}

/**
 * Diagnóstico público sin secretos para comprobar en Vercel si las variables
 * de correo (GMAIL_APP_PASSWORD / RESEND_API_KEY / SMTP_*) están configuradas.
 */
export default function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const emailStatus = getEmailConfigStatus();
  res.status(200).json({
    emailConfigured: emailStatus.configured,
    emailProvider: emailStatus.provider,
    missingEmailVars: emailStatus.missingVars,
    gmailDiagnostics: emailStatus.gmailDiagnostics,
    lastDiagnostic: emailStatus.lastDiagnostic,
  });
}
