import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { type InvoiceRecord, SIF_VERSION } from '../services/invoicesStore';
import { COMMISSION_PAYMENT_METHOD_LABELS } from './commissions';

function formatEurPdf(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return `${safe.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} EUR`;
}

function formatIsoEs(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function buildSifQrPayload(invoice: InvoiceRecord): string {
  const params = new URLSearchParams({
    nif: (invoice.issuer.taxId || 'SIN-NIF').trim(),
    numserie: invoice.invoiceNumber,
    fecha: formatIsoEs(invoice.issueDate),
    importe: invoice.totalAmount.toFixed(2),
    sif: invoice.sifVersion || SIF_VERSION,
  });
  if (invoice.hash) {
    params.set('hash', invoice.hash.slice(0, 16));
  }
  return `SIF-INTERNO|${params.toString()}`;
}

async function generateQrDataUrl(invoice: InvoiceRecord): Promise<string | null> {
  if (invoice.status === 'borrador') return null;
  try {
    return await QRCode.toDataURL(buildSifQrPayload(invoice), {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#14263D', light: '#FFFFFF' },
    });
  } catch {
    return null;
  }
}

async function buildInvoicePdfDocAsync(
  invoice: InvoiceRecord,
  options?: { footerNote?: string; brandName?: string },
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageWidth - margin * 2;

  const isRect = invoice.series === 'rectificativa';
  const isDraft = invoice.status === 'borrador';
  const isAnnulled = invoice.status === 'anulada';
  const brand = options?.brandName || invoice.issuer.name || 'Reformatec';

  // Top header band (Navy #14263D + Gold/Red accent)
  doc.setFillColor(20, 38, 61);
  doc.rect(0, 0, pageWidth, 32, 'F');
  if (isRect || isAnnulled) {
    doc.setFillColor(155, 28, 28);
  } else if (isDraft) {
    doc.setFillColor(100, 116, 139);
  } else {
    doc.setFillColor(198, 154, 87);
  }
  doc.rect(0, 32, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(brand.toUpperCase().slice(0, 36), margin, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(214, 224, 236);
  const subtitle = isDraft
    ? 'BORRADOR — SIN VALIDEZ FISCAL'
    : isRect
      ? `FACTURA RECTIFICATIVA (${(invoice.rectificationType || 'total').toUpperCase()})`
      : 'FACTURA DE INTERMEDIACIÓN COMERCIAL';
  doc.text(subtitle, margin, 21);
  if (invoice.leadReference) {
    doc.text(`Expediente: ${invoice.leadReference}`, margin, 26.5);
  }

  // Invoice number box on right
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(invoice.invoiceNumber, pageWidth - margin, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(214, 224, 236);
  doc.text(`Emisión: ${formatIsoEs(invoice.issueDate)}`, pageWidth - margin, 20.5, {
    align: 'right',
  });
  doc.text(`Operación: ${formatIsoEs(invoice.operationDate)}`, pageWidth - margin, 25.5, {
    align: 'right',
  });

  let y = 42;

  // Draft / Annulled alert banner
  if (isDraft) {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.rect(margin, y, contentW, 10, 'FD');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      'DOCUMENTO EN BORRADOR · NO NUMERADO · SIN VALIDEZ FISCAL NI ENCADENAMIENTO SIF',
      margin + contentW / 2,
      y + 6.5,
      { align: 'center' },
    );
    y += 15;
  } else if (isAnnulled) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(155, 28, 28);
    doc.rect(margin, y, contentW, 13, 'FD');
    doc.setTextColor(155, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('FACTURA ANULADA', margin + 4, y + 5.2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(
      `Motivo: ${invoice.annulmentReason || 'Anulación registrada.'}${invoice.annulledAt ? ` (${invoice.annulledAt})` : ''}`,
      margin + 4,
      y + 10,
      { maxWidth: contentW - 8 },
    );
    y += 18;
  }

  // Issuer & Recipient cards
  const halfW = (contentW - 6) / 2;
  doc.setDrawColor(217, 223, 230);
  doc.setFillColor(245, 246, 247);
  doc.rect(margin, y, halfW, 34, 'FD');
  doc.rect(margin + halfW + 6, y, halfW, 34, 'FD');

  doc.setTextColor(198, 154, 87);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('EMISOR', margin + 4, y + 6);
  doc.text('RECEPTOR / DESTINATARIO', margin + halfW + 10, y + 6);

  doc.setTextColor(20, 38, 61);
  doc.setFontSize(9.5);
  doc.text(invoice.issuer.name || '—', margin + 4, y + 12, { maxWidth: halfW - 8 });
  doc.text(invoice.recipient.name || '—', margin + halfW + 10, y + 12, { maxWidth: halfW - 8 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  const issuerLines = [
    invoice.issuer.taxId ? `NIF/CIF: ${invoice.issuer.taxId}` : '',
    invoice.issuer.address || '',
    invoice.issuer.city || '',
    invoice.issuer.email || '',
    invoice.issuer.registryData || '',
  ].filter(Boolean);
  doc.text(issuerLines, margin + 4, y + 17.5, { maxWidth: halfW - 8, lineHeightFactor: 1.25 });

  const recipientLines = [
    invoice.recipient.taxId ? `NIF/CIF: ${invoice.recipient.taxId}` : '',
    invoice.recipient.address || '',
    invoice.recipient.city || '',
    invoice.recipient.email || '',
  ].filter(Boolean);
  doc.text(recipientLines, margin + halfW + 10, y + 17.5, {
    maxWidth: halfW - 8,
    lineHeightFactor: 1.25,
  });

  y += 42;

  // Corrective notice banner if applicable
  if (isRect) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(155, 28, 28);
    doc.rect(margin, y, contentW, 14, 'FD');
    doc.setTextColor(155, 28, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      `Rectifica (${(invoice.rectificationType || 'total').toUpperCase()}) a la factura: ${invoice.rectifiedInvoiceNumber || 'N/A'}`,
      margin + 4,
      y + 5.5,
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Motivo: ${invoice.rectificationReason || 'Ajuste comercial / devolución.'}`,
      margin + 4,
      y + 10.5,
      { maxWidth: contentW - 8 },
    );
    y += 20;
  }

  // Line items table header
  doc.setFillColor(20, 38, 61);
  doc.rect(margin, y, contentW, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('CONCEPTO', margin + 3, y + 5.5);
  doc.text('CANT.', margin + contentW - 62, y + 5.5, { align: 'right' });
  doc.text('PRECIO UD.', margin + contentW - 34, y + 5.5, { align: 'right' });
  doc.text('IMPORTE', margin + contentW - 3, y + 5.5, { align: 'right' });
  y += 8;

  // Line items rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  invoice.items.forEach((item, idx) => {
    const wrapped = doc.splitTextToSize(item.concept, contentW - 75) as string[];
    const rowH = Math.max(8, wrapped.length * 4.2 + 3.5);
    if (y + rowH > pageHeight - 86) {
      doc.addPage();
      y = 20;
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(229, 231, 235);
    doc.line(margin, y + rowH, margin + contentW, y + rowH);
    doc.setTextColor(20, 38, 61);
    doc.text(wrapped, margin + 3, y + 5.2);
    doc.text(String(item.qty), margin + contentW - 62, y + 5.2, { align: 'right' });
    doc.text(formatEurPdf(item.unitPrice), margin + contentW - 34, y + 5.2, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(
      formatEurPdf(isRect && item.total > 0 ? -item.total : item.total),
      margin + contentW - 3,
      y + 5.2,
      { align: 'right' },
    );
    doc.setFont('helvetica', 'normal');
    y += rowH;
  });

  y += 8;

  // Totals box on right + Payment info on left
  const totalsW = 74;
  const totalsX = margin + contentW - totalsW;
  const infoW = contentW - totalsW - 8;

  // Payment metadata box
  doc.setFillColor(245, 246, 247);
  doc.setDrawColor(217, 223, 230);
  doc.rect(margin, y, infoW, 34, 'FD');
  doc.setTextColor(20, 38, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('FORMA DE PAGO Y VENCIMIENTO', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(75, 85, 99);
  doc.text(
    `Medio de pago: ${COMMISSION_PAYMENT_METHOD_LABELS[invoice.paymentMethod] || invoice.paymentMethod}`,
    margin + 4,
    y + 12,
  );
  doc.text(
    `Vencimiento: ${invoice.dueDate ? formatIsoEs(invoice.dueDate) : 'Al contado / a la recepción'}`,
    margin + 4,
    y + 17.5,
  );
  if (invoice.paidDate) {
    doc.setTextColor(21, 128, 61);
    doc.text(`Cobrada el: ${formatIsoEs(invoice.paidDate)}`, margin + 4, y + 23);
  }
  if (invoice.paymentMethod === 'efectivo') {
    doc.setTextColor(138, 99, 40);
    doc.setFontSize(7.2);
    doc.text(
      'Aviso legal: prohibido el pago en efectivo en operaciones iguales o superiores a 1.000 EUR IVA inc. (Ley 7/2012 y 11/2021).',
      margin + 4,
      y + 29.5,
      { maxWidth: infoW - 8 },
    );
  }

  // Totals box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(20, 38, 61);
  doc.rect(totalsX, y, totalsW, 34, 'FD');
  doc.setFontSize(8.5);
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.text('Base imponible', totalsX + 4, y + 7);
  doc.text(formatEurPdf(invoice.baseAmount), totalsX + totalsW - 4, y + 7, { align: 'right' });

  doc.text(`IVA (${invoice.vatRate}%)`, totalsX + 4, y + 13.5);
  doc.text(formatEurPdf(invoice.vatAmount), totalsX + totalsW - 4, y + 13.5, { align: 'right' });

  if (invoice.irpfRate > 0) {
    doc.text(`Retención IRPF (-${invoice.irpfRate}%)`, totalsX + 4, y + 20);
    doc.text(formatEurPdf(-invoice.irpfAmount), totalsX + totalsW - 4, y + 20, { align: 'right' });
  } else {
    doc.text('Retención IRPF (0%)', totalsX + 4, y + 20);
    doc.text('0,00 EUR', totalsX + totalsW - 4, y + 20, { align: 'right' });
  }

  doc.setFillColor(20, 38, 61);
  doc.rect(totalsX, y + 24, totalsW, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL', totalsX + 4, y + 30.5);
  doc.text(formatEurPdf(invoice.totalAmount), totalsX + totalsW - 4, y + 30.5, { align: 'right' });

  y += 42;

  if (invoice.notes?.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(20, 38, 61);
    doc.text('Observaciones:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(75, 85, 99);
    doc.text(invoice.notes.trim(), margin, y + 5, { maxWidth: contentW });
    y += 16;
  }

  // SIF / VeriFactu readiness verification box with QR code
  const qrDataUrl = await generateQrDataUrl(invoice);
  if (qrDataUrl && y < pageHeight - 46) {
    const boxY = Math.max(y + 4, pageHeight - 52);
    doc.setFillColor(250, 251, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, boxY, contentW, 29, 'FD');
    doc.addImage(qrDataUrl, 'PNG', margin + 3, boxY + 2.5, 24, 24);

    doc.setTextColor(20, 38, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.text('QR Verificación SIF (interno — previo a alta AEAT)', margin + 31, boxY + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(75, 85, 99);
    const hashPreview = invoice.hash
      ? `${invoice.hash.slice(0, 24)}…${invoice.hash.slice(-12)}`
      : 'Sin huella (factura heredada)';
    const prevPreview = invoice.previousHash
      ? `${invoice.previousHash.slice(0, 18)}${invoice.previousHash.length > 18 ? '…' : ''}`
      : '—';
    doc.text(
      `Serie: ${invoice.series.toUpperCase()} · Ejercicio: ${invoice.fiscalYear || invoice.issueDate.slice(0, 4)} · Índice cadena: ${invoice.chainIndex ?? '—'} · Versión: ${invoice.sifVersion || SIF_VERSION}`,
      margin + 31,
      boxY + 12.2,
    );
    doc.text(`SHA-256: ${hashPreview}  |  Anterior: ${prevPreview}`, margin + 31, boxY + 17);
    doc.text(
      'Trazabilidad interna preparada para RD 1007/2023 (SIF / VeriFactu). Requiere declaración responsable y conexión AEAT antes del plazo legal.',
      margin + 31,
      boxY + 22.5,
      { maxWidth: contentW - 35 },
    );
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  const footerText =
    options?.footerNote ||
    'Factura emitida por servicios de intermediación comercial y coordinación de proyectos de reforma.';
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(217, 223, 230);
    doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);
    doc.setFontSize(7);
    doc.setTextColor(107, 114, 128);
    doc.text(footerText, margin, pageHeight - 11, { maxWidth: contentW - 25 });
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 11, {
      align: 'right',
    });
  }

  return doc;
}

export async function downloadInvoicePdf(
  invoice: InvoiceRecord,
  options?: { footerNote?: string; brandName?: string },
): Promise<void> {
  const doc = await buildInvoicePdfDocAsync(invoice, options);
  const safeName = invoice.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`Factura_${safeName}.pdf`);
}

export async function buildInvoicePdfBase64(
  invoice: InvoiceRecord,
  options?: { footerNote?: string; brandName?: string },
): Promise<string> {
  const doc = await buildInvoicePdfDocAsync(invoice, options);
  const dataUri = doc.output('datauristring');
  const idx = dataUri.indexOf(',');
  return idx >= 0 ? dataUri.slice(idx + 1) : dataUri;
}
