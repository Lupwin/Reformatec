import {
  collaboratorSchema,
  deliverCollaboratorEmail,
} from '../server/collaboratorService.js';
import { checkRateLimit } from '../server/leadService.js';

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

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, message: 'Método no permitido.' });
    return;
  }

  try {
    const forwarded = req.headers?.['x-forwarded-for'];
    const ip =
      (typeof forwarded === 'string'
        ? forwarded.split(',')[0]?.trim()
        : Array.isArray(forwarded)
          ? forwarded[0]
          : undefined) || 'unknown';

    if (!(await checkRateLimit(`collab:${ip}`))) {
      res.status(429).json({
        sent: false,
        message: 'Has realizado varias solicitudes en poco tiempo. Espera unos minutos.',
      });
      return;
    }

    const parsed = collaboratorSchema.safeParse(parseRequestBody(req.body));
    if (!parsed.success) {
      res.status(400).json({ sent: false, message: 'Revisa los campos del formulario.' });
      return;
    }

    if (parsed.data.website_url?.trim()) {
      res.status(400).json({ sent: false, message: 'No se pudo procesar la solicitud.' });
      return;
    }

    if (typeof parsed.data.startedAt === 'number' && Date.now() - parsed.data.startedAt < 1200) {
      res.status(400).json({
        sent: false,
        message: 'Por favor, revisa tu solicitud e inténtalo de nuevo.',
      });
      return;
    }

    const result = await deliverCollaboratorEmail(parsed.data);
    res.status(result.sent ? 200 : 502).json(result);
  } catch (err) {
    console.error(
      '[api/collaborator] Unexpected error:',
      err instanceof Error ? err.message : String(err),
    );
    res.status(500).json({
      sent: false,
      message: 'No se pudo procesar la solicitud en el servidor. Inténtalo de nuevo.',
    });
  }
}
