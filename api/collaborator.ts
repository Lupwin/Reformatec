import {
  collaboratorSchema,
  deliverCollaboratorEmail,
} from '../server/collaboratorService.ts';
import { checkRateLimit } from '../server/leadService.ts';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, message: 'Método no permitido.' });
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (typeof forwarded === 'string'
      ? forwarded.split(',')[0]?.trim()
      : Array.isArray(forwarded)
        ? forwarded[0]
        : undefined) || 'unknown';

  if (!checkRateLimit(`collab:${ip}`)) {
    res.status(429).json({
      sent: false,
      message: 'Has realizado varias solicitudes en poco tiempo. Espera unos minutos.',
    });
    return;
  }

  const parsed = collaboratorSchema.safeParse(req.body);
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
}
