import { jsPDF } from 'jspdf';
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_TYPE_LABELS,
  type ContractRecord,
  formatDateEsShort,
  parseContractSignatures,
  parseContractSnapshot,
  SIGNATURE_METHOD_LABELS,
  SIGNER_ROLE_LABELS,
} from './contractTemplates';

import { loadPdfLogoAsset } from './pdfLogo';

export interface PdfSignatureImage {
  signerName: string;
  dataUrl: string;
}

async function buildContractPdfDoc(
  contract: ContractRecord,
  brandName = 'Reformatec',
  logoUrl?: string,
  signatureImages?: PdfSignatureImage[],
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const footerReserve = 16;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - footerReserve) {
      doc.addPage();
      y = 18;
    }
  };

  // Top navy brand banner
  doc.setFillColor(20, 38, 61);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(198, 154, 87);
  doc.rect(0, 30, pageWidth, 1.5, 'F');

  const logo = await loadPdfLogoAsset(logoUrl);
  let titleX = marginX;
  if (logo) {
    const maxW = 20;
    const maxH = 21;
    const ratio = logo.width / Math.max(logo.height, 1);
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const drawX = marginX;
    const drawY = (30 - drawH) / 2;
    doc.addImage(logo.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
    titleX = drawX + drawW + 5;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(brandName.toUpperCase(), titleX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(218, 226, 236);
  const typeLines = doc.splitTextToSize(
    CONTRACT_TYPE_LABELS[contract.type].toUpperCase(),
    95,
  ) as string[];
  doc.text(typeLines[0] || '', titleX, 20);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(contract.contractNumber, pageWidth - marginX, 12.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(218, 226, 236);
  doc.text(
    `Versión ${contract.templateVersion} · ${CONTRACT_STATUS_LABELS[contract.status]}`,
    pageWidth - marginX,
    19,
    { align: 'right' },
  );
  doc.text(`Emisión: ${formatDateEsShort(contract.issueDate)}`, pageWidth - marginX, 24, {
    align: 'right',
  });

  y = 39;

  // Title
  doc.setTextColor(20, 38, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(contract.title, contentWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 5.2 + 2;

  // Metadata summary box
  const snapshot = parseContractSnapshot(contract.commercialSnapshotJson);
  const metaRows: string[] = [];
  if (contract.collaboratorName) metaRows.push(`Colaborador: ${contract.collaboratorName}`);
  if (contract.leadReference) metaRows.push(`Proyecto: ${contract.leadReference}`);
  if (contract.clientName) metaRows.push(`Cliente: ${contract.clientName}`);
  if (contract.validFrom || contract.validUntil) {
    metaRows.push(
      `Vigencia: ${formatDateEsShort(contract.validFrom)} a ${formatDateEsShort(contract.validUntil)}`,
    );
  }
  if (
    contract.type === 'contrato_marco' &&
    !contract.leadReference &&
    (!snapshot || typeof snapshot.fixedFee !== 'number')
  ) {
    metaRows.push('Comisiones: según escala de tramos vigente (se cierra en cada proyecto)');
  } else if (snapshot && typeof snapshot.fixedFee === 'number') {
    metaRows.push(
      `Condiciones congeladas: ${snapshot.fixedFee} € fijo + ${snapshot.variablePercent ?? 0}% variable`,
    );
  }

  if (metaRows.length > 0) {
    const boxH = 5 + metaRows.length * 4.4;
    doc.setFillColor(245, 246, 247);
    doc.setDrawColor(215, 222, 230);
    doc.rect(marginX, y, contentWidth, boxH, 'FD');
    doc.setTextColor(40, 52, 68);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    let my = y + 5;
    for (const row of metaRows) {
      const wrapped = doc.splitTextToSize(row, contentWidth - 6) as string[];
      doc.text(wrapped[0], marginX + 3, my);
      my += 4.4;
    }
    y += boxH + 4;
  }

  // Notice banner only for template execution model (client/collaborator)
  if (contract.type === 'plantilla_ejecucion') {
    const warnText =
      'PLANTILLA ORIENTATIVA SUJETA A ADAPTACIÓN AL CASO CONCRETO. La plataforma intermediaria no es parte contratante ni ejecuta materialmente la obra.';
    const wLines = doc.splitTextToSize(warnText, contentWidth - 6) as string[];
    const wHeight = wLines.length * 3.8 + 5;
    doc.setFillColor(250, 247, 241);
    doc.setDrawColor(198, 154, 87);
    doc.rect(marginX, y, contentWidth, wHeight, 'FD');
    doc.setTextColor(138, 99, 40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(wLines, marginX + 3, y + 4.5);
    y += wHeight + 5;
  }

  // Body content (safe plain text paragraphs), stripping legacy draft aviso lines
  const paragraphs = contract.renderedContent
    .split(/\n/)
    .filter((l) => !/^AVISO(\s+IMPORTANTE)?:\s*Borrador de trabajo/i.test(l.trim()));
  doc.setTextColor(35, 35, 35);

  for (const rawLine of paragraphs) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      y += 2.6;
      continue;
    }

    const isHeading =
      /^\d+\.\s+[A-ZÁÉÍÓÚÑ]/.test(line) ||
      line.startsWith('CLÁUSULA DE ') ||
      line.startsWith('ANEXO OPCIONAL ') ||
      line.startsWith('CONTRATO MARCO ') ||
      line.startsWith('ACUERDO DE ') ||
      line.startsWith('DOCUMENTO INFORMATIVO ') ||
      line.startsWith('CONTRATO DE EJECUCIÓN ');

    if (isHeading) {
      ensureSpace(12);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(20, 38, 61);
      const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
      doc.text(wrapped, marginX, y);
      y += wrapped.length * 4.4 + 1.2;
      doc.setDrawColor(220, 226, 234);
      doc.line(marginX, y - 0.5, pageWidth - marginX, y - 0.5);
      y += 2;
      continue;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(40, 44, 52);
    const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
    ensureSpace(wrapped.length * 4.1 + 1);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 4.1 + 0.8;
  }

  // Signature evidence block
  const signatures = parseContractSignatures(contract.signaturesJson);
  ensureSpace(signatures.length > 0 ? 30 + signatures.length * 14 : 26);
  y += 5;
  doc.setDrawColor(20, 38, 61);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(20, 38, 61);
  doc.text('REGISTRO DE FIRMAS, ACEPTACIÓN E INTEGRIDAD DEL DOCUMENTO', marginX, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(70, 80, 95);
  doc.text(`Huella digital SHA-256: ${contract.contentHash || 'No calculada'}`, marginX, y);
  y += 4.2;
  if (contract.externalSignedDocRef) {
    const refLines = doc.splitTextToSize(
      `Archivo / ref. externa firmada: ${contract.externalSignedDocRef}`,
      contentWidth,
    ) as string[];
    doc.text(refLines, marginX, y);
    y += refLines.length * 3.8 + 0.8;
  }
  if (contract.externalSignedDocNote) {
    const noteLines = doc.splitTextToSize(
      `Evidencia / confirmación: ${contract.externalSignedDocNote}`,
      contentWidth,
    ) as string[];
    doc.text(noteLines, marginX, y);
    y += noteLines.length * 3.8 + 0.8;
  }

  if (signatures.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.text('Pendiente de registro de firma o aceptación documental.', marginX, y + 1);
    y += 8;
  } else {
    for (const sig of signatures) {
      const extraLines =
        (sig.signedPdfSha256 ? 1 : 0) + (sig.confirmationRef || sig.confirmationChannel ? 1 : 0);
      const boxHeight = 12.5 + extraLines * 3.6;
      ensureSpace(boxHeight + 3);
      doc.setFillColor(244, 251, 246);
      doc.setDrawColor(190, 225, 200);
      doc.rect(marginX, y, contentWidth, boxHeight, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(21, 128, 61);
      doc.text(
        `${SIGNER_ROLE_LABELS[sig.signerRole]}: ${sig.signerName}${sig.declaredId ? ` (${sig.declaredId})` : ''}`,
        marginX + 3,
        y + 4.5,
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(45, 55, 68);
      doc.text(
        `Fecha: ${sig.signedAt.slice(0, 19).replace('T', ' ')} · Método: ${SIGNATURE_METHOD_LABELS[sig.method]} · v${sig.documentVersion}`,
        marginX + 3,
        y + 8.6,
      );
      let lineY = y + 12.2;
      if (sig.signedPdfSha256) {
        doc.text(`SHA-256 PDF firmado: ${sig.signedPdfSha256}`, marginX + 3, lineY);
        lineY += 3.6;
      }
      if (sig.confirmationChannel || sig.confirmationRef) {
        const chLabel =
          sig.confirmationChannel === 'ambos'
            ? 'Email + WhatsApp'
            : sig.confirmationChannel === 'email'
              ? 'Email'
              : sig.confirmationChannel === 'whatsapp'
                ? 'WhatsApp'
                : 'Confirmación';
        doc.text(
          `${chLabel}: ${(sig.confirmationRef || 'Registrada').slice(0, 95)}`,
          marginX + 3,
          lineY,
        );
      }
      if (sig.externalReference) {
        doc.text(`Ref.: ${sig.externalReference.slice(0, 58)}`, pageWidth - marginX - 3, y + 4.5, {
          align: 'right',
        });
      }
      y += boxHeight + 2;
    }
  }

  // Optional locally-drawn signature images stamped directly in PDF (never bloated in Firestore)
  if (signatureImages && signatureImages.length > 0) {
    for (const img of signatureImages) {
      if (!img.dataUrl.startsWith('data:image/png;base64,')) continue;
      ensureSpace(28);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(190, 200, 212);
      doc.rect(marginX, y, 76, 22, 'FD');
      try {
        doc.addImage(img.dataUrl, 'PNG', marginX + 2, y + 1.5, 72, 16);
      } catch {
        // Ignore malformed image
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(70, 80, 95);
      doc.text(`Trazo manuscrito: ${img.signerName.slice(0, 40)}`, marginX + 2, y + 20.5);
      y += 25;
    }
  }

  // Page numbers footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(120, 130, 142);
    doc.text(
      `${brandName} · ${contract.contractNumber} · Documento de gestión interna / intermediación`,
      marginX,
      pageHeight - 7,
    );
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - marginX, pageHeight - 7, {
      align: 'right',
    });
  }

  return doc;
}

export function getContractPdfFilename(contract: ContractRecord): string {
  return `${contract.contractNumber}-${contract.type}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/** Generates and downloads a paginated A4 PDF directly from an immutable contract record. */
export async function downloadContractPdf(
  contract: ContractRecord,
  brandName = 'Reformatec',
  logoUrl?: string,
  signatureImages?: PdfSignatureImage[],
): Promise<void> {
  const doc = await buildContractPdfDoc(contract, brandName, logoUrl, signatureImages);
  doc.save(getContractPdfFilename(contract));
}

/** Returns base64-encoded PDF content for email attachments (no data URI prefix). */
export async function buildContractPdfBase64(
  contract: ContractRecord,
  brandName = 'Reformatec',
  logoUrl?: string,
  signatureImages?: PdfSignatureImage[],
): Promise<{ filename: string; base64: string }> {
  const doc = await buildContractPdfDoc(contract, brandName, logoUrl, signatureImages);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  return { filename: getContractPdfFilename(contract), base64 };
}
