import {
  checkRateLimit,
  deliverLeadEmail,
  leadSchema,
} from '../server/leadService.ts';

interface VercelRequestLike {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (payload: unknown) => void;
}

/**
 * Función serverless lista para desplegar en Vercel (/api/lead).
 * Reutiliza la misma validación y entrega de correo que el servidor Express local.
 */
export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, code: 'METHOD_NOT_ALLOWED', message: 'Método no permitido.' });
    return;
  }

  const forwarded = req.headers?.['x-forwarded-for'];
  const clientIp = Array.isArray(forwarded)
    ? forwarded[0] || 'unknown'
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim() || 'unknown'
      : 'unknown';

  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      sent: false,
      code: 'RATE_LIMITED',
      message: 'Has realizado varias solicitudes en poco tiempo. Espera unos minutos.',
    });
    return;
  }

  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] || 'form');
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    res.status(400).json({
      sent: false,
      code: 'VALIDATION_ERROR',
      message: 'Revisa los campos marcados antes de enviar tu solicitud.',
      fieldErrors,
    });
    return;
  }

  if (parsed.data.website_url && parsed.data.website_url.trim().length > 0) {
    res.status(400).json({
      sent: false,
      code: 'SPAM_REJECTED',
      message: 'No se pudo procesar la solicitud.',
    });
    return;
  }

  if (typeof parsed.data.startedAt === 'number' && Date.now() - parsed.data.startedAt < 1200) {
    res.status(400).json({
      sent: false,
      code: 'SPAM_REJECTED',
      message: 'Por favor, revisa tu solicitud e inténtalo de nuevo.',
    });
    return;
  }

  const result = await deliverLeadEmail(parsed.data);
  if (!result.sent) {
    res.status(result.errorCode === 'EMAIL_NOT_CONFIGURED' ? 503 : 502).json({
      sent: false,
      code: result.errorCode,
      missingVars: result.missingVars,
      message: result.message,
    });
    return;
  }

  res.status(200).json({
    sent: true,
    referenceId: result.referenceId,
    clientConfirmationSent: result.clientConfirmationSent,
    message: result.message,
  });
}
