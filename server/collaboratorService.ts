import nodemailer from 'nodemailer';
import { z } from 'zod';
import {
  EMAIL_LOGO_CID,
  getClientFromAddress,
  getEmailConfigStatus,
  getGmailUser,
  getPublicContactEmail,
  getRecipientEmail,
  loadEmailLogoBuffer,
  normalizeGmailAppPassword,
} from './leadService.js';

const DEFAULT_REFORMATEC_WA = '34614445268';

export const collaboratorSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, 'Indica el nombre de tu empresa o actividad profesional.')
    .max(160, 'El nombre es demasiado largo.'),
  contactName: z
    .string()
    .trim()
    .min(2, 'Indica tu nombre de contacto.')
    .max(120, 'El nombre es demasiado largo.'),
  phone: z
    .string()
    .trim()
    .min(7, 'Introduce un teléfono válido.')
    .max(30, 'El teléfono es demasiado largo.')
    .refine((v) => /^[+\d\s().-]+$/.test(v) && v.replace(/\D/g, '').length >= 9, {
      message: 'Introduce un teléfono válido (mínimo 9 dígitos).',
    }),
  email: z
    .string()
    .trim()
    .email('Introduce un correo electrónico válido.')
    .max(160, 'El correo es demasiado largo.'),
  provinces: z
    .string()
    .trim()
    .min(2, 'Indica en qué provincias o zonas trabajas.')
    .max(200, 'El texto es demasiado largo.'),
  specialties: z
    .string()
    .trim()
    .min(2, 'Indica tus especialidades principales.')
    .max(300, 'El texto es demasiado largo.'),
  message: z
    .string()
    .trim()
    .max(2000, 'El mensaje no puede superar los 2.000 caracteres.')
    .optional()
    .default(''),
  website: z.string().trim().max(200).optional(),
  entityType: z.enum(['autonomo', 'empresa']).optional(),
  monthlyCapacity: z.string().trim().max(60).optional(),
  hasInsurance: z.boolean().optional(),
  source: z.string().trim().max(160).optional(),
  privacyAccepted: z.literal(true, {
    message: 'Debes aceptar la política de privacidad.',
  }),
  website_url: z.string().optional().default(''),
  startedAt: z.number().optional(),
});

export type CollaboratorPayload = z.infer<typeof collaboratorSchema>;

