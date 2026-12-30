import { verifyFirebaseAdminCaller } from '../server/adminEmailService.js';
import { getEmailConfigStatus, getPublicConfigStatus } from '../server/leadService.js';

interface VercelRequestLike {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
}

/**
 * Comprobación pública de disponibilidad de correo.
 * Los diagnósticos detallados solo se devuelven a sesiones admin verificadas.
 */
export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const rawAuth = req.headers?.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  if (!authHeader) {
    res.status(200).json(getPublicConfigStatus());
    return;
  }

  const authCheck = await verifyFirebaseAdminCaller(authHeader);
  if (!authCheck.ok) {
    res.status(200).json(getPublicConfigStatus());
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
