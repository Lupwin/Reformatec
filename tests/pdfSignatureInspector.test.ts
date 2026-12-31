import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConfirmationEvidenceNote,
  buildExternalSignedRef,
  inspectPdfSignatureBytes,
} from '../src/utils/pdfSignatureInspector';

function toBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

test('inspectPdfSignatureBytes detects PAdES/FNMT digital signature dictionaries and computes SHA-256', async () => {
  const mockSignedPdf = `%PDF-1.7
1 0 obj << /Type /Catalog >> endobj
2 0 obj <<
  /Type /Sig
  /Filter /Adobe.PPKLite
  /SubFilter /ETSI.CAdES.detached
  /ByteRange [0 120 400 200]
  /Name (AC FNMT Usuarios - Juan Lopez)
  /M (D:20261231103000+01'00')
  /Reason (Firma contrato CT-2026-0001)
>> endobj
%%EOF`;

  const result = await inspectPdfSignatureBytes(toBytes(mockSignedPdf), 'CT-2026-0001_firmado.pdf');
  assert.equal(result.isPdf, true);
  assert.equal(result.status, 'firma_detectada');
  assert.equal(result.hasSignatureDict, true);
  assert.equal(result.hasByteRange, true);
  assert.equal(result.hasSubFilter, true);
  assert.ok(result.authorityHints.includes('FNMT'));
  assert.equal(result.signerNameHint, 'AC FNMT Usuarios - Juan Lopez');
  assert.equal(result.signingDateHint, '2026-12-31');
  assert.equal(result.sha256.length, 64);

  const ref = buildExternalSignedRef(result, 'ID-VALIDE-123');
  assert.ok(ref.length <= 240);
  assert.ok(ref.includes('ID-VALIDE-123'));
  assert.ok(ref.includes('FNMT'));
  assert.ok(ref.includes(`SHA256:${result.sha256.slice(0, 24)}`));

  const note = buildConfirmationEvidenceNote('ambos', 'Email 31/12/2026 + WA 11:05', result);
  assert.ok(note.length <= 600);
  assert.ok(note.includes('Confirmación Correo + WhatsApp'));
  assert.ok(note.includes('PAdES/PKCS#7 detectado'));
});

test('inspectPdfSignatureBytes reports unsigned PDF without false positives', async () => {
  const unsignedPdf = '%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF';
  const result = await inspectPdfSignatureBytes(toBytes(unsignedPdf), 'sin_firmar.pdf');
  assert.equal(result.isPdf, true);
  assert.equal(result.status, 'sin_firma');
  assert.equal(result.hasByteRange, false);
  assert.equal(result.sha256.length, 64);
});

test('inspectPdfSignatureBytes rejects non-PDF bytes cleanly', async () => {
  const result = await inspectPdfSignatureBytes(toBytes('hola mundo'), 'nota.txt');
  assert.equal(result.isPdf, false);
  assert.equal(result.status, 'no_es_pdf');
});