function esc(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildCollaboratorConfirmationEmail(
  data: CollaboratorPayload,
  publicEmail: string,
  hasInlineLogo: boolean,
): { subject: string; text: string; html: string } {
  const firstName = data.contactName.trim().split(' ')[0] || data.contactName.trim();
  const waNum = (process.env.VITE_WHATSAPP_NUMBER || DEFAULT_REFORMATEC_WA).replace(/\D/g, '');
  const waMessage = `Hola Reformatec, acabo de enviar los datos de colaboración de ${data.companyName} (${data.provinces}) y me gustaría ampliar información.`;
  const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(waMessage)}`;

  const subject = `Hemos recibido tu solicitud de colaboración — Reformatec`;
  const preheader = `Gracias ${firstName}. Revisaremos los datos de ${data.companyName} para futuras oportunidades en ${data.provinces}.`;

  const text = [
    `Hola ${firstName},`,
    '',
    '¡Gracias por tu interés en colaborar con Reformatec!',
    `Hemos registrado correctamente los datos de ${data.companyName}.`,
    '',
    'Resumen recibido:',
    `- Empresa: ${data.companyName}`,
    `- Persona de contacto: ${data.contactName}`,
    `- Zonas / provincias: ${data.provinces}`,
    `- Especialidades: ${data.specialties}`,
    '',
    'Próximos pasos:',
    '1. Revisamos la información de tu empresa, zonas y especialidades.',
    '2. Te contactamos si necesitamos confirmar algún detalle sobre disponibilidad o tipo de obra.',
    '3. Cuando surja un proyecto acorde a tu perfil, te enviaremos el resumen para que puedas valorarlo.',
    '',
    'Si quieres ampliar datos o enviarnos ejemplos de trabajos, puedes responder a este correo o escribirnos por WhatsApp.',
    `Escribir por WhatsApp: ${waUrl}`,
    '',
    'Un saludo,',
    'Reformatec · Soluciones para tu Reforma',
    `Instagram: @${(process.env.VITE_INSTAGRAM_HANDLE || 'reformatec.es').replace(/^@/, '').trim()} | ${publicEmail}`,
  ].join('\n');

  const logoMarkup = hasInlineLogo
    ? `<img src="cid:${EMAIL_LOGO_CID}" alt="Reformatec" width="88" height="58" style="display:block;border:0;outline:none;text-decoration:none;width:88px;height:auto;max-width:100%;" />`
    : `<span style="font-size:18px;font-weight:700;color:#005AA7;">Reformatec</span>`;

  const html = `
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light" />
    <title>${esc(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f5f6f7;font-family:Arial,Helvetica,sans-serif;color:#333333;">
    <div style="display:none;font-size:1px;color:#f5f6f7;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
      ${esc(preheader)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f6f7;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e6eb;border-collapse:collapse;">
            <!-- Logo bar protected for dark mode -->
            <tr>
              <td style="background-color:#ffffff;background-image:linear-gradient(#ffffff,#ffffff);padding:16px 26px;border-bottom:1px solid #e5e8ec;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="left" valign="middle">${logoMarkup}</td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;background-color:#14263D;background-image:linear-gradient(#14263D,#14263D);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.4px;padding:6px 10px;">
                        Red de colaboradores
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <!-- Navy header banner -->
            <tr>
              <td style="background-color:#14263D;background-image:linear-gradient(#14263D,#14263D);padding:24px 26px;border-bottom:3px solid #C69A57;">
                <p style="margin:0;font-size:11px;color:#C69A57;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">Solicitud registrada</p>
                <h1 style="margin:6px 0 0;font-size:21px;line-height:1.25;font-weight:700;color:#ffffff;">¡Gracias por querer colaborar con Reformatec!</h1>
              </td>
            </tr>
            <!-- Body -->
            <tr>
              <td style="padding:26px 26px 22px;background-color:#ffffff;">
                <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#14263D;">Hola <strong>${esc(firstName)}</strong>,</p>
                <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#333333;">
                  Hemos recibido correctamente los datos de <strong>${esc(data.companyName)}</strong> para formar parte de nuestra red de empresas y profesionales colaboradores.
                </p>

                <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#14263D;text-transform:uppercase;letter-spacing:0.4px;border-bottom:2px solid #14263D;padding-bottom:6px;">
                  Resumen recibido
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-size:14px;margin-bottom:22px;">
                  <tr>
                    <td style="padding:9px 0;color:#5a6470;width:38%;border-bottom:1px solid #e5e8ec;">Empresa</td>
                    <td style="padding:9px 0;font-weight:700;color:#14263D;border-bottom:1px solid #e5e8ec;">${esc(data.companyName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Contacto</td>
                    <td style="padding:9px 0;color:#333333;border-bottom:1px solid #e5e8ec;">${esc(data.contactName)}</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Zonas / provincias</td>
                    <td style="padding:9px 0;font-weight:700;color:#14263D;border-bottom:1px solid #e5e8ec;">${esc(data.provinces)}</td>
                  </tr>
                  <tr>
                    <td style="padding:9px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Especialidades</td>
                    <td style="padding:9px 0;color:#333333;border-bottom:1px solid #e5e8ec;">${esc(data.specialties)}</td>
                  </tr>
                </table>

                <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#14263D;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #e5e8ec;padding-bottom:6px;">
                  ¿Qué ocurre ahora?
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:22px;font-size:13px;line-height:1.55;color:#333333;">
                  <tr>
                    <td width="24" valign="top" style="padding:4px 0;font-weight:700;color:#C69A57;">1.</td>
                    <td style="padding:4px 0;">Revisamos tus zonas de actuación y especialidades.</td>
                  </tr>
                  <tr>
                    <td width="24" valign="top" style="padding:4px 0;font-weight:700;color:#C69A57;">2.</td>
                    <td style="padding:4px 0;">Si necesitamos confirmar disponibilidad o tipo de proyectos, contactaremos contigo.</td>
                  </tr>
                  <tr>
                    <td width="24" valign="top" style="padding:4px 0;font-weight:700;color:#C69A57;">3.</td>
                    <td style="padding:4px 0;">Cuando recibamos solicitudes que encajen con tu perfil, te enviaremos el resumen para que puedas valorarlas.</td>
                  </tr>
                </table>

                <!-- WhatsApp CTA box (no phone number printed) -->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f6f7;border:1px solid #e2e6eb;border-left:3px solid #15803d;margin-bottom:22px;">
                  <tr>
                    <td style="padding:16px 18px;">
                      <p style="margin:0 0 10px;font-size:13px;line-height:1.55;color:#333333;">
                        ¿Quieres enviarnos referencias de trabajos realizados o ampliar información? Puedes responder a este correo o escribirnos por WhatsApp.
                      </p>
                      <a href="${waUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#15803d;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:10px 18px;">
                        Escribir por WhatsApp
                      </a>
                    </td>
                  </tr>
                </table>

                <p style="margin:0;font-size:13px;line-height:1.6;color:#333333;">
                  Un saludo,<br />
                  <strong style="color:#14263D;">Reformatec · Soluciones para tu Reforma</strong><br />
                  <a href="https://www.instagram.com/${encodeURIComponent((process.env.VITE_INSTAGRAM_HANDLE || 'reformatec.es').replace(/^@/, '').trim())}/" style="color:#005AA7;text-decoration:none;">@${esc((process.env.VITE_INSTAGRAM_HANDLE || 'reformatec.es').replace(/^@/, '').trim())}</a>
                  &nbsp;·&nbsp;
                  <a href="mailto:${esc(publicEmail)}" style="color:#005AA7;text-decoration:none;">${esc(publicEmail)}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color:#f5f6f7;border-top:1px solid #e5e8ec;padding:14px 26px;font-size:11px;line-height:1.5;color:#5a6470;text-align:center;">
                Reformatec es un servicio de intermediación comercial que facilita el contacto entre clientes y empresas colaboradoras del sector de reformas. Si no realizaste esta solicitud, escríbenos a ${esc(publicEmail)}.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `;

  return { subject, text, html };
}

export async function deliverCollaboratorEmail(
  data: CollaboratorPayload,
): Promise<{ sent: boolean; collaboratorConfirmationSent?: boolean; message: string }> {
  const status = getEmailConfigStatus();
  if (!status.configured) {
    return { sent: false, message: 'Correo de notificación no disponible.' };
  }

  const recipient = getRecipientEmail();
  const publicEmail = getPublicContactEmail();
  const subject = `[Colaborador] ${data.companyName} — ${data.provinces}`;
  const entityLabel =
    data.entityType === 'autonomo'
      ? 'Autónomo'
      : data.entityType === 'empresa'
        ? 'Empresa / SL'
        : 'No indicado';
  const insuranceLabel =
    data.hasInsurance === true ? 'Sí, declara alta y seguro RC en vigor' : 'No confirmado';
  const text = [
    'Nueva solicitud de empresa colaboradora en Reformatec',
    '-----------------------------------------------------',
    `Empresa: ${data.companyName}`,
    `Contacto: ${data.contactName}`,
    `Teléfono: ${data.phone}`,
    `Email: ${data.email}`,
    `Zonas / Provincias: ${data.provinces}`,
    `Especialidades: ${data.specialties}`,
    `Tipo de perfil: ${entityLabel}`,
    data.monthlyCapacity ? `Capacidad mensual: ${data.monthlyCapacity}` : '',
    data.website ? `Web / Instagram: ${data.website}` : '',
    `Alta y seguro RC: ${insuranceLabel}`,
    data.source ? `Origen: ${data.source}` : '',
    data.message ? `\nPresentación:\n${data.message}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="background-color:#f5f6f7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#333333;">
      <div style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e6eb;">
        <div style="background-color:#14263D;color:#ffffff;padding:20px 26px;border-bottom:3px solid #C69A57;">
          <p style="margin:0;font-size:11px;color:#C69A57;font-weight:700;text-transform:uppercase;letter-spacing:0.6px;">Reformatec · Red de colaboradores</p>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#ffffff;">${esc(data.companyName)}</h1>
        </div>
        <div style="padding:24px 26px;">
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tr><td style="padding:7px 0;color:#5a6470;width:36%;border-bottom:1px solid #e5e8ec;">Persona de contacto</td><td style="padding:7px 0;font-weight:600;color:#14263D;border-bottom:1px solid #e5e8ec;">${esc(data.contactName)}</td></tr>
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Teléfono</td><td style="padding:7px 0;font-weight:600;color:#005AA7;border-bottom:1px solid #e5e8ec;">${esc(data.phone)}</td></tr>
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Correo</td><td style="padding:7px 0;color:#005AA7;border-bottom:1px solid #e5e8ec;">${esc(data.email)}</td></tr>
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Zonas / provincias</td><td style="padding:7px 0;font-weight:600;color:#14263D;border-bottom:1px solid #e5e8ec;">${esc(data.provinces)}</td></tr>
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Especialidades</td><td style="padding:7px 0;font-weight:600;color:#14263D;border-bottom:1px solid #e5e8ec;">${esc(data.specialties)}</td></tr>
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Tipo de perfil</td><td style="padding:7px 0;color:#333333;border-bottom:1px solid #e5e8ec;">${esc(entityLabel)}</td></tr>
            ${data.monthlyCapacity ? `<tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Capacidad mensual</td><td style="padding:7px 0;color:#333333;border-bottom:1px solid #e5e8ec;">${esc(data.monthlyCapacity)}</td></tr>` : ''}
            ${data.website ? `<tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Web / Instagram</td><td style="padding:7px 0;color:#005AA7;border-bottom:1px solid #e5e8ec;">${esc(data.website)}</td></tr>` : ''}
            <tr><td style="padding:7px 0;color:#5a6470;border-bottom:1px solid #e5e8ec;">Alta y seguro RC</td><td style="padding:7px 0;color:#333333;border-bottom:1px solid #e5e8ec;">${esc(insuranceLabel)}</td></tr>
            ${data.source ? `<tr><td style="padding:7px 0;color:#5a6470;">Origen</td><td style="padding:7px 0;color:#333333;">${esc(data.source)}</td></tr>` : ''}
          </table>
          ${
            data.message
              ? `<div style="margin-top:18px;background:#f7f8fa;border:1px solid #e5e8ec;padding:12px 14px;font-size:13px;line-height:1.55;white-space:pre-wrap;">${esc(data.message)}</div>`
              : ''
          }
          <p style="margin:18px 0 0;font-size:11px;color:#5a6470;">Guardado en la pestaña «Colaboradores» de tu panel privado · Contacto público: ${esc(publicEmail)}</p>
        </div>
      </div>
    </div>
  `;

  try {
    if (status.provider === 'gmail') {
      const user = getGmailUser();
      const { cleaned: pass } = normalizeGmailAppPassword(process.env.GMAIL_APP_PASSWORD || '');
      const adminFrom =
        (process.env.EMAIL_FROM || '').trim() || `"Colaboradores Reformatec" <${user}>`;
      const clientFrom = getClientFromAddress('gmail', user);
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });

      await transporter.sendMail({
        from: adminFrom,
        to: recipient,
        replyTo: data.email,
        subject,
        text,
        html,
      });

      // Automatic branded confirmation email to the collaborating company
      let collaboratorConfirmationSent = false;
      try {
        const logoBuffer = loadEmailLogoBuffer();
        const confirm = buildCollaboratorConfirmationEmail(data, publicEmail, Boolean(logoBuffer));
        await transporter.sendMail({
          from: clientFrom,
          to: data.email,
          replyTo: publicEmail,
          subject: confirm.subject,
          text: confirm.text,
          html: confirm.html,
          attachments: logoBuffer
            ? [
                {
                  filename: 'reformatec-logo.png',
                  content: logoBuffer,
                  contentType: 'image/png',
                  cid: EMAIL_LOGO_CID,
                  contentDisposition: 'inline',
                },
              ]
            : undefined,
        });
        collaboratorConfirmationSent = true;
      } catch {
        console.warn('[collaborator-confirm] WARN could not send confirmation email');
      }

      return { sent: true, collaboratorConfirmationSent, message: 'Aviso enviado correctamente.' };
    }

    if (status.provider === 'resend') {
      const apiKey = process.env.RESEND_API_KEY!.trim();
      const from = (process.env.EMAIL_FROM || '').trim() || `"Reformatec" <onboarding@resend.dev>`;
      const clientFrom = getClientFromAddress('resend', '');
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from,
          to: [recipient],
          reply_to: data.email,
          subject,
          text,
          html,
        }),
      });

      let collaboratorConfirmationSent = false;
      if (res.ok) {
        try {
          const logoBuffer = loadEmailLogoBuffer();
          const confirm = buildCollaboratorConfirmationEmail(data, publicEmail, Boolean(logoBuffer));
          const confirmRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({
              from: clientFrom,
              to: [data.email],
              reply_to: publicEmail,
              subject: confirm.subject,
              text: confirm.text,
              html: confirm.html,
              attachments: logoBuffer
                ? [
                    {
                      filename: 'reformatec-logo.png',
                      content: logoBuffer.toString('base64'),
                      content_type: 'image/png',
                      content_id: EMAIL_LOGO_CID,
                    },
                  ]
                : undefined,
            }),
          });
          collaboratorConfirmationSent = confirmRes.ok;
        } catch {
          console.warn('[collaborator-confirm] WARN resend confirmation failed');
        }
      }

      return {
        sent: res.ok,
        collaboratorConfirmationSent,
        message: res.ok ? 'Aviso enviado.' : 'No se pudo enviar el aviso.',
      };
    }

    const host = process.env.SMTP_HOST!.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true' || port === 465;
    const user = process.env.SMTP_USER!.trim();
    const pass = process.env.SMTP_PASS!.trim();
    const adminFrom = (process.env.EMAIL_FROM || '').trim() || `"Reformatec" <${user}>`;
    const clientFrom = getClientFromAddress('smtp', user);
    const transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
    await transporter.sendMail({
      from: adminFrom,
      to: recipient,
      replyTo: data.email,
      subject,
      text,
      html,
    });

    let collaboratorConfirmationSent = false;
    try {
      const logoBuffer = loadEmailLogoBuffer();
      const confirm = buildCollaboratorConfirmationEmail(data, publicEmail, Boolean(logoBuffer));
      await transporter.sendMail({
        from: clientFrom,
        to: data.email,
        replyTo: publicEmail,
        subject: confirm.subject,
        text: confirm.text,
        html: confirm.html,
        attachments: logoBuffer
          ? [
              {
                filename: 'reformatec-logo.png',
                content: logoBuffer,
                contentType: 'image/png',
                cid: EMAIL_LOGO_CID,
                contentDisposition: 'inline',
              },
            ]
          : undefined,
      });
      collaboratorConfirmationSent = true;
    } catch {
      console.warn('[collaborator-confirm] WARN smtp confirmation failed');
    }

    return { sent: true, collaboratorConfirmationSent, message: 'Aviso enviado correctamente.' };
  } catch {
    console.warn('[collaborator-email] WARN could not send notification email');
    return { sent: false, message: 'No se pudo enviar el aviso por correo.' };
  }
}
