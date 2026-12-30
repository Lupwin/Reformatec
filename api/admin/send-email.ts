import {
  adminEmailSchema,
  checkAdminMailRateLimit,
  deliverAdminEmail,
  verifyFirebaseAdminCaller,
} from '../../server/adminEmailService.js';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
}

function parseRequestBody(body: unknown): unknown {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
}

/**
 * Función serverless de Vercel para envío autenticado de correos administrativos
 * (facturas PDF, enlaces de aprobación y recordatorios).
 */
export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, code: 'METHOD_NOT_ALLOWED', message: 'Método no permitido.' });
    return;
  }

  try {
    const rawAuth = req.headers?.authorization;
    const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
    const authCheck = await verifyFirebaseAdminCaller(authHeader);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({
        sent: false,
        code: 'UNAUTHORIZED',
        message: authCheck.message,
      });
      return;
    }

    if (!(await checkAdminMailRateLimit(authCheck.caller.uid))) {
      res.status(429).json({
        sent: false,
        code: 'RATE_LIMITED',
        message: 'Has enviado muchos correos en pocos minutos. Espera un momento antes de reintentar.',
      });
      return;
    }

    const parsed = adminEmailSchema.safeParse(parseRequestBody(req.body));
    if (!parsed.success) {
      res.status(400).json({
        sent: false,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Revisa los datos del correo.',
      });
      return;
    }

    const result = await deliverAdminEmail(parsed.data);
    const statusCode = result.sent
      ? 200
      : result.code === 'EMAIL_NOT_CONFIGURED'
        ? 503
        : result.code === 'INVALID_PDF' || result.code === 'PDF_TOO_LARGE'
          ? 400
          : 502;
    res.status(statusCode).json(result);
  } catch (err) {
    console.error(
      '[api/admin/send-email] Unexpected error:',
      err instanceof Error ? err.message : String(err),
    );
    res.status(500).json({
      sent: false,
      code: 'INTERNAL_ERROR',
      message: 'No se pudo enviar el correo desde el servidor. Inténtalo de nuevo.',
    });
  }
}
