import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  adminEmailSchema,
  checkAdminMailRateLimit,
  deliverAdminEmail,
  verifyFirebaseAdminCaller,
} from './server/adminEmailService.js';
import {
  collaboratorSchema,
  deliverCollaboratorEmail,
} from './server/collaboratorService.js';
import {
  checkRateLimit,
  deliverLeadEmail,
  getEmailConfigStatus,
  getPublicConfigStatus,
  leadSchema,
  verifyEmailTransport,
} from './server/leadService.js';
import { injectSeoMeta } from './src/config/seoRoutes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers compatible with embedded preview iframe
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const cleanPath = (req.path || '/').toLowerCase();
    if (
      cleanPath === '/admin' ||
      cleanPath.startsWith('/admin/') ||
      cleanPath === '/aprobar' ||
      cleanPath.startsWith('/aprobar/') ||
      cleanPath === '/portal' ||
      cleanPath.startsWith('/portal/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    next();
  });

  // Public integration readiness endpoint; detailed diagnostics require an authenticated admin token
  app.get('/api/config-status', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.json(getPublicConfigStatus());
      return;
    }
    const authCheck = await verifyFirebaseAdminCaller(authHeader);
    if (!authCheck.ok) {
      res.json(getPublicConfigStatus());
      return;
    }
    const emailStatus = getEmailConfigStatus();
    res.json({
      emailConfigured: emailStatus.configured,
      emailProvider: emailStatus.provider,
      missingEmailVars: emailStatus.missingVars,
      gmailDiagnostics: emailStatus.gmailDiagnostics,
      lastDiagnostic: emailStatus.lastDiagnostic,
    });
  });

  // Lead submission endpoint (higher body limit ONLY here for up to 3 optional photo/PDF attachments)
  app.post('/api/leads', express.json({ limit: '14mb' }), async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';

    if (!(await checkRateLimit(clientIp))) {
      res.status(429).json({
        sent: false,
        code: 'RATE_LIMITED',
        message:
          'Has realizado varias solicitudes en poco tiempo. Espera unos minutos antes de volver a intentarlo.',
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

    const lead = parsed.data;

    // Honeypot check: silently reject automated bots without revealing the trap
    if (lead.website_url && lead.website_url.trim().length > 0) {
      res.status(400).json({
        sent: false,
        code: 'SPAM_REJECTED',
        message: 'No se pudo procesar la solicitud. Inténtalo de nuevo.',
      });
      return;
    }

    // Minimal fill-time heuristic to deter instant bot submissions
    if (typeof lead.startedAt === 'number' && Date.now() - lead.startedAt < 1200) {
      res.status(400).json({
        sent: false,
        code: 'SPAM_REJECTED',
        message: 'Por favor, revisa tu solicitud e inténtalo de nuevo.',
      });
      return;
    }

    const result = await deliverLeadEmail(lead);
    if (!result.sent) {
      const statusCode = result.errorCode === 'EMAIL_NOT_CONFIGURED' ? 503 : 502;
      res.status(statusCode).json({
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
  });

  // Collaborating company intake endpoint (tight 32kb limit)
  app.post('/api/collaborators', express.json({ limit: '32kb' }), async (req: Request, res: Response) => {
    const clientIp =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      'unknown';

    if (!(await checkRateLimit(`collab:${clientIp}`))) {
      res.status(429).json({
        sent: false,
        message: 'Has realizado varias solicitudes en poco tiempo. Espera unos minutos.',
      });
      return;
    }

    const parsed = collaboratorSchema.safeParse(req.body);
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
        message: 'Revisa los campos marcados antes de enviar.',
        fieldErrors,
      });
      return;
    }

    if (parsed.data.website_url && parsed.data.website_url.trim().length > 0) {
      res.status(400).json({
        sent: false,
        message: 'No se pudo procesar la solicitud.',
      });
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
  });

  // Authenticated administrative email endpoint (invoices PDF, approval links, reminders)
  app.post('/api/admin/send-email', express.json({ limit: '5mb' }), async (req: Request, res: Response) => {
    const authCheck = await verifyFirebaseAdminCaller(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ sent: false, code: 'UNAUTHORIZED', message: authCheck.message });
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

    const parsed = adminEmailSchema.safeParse(req.body);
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
  });

  // Default tight JSON parser for any future routes
  app.use(express.json({ limit: '32kb' }));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distCandidates = [
      path.resolve(__dirname, '..', 'dist'),
      path.resolve(__dirname, 'dist'),
      path.resolve(process.cwd(), 'dist'),
    ];
    const distDir = distCandidates.find((dir) => fs.existsSync(path.resolve(dir, 'index.html')));
    if (distDir) {
      const indexPath = path.resolve(distDir, 'index.html');
      const baseIndexHtml = fs.readFileSync(indexPath, 'utf-8');
      app.use(express.static(distDir, { index: false }));
      app.get('*', (req, res) => {
        const html = injectSeoMeta(baseIndexHtml, req.path);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Reformatec server listening on port ${PORT}`);
    verifyEmailTransport().catch(() => {
      // Safe summary already logged inside verifyEmailTransport
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
