import { CONTRACT_LOGO_URL } from './contractTemplates';
import { loadPdfLogoAsset } from './pdfLogo';

export interface CalculatorSummaryPdfInput {
  brandName: string;
  logoUrl?: string;
  reformLabel: string;
  isRawLocal: boolean;
  zoneName: string;
  areaM2: number;
  qualityLabel: string;
  ivaLabel: string;
  rangeText: string;
  extras: string[];
  contactEmail?: string;
  whatsappDisplay?: string;
}

export async function downloadCalculatorSummaryPdf(
  input: CalculatorSummaryPdfInput,
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentW = pageWidth - margin * 2;
  const brand = (input.brandName || 'Reformatec').trim();
  const today = new Date().toLocaleDateString('es-ES');

  // Header band (matches contract PDF branding)
  doc.setFillColor(20, 38, 61);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setFillColor(198, 154, 87);
  doc.rect(0, 34, pageWidth, 2, 'F');

  const logo = await loadPdfLogoAsset(input.logoUrl || CONTRACT_LOGO_URL);
  let titleX = margin;
  if (logo) {
    const maxW = 22;
    const maxH = 24;
    const ratio = logo.width / Math.max(logo.height, 1);
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const drawX = margin;
    const drawY = (34 - drawH) / 2;
    doc.addImage(logo.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
    titleX = drawX + drawW + 5;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(brand.toUpperCase().slice(0, 34), titleX, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(214, 224, 236);
  doc.text('ESTIMACIÓN ORIENTATIVA DE REFORMA', titleX, 23);
  doc.setFontSize(8.5);
  doc.text(`Fecha de consulta: ${today}`, pageWidth - margin, 23, { align: 'right' });

  let y = 48;

  // Estimate highlight box
  doc.setFillColor(245, 246, 247);
  doc.setDrawColor(198, 154, 87);
  doc.setLineWidth(0.6);
  doc.rect(margin, y, contentW, 28, 'FD');

  doc.setTextColor(90, 100, 112);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('RANGO ORIENTATIVO ESTIMADO', margin + 6, y + 8);

  doc.setTextColor(20, 38, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(input.rangeText, margin + 6, y + 18.5);

  doc.setTextColor(138, 99, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(input.ivaLabel, margin + 6, y + 24.5);

  y += 38;

  // Summary details table
  doc.setTextColor(20, 38, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Resumen de parámetros seleccionados', margin, y);
  y += 6;

  const rows: Array<[string, string]> = [
    [
      'Tipo de intervención',
      `${input.reformLabel}${input.isRawLocal ? ' (local en bruto)' : ''}`,
    ],
    ['Zona / localidad', input.zoneName],
    ['Superficie aproximada', `${input.areaM2} m²`],
    ['Nivel de acabados', input.qualityLabel],
    ['Fiscalidad seleccionada', input.ivaLabel],
  ];

  doc.setLineWidth(0.2);
  for (const [label, value] of rows) {
    doc.setDrawColor(220, 224, 230);
    doc.line(margin, y, margin + contentW, y);
    y += 6.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(90, 100, 112);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(20, 38, 61);
    const wrapped = doc.splitTextToSize(value, contentW * 0.56) as string[];
    doc.text(wrapped, margin + contentW, y, { align: 'right' });
    y += Math.max(4, wrapped.length * 4.5);
  }
  doc.line(margin, y, margin + contentW, y);
  y += 10;

  if (input.extras.length > 0) {
    doc.setTextColor(20, 38, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Extras seleccionados', margin, y);
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 51, 51);
    for (const extra of input.extras) {
      const lines = doc.splitTextToSize(`• ${extra}`, contentW - 4) as string[];
      doc.text(lines, margin + 2, y);
      y += lines.length * 4.8 + 1.5;
    }
    y += 5;
  }

  // Disclaimer box
  doc.setFillColor(250, 244, 232);
  doc.setDrawColor(198, 154, 87);
  doc.setLineWidth(0.4);
  const disclaimerText =
    'AVISO IMPORTANTE: Los precios reflejados en este documento son únicamente orientativos y pueden variar respecto a las cotizaciones finales facilitadas o desarrolladas por nuestras empresas colaboradoras tras visitar y medir el inmueble real. No constituye un presupuesto vinculante ni incluye licencias municipales, tasas, proyectos técnicos, electrodomésticos ni mobiliario suelto. Para aplicar el IVA reducido del 10 % en reformas de vivienda habitual o alquiler habitual (RDL 29/2026) es obligatorio realizar el pago por medios bancarios.';
  const disclaimerLines = doc.splitTextToSize(disclaimerText, contentW - 10) as string[];
  const boxH = disclaimerLines.length * 4.5 + 10;
  doc.rect(margin, y, contentW, boxH, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(92, 64, 24);
  doc.text(disclaimerLines, margin + 5, y + 6.5);

  // Footer
  const footerContacts = [
    input.contactEmail ? `Email: ${input.contactEmail}` : '',
    input.whatsappDisplay ? `Tel/WhatsApp: ${input.whatsappDisplay}` : '',
  ]
    .filter(Boolean)
    .join('  ·  ');

  doc.setDrawColor(220, 224, 230);
  doc.line(margin, pageHeight - 18, margin + contentW, pageHeight - 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    footerContacts ? `${brand}  ·  ${footerContacts}` : brand,
    margin,
    pageHeight - 12,
  );
  doc.text('www.reformatec.com/calculadora', pageWidth - margin, pageHeight - 12, {
    align: 'right',
  });

  const safeZone = input.zoneName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  doc.save(`estimacion-reformatec-${safeZone || 'reforma'}-${input.areaM2}m2.pdf`);
}
