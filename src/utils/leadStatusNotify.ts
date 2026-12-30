import { resolvePublicBaseUrl } from '../services/adminSettingsStore';
import { type LeadStatus } from '../services/leadsStore';

export const PUBLIC_PHASE_COPY: Record<LeadStatus, { title: string; message: string }> = {
  nuevo: {
    title: 'Solicitud recibida',
    message:
      'Hemos recibido tu solicitud correctamente y la estamos revisando para asignarte una empresa colaboradora adecuada.',
  },
  buscando_colaborador: {
    title: 'En búsqueda y valoración',
    message:
      'Estamos seleccionando y coordinando con una empresa colaboradora especializada para valorar tu reforma.',
  },
  presupuestado: {
    title: 'Presupuesto disponible',
    message:
      'Ya tienes un presupuesto listo para revisar. Si necesitas aclaraciones o ajustes, respóndenos por este medio.',
  },
  cerrado: {
    title: 'Expediente cerrado',
    message:
      'Este expediente ha finalizado o quedado cerrado según lo hablado. Si deseas retomar otra reforma, estamos a tu disposición.',
  },
};

export function buildClientStatusTrackingUrl(
  referenceId: string,
  publicBaseUrl?: string | null,
): string {
  const base = resolvePublicBaseUrl(publicBaseUrl);
  return `${base}/estado?ref=${encodeURIComponent(referenceId)}`;
}

export function buildLeadStatusNotification(opts: {
  brandName: string;
  clientName: string;
  referenceId: string;
  serviceType: string;
  status: LeadStatus;
  publicBaseUrl?: string | null;
}): { subject: string; body: string; trackingUrl: string } {
  const copy = PUBLIC_PHASE_COPY[opts.status] || PUBLIC_PHASE_COPY.nuevo;
  const trackingUrl = buildClientStatusTrackingUrl(opts.referenceId, opts.publicBaseUrl);
  const subject = `Actualización de tu solicitud ${opts.referenceId} · ${copy.title}`;
  const body = [
    `Hola ${opts.clientName || 'cliente'},`,
    '',
    `Te informamos de una actualización en tu proyecto de ${opts.serviceType} (${opts.referenceId}):`,
    `Estado actual: ${copy.title}.`,
    '',
    copy.message,
    '',
    `Puedes consultar el estado actualizado aquí:\n${trackingUrl}`,
    '',
    `Un saludo,\n${opts.brandName}`,
  ].join('\n');
  return { subject, body, trackingUrl };
}
