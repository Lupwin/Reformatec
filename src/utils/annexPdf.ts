import { jsPDF } from 'jspdf';
import {
  isQuoteAddonApproved,
  type LeadRecord,
  parseProjectRoles,
  type QuoteAddon,
  sumQuoteAddons,
} from '../services/leadsStore';

function formatEurPlain(n: number): string {
  return `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function downloadProjectAnnexPdf(opts: {
  lead: LeadRecord;
  addons: QuoteAddon[];
  originalQuote: number;
  fixedFee: number;
  variablePercent: number;
  brandName: string;
  propertyLabel?: string;
}): void {
  const { lead, addons, originalQuote, fixedFee, variablePercent, brandName, propertyLabel } = opts;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Top banner (Navy #14263D + Gold accent #C69A57)
  doc.setFillColor(20, 38, 61);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(198, 154, 87);
  doc.rect(0, 26, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(brandName.toUpperCase(), margin, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('ANEXO DE AMPLIACIÓN / MODIFICACIÓN DE PRESUPUESTO', margin, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(lead.referenceId, pageWidth - margin, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const todayStr = new Intl.DateTimeFormat('es-ES').format(new Date());
  doc.text(`Emitido: ${todayStr}`, pageWidth - margin, 19, { align: 'right' });

  y = 35;
  doc.setTextColor(20, 38, 61);

  // Project metadata box
  doc.setFillColor(245, 246, 247);
  doc.setDrawColor(210, 216, 224);
  doc.rect(margin, y, contentWidth, 30, 'FD');

  const roles = parseProjectRoles(lead.projectRolesJson);
  doc.setFontSize(8.5);
  const leftLines = [
    `Cliente / Cuenta: ${lead.name}`,
    `Proyecto: ${lead.serviceType} · ${lead.location}`,
    `Inmueble: ${propertyLabel || lead.propertyLabel || lead.location}`,
    `Fecha presupuesto inicial: ${lead.acceptedQuoteDate || 'Sin fecha indicada'}`,
  ];
  const rightLines = [
    `Colaborador: ${lead.collaboratorName || 'Pendiente de asignar'}`,
    `Autoriza ampliaciones: ${roles.extensionApprover || lead.name}`,
    `Propietario inmueble: ${roles.propertyOwner || lead.name}`,
    `Facturación comisión: ${roles.commissionInvoicedTo || lead.collaboratorName || 'Colaborador'}`,
  ];
  doc.setFont('helvetica', 'normal');
  leftLines.forEach((line, idx) => {
    doc.text(doc.splitTextToSize(line, contentWidth / 2 - 4)[0] || line, margin + 4, y + 7 + idx * 6);
  });
  rightLines.forEach((line, idx) => {
    doc.text(
      doc.splitTextToSize(line, contentWidth / 2 - 4)[0] || line,
      margin + contentWidth / 2 + 2,
      y + 7 + idx * 6,
    );
  });

  y += 38;

  // Approved vs pending split
  const approved = addons.filter(isQuoteAddonApproved);
  const pending = addons.filter((a) => a.status === 'solicitada');
  const approvedTotal = sumQuoteAddons(addons);
  const newTotal = Math.round((originalQuote + approvedTotal) * 100) / 100;

  // Summary cards
  const cardW = (contentWidth - 6) / 3;
  const drawSummaryCard = (x: number, title: string, value: string, sub: string, highlight = false) => {
    doc.setFillColor(highlight ? 250 : 255, highlight ? 247 : 255, highlight ? 241 : 255);
    doc.setDrawColor(highlight ? 198 : 20, highlight ? 154 : 38, highlight ? 87 : 61);
    doc.rect(x, y, cardW, 20, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(90, 100, 112);
    doc.text(title.toUpperCase(), x + 4, y + 6);
    doc.setFontSize(12);
    doc.setTextColor(20, 38, 61);
    doc.text(value, x + 4, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(90, 100, 112);
    doc.text(sub, x + 4, y + 17.5);
  };

  drawSummaryCard(margin, 'Presupuesto inicial (s/IVA)', formatEurPlain(originalQuote), 'Inalterable / original');
  drawSummaryCard(
    margin + cardW + 3,
    'Ampliaciones aprobadas',
    `${approvedTotal >= 0 ? '+' : ''}${formatEurPlain(approvedTotal)}`,
    `${approved.length} partida(s) aprobada(s)`,
  );
  drawSummaryCard(
    margin + (cardW + 3) * 2,
    'Nuevo total proyecto',
    formatEurPlain(newTotal),
    'Base sin IVA',
    true,
  );

  y += 28;

  // Approved table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 38, 61);
  doc.text(`1. Partidas adicionales aprobadas (${approved.length})`, margin, y);
  y += 4;

  if (approved.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 100, 112);
    doc.text('No hay ampliaciones aprobadas registradas todavía.', margin, y + 5);
    y += 12;
  } else {
    doc.setFillColor(20, 38, 61);
    doc.rect(margin, y, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('ANEXO / FECHA', margin + 2, y + 4.8);
    doc.text('CONCEPTO Y DETALLE', margin + 32, y + 4.8);
    doc.text('SOLICITA / APROBACIONES', margin + 104, y + 4.8);
    doc.text('IMPORTE (s/IVA)', pageWidth - margin - 2, y + 4.8, { align: 'right' });
    y += 7;

    doc.setTextColor(20, 38, 61);
    doc.setFont('helvetica', 'normal');
    for (const item of approved) {
      const conceptLines = doc.splitTextToSize(
        item.description ? `${item.concept}\n${item.description}` : item.concept,
        68,
      );
      const approvalParts = [
        item.requestedBy ? `Solic.: ${item.requestedBy}` : 'Solic.: Cliente',
        `Cli.: ${item.clientApproved === false ? 'Pend.' : item.clientApprovedDate ? `OK (${item.clientApprovedDate})` : 'OK'}`,
        `Col.: ${item.collabAccepted === false ? 'Pend.' : item.collabAcceptedDate ? `OK (${item.collabAcceptedDate})` : 'OK'}`,
      ];
      const rowH = Math.max(12, Math.max(conceptLines.length, approvalParts.length) * 4.1 + 4);
      ensureSpace(rowH + 2);

      doc.setDrawColor(220, 224, 230);
      doc.rect(margin, y, contentWidth, rowH, 'S');
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.text(item.annexRef || 'ANX', margin + 2, y + 5);
      doc.setFont('helvetica', 'normal');
      doc.text(item.date, margin + 2, y + 9);

      doc.text(conceptLines, margin + 32, y + 5);
      doc.text(approvalParts, margin + 104, y + 5);

      doc.setFont('helvetica', 'bold');
      doc.text(
        `${item.amount >= 0 ? '+' : ''}${formatEurPlain(item.amount)}`,
        pageWidth - margin - 2,
        y + 5.5,
        { align: 'right' },
      );
      doc.setFont('helvetica', 'normal');
      y += rowH;
    }
    y += 6;
  }

  // Pending items (informational only)
  if (pending.length > 0) {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(138, 99, 40);
    doc.text(
      `2. Partidas solicitadas pendientes de aprobación (${pending.length} — no incluidas en el total)`,
      margin,
      y,
    );
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 51, 51);
    for (const item of pending) {
      ensureSpace(8);
      doc.text(
        `• [${item.date}] ${item.concept} — ${item.amount >= 0 ? '+' : ''}${formatEurPlain(item.amount)}${item.requestedBy ? ` (solicita: ${item.requestedBy})` : ''}`,
        margin + 2,
        y,
      );
      y += 5;
    }
    y += 4;
  }

  // Commission impact notice
  ensureSpace(26);
  doc.setFillColor(244, 248, 252);
  doc.setDrawColor(0, 90, 167);
  doc.rect(margin, y, contentWidth, 21, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 90, 167);
  doc.text('IMPACTO EN COMISIÓN HÍBRIDA DE INTERMEDIACIÓN', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(20, 38, 61);
  const extraVariable =
    Math.round(Math.max(0, approvedTotal) * (variablePercent / 100) * 100) / 100;
  doc.text(
    `• Componente fijo del proyecto (${formatEurPlain(fixedFee)}): SE CONSERVA UNA SOLA VEZ (no se repite por ampliaciones).`,
    margin + 4,
    y + 11.5,
  );
  doc.text(
    `• Componente variable (${variablePercent} % del tramo original): se calcula sobre importes netos cobrados por el colaborador.`,
    margin + 4,
    y + 16,
  );
  if (approvedTotal > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Estimación variable sobre ampliaciones aprobadas: +${formatEurPlain(extraVariable)} (al cobrarse).`,
      margin + 4,
      y + 19.8,
    );
  }

  y += 28;
  ensureSpace(28);

  // Signatures block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(90, 100, 112);
  const sigW = (contentWidth - 10) / 2;
  doc.rect(margin, y, sigW, 24, 'S');
  doc.text('CONFORMIDAD CLIENTE / AUTORIDAD DE AMPLIACIONES', margin + 3, y + 5);
  doc.text(roles.extensionApprover || lead.name, margin + 3, y + 10);
  doc.text('Firma y fecha:', margin + 3, y + 20);

  doc.rect(margin + sigW + 10, y, sigW, 24, 'S');
  doc.text('ACEPTACIÓN EMPRESA COLABORADORA', margin + sigW + 13, y + 5);
  doc.text(lead.collaboratorName || 'Colaborador', margin + sigW + 13, y + 10);
  doc.text('Firma y fecha:', margin + sigW + 13, y + 20);

  // Footers
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 140);
    doc.text(
      `Documento informativo de control de ampliaciones · ${lead.referenceId} · Revisar condiciones según contrato suscrito`,
      margin,
      pageHeight - 8,
    );
    doc.text(`Página ${p} de ${pages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  doc.save(`Anexo-Ampliacion-${lead.referenceId}.pdf`);
}
