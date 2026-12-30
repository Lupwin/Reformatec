import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeInvoiceChainHash,
  type InvoiceRecord,
  SIF_VERSION,
  verifyInvoiceHashChain,
} from '../src/services/invoicesStore.ts';

function makeInvoiceBase(overrides: Partial<InvoiceRecord>): InvoiceRecord {
  return {
    id: overrides.id || 'inv-1',
    invoiceNumber: overrides.invoiceNumber || 'F-2026-0001',
    series: overrides.series || 'ordinaria',
    fiscalYear: overrides.fiscalYear ?? 2026,
    status: overrides.status || 'emitida',
    issueDate: overrides.issueDate || '2026-01-15',
    operationDate: overrides.operationDate || '2026-01-15',
    paymentMethod: 'transferencia',
    issuer: { name: 'Reformatec', taxId: 'B12345678' },
    recipient: { name: 'Obras Demo SL', taxId: 'B87654321' },
    items: [{ concept: 'Intermediación RF-2026-0001', qty: 1, unitPrice: 1000, total: 1000 }],
    baseAmount: 1000,
    vatRate: 21,
    vatAmount: 210,
    irpfRate: 0,
    irpfAmount: 0,
    totalAmount: 1210,
    sifVersion: SIF_VERSION,
    createdBy: 'admin@reformatec.com',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

test('verifyInvoiceHashChain validates intact chains and detects tampering', async () => {
  const hash1 = await computeInvoiceChainHash({
    sifVersion: SIF_VERSION,
    invoiceNumber: 'F-2026-0001',
    series: 'ordinaria',
    fiscalYear: 2026,
    issueDate: '2026-01-15',
    operationDate: '2026-01-15',
    issuerTaxId: 'B12345678',
    recipientTaxId: 'B87654321',
    baseAmount: 1000,
    vatRate: 21,
    vatAmount: 210,
    irpfRate: 0,
    irpfAmount: 0,
    totalAmount: 1210,
    previousHash: 'GENESIS',
  });

  const hash2 = await computeInvoiceChainHash({
    sifVersion: SIF_VERSION,
    invoiceNumber: 'F-2026-0002',
    series: 'ordinaria',
    fiscalYear: 2026,
    issueDate: '2026-02-01',
    operationDate: '2026-02-01',
    issuerTaxId: 'B12345678',
    recipientTaxId: 'B87654321',
    baseAmount: 500,
    vatRate: 21,
    vatAmount: 105,
    irpfRate: 15,
    irpfAmount: 75,
    totalAmount: 530,
    previousHash: hash1,
  });

  const inv1 = makeInvoiceBase({
    id: 'inv-1',
    invoiceNumber: 'F-2026-0001',
    chainIndex: 1,
    previousHash: 'GENESIS',
    hash: hash1,
  });
  const inv2 = makeInvoiceBase({
    id: 'inv-2',
    invoiceNumber: 'F-2026-0002',
    issueDate: '2026-02-01',
    operationDate: '2026-02-01',
    baseAmount: 500,
    vatRate: 21,
    vatAmount: 105,
    irpfRate: 15,
    irpfAmount: 75,
    totalAmount: 530,
    chainIndex: 2,
    previousHash: hash1,
    hash: hash2,
  });

  const intact = await verifyInvoiceHashChain([inv1, inv2]);
  assert.equal(intact.ok, true);
  assert.equal(intact.checked, 2);
  assert.equal(intact.errors.length, 0);

  // Tampering with amount breaks hash verification
  const tamperedAmount = await verifyInvoiceHashChain([
    inv1,
    { ...inv2, totalAmount: 999 },
  ]);
  assert.equal(tamperedAmount.ok, false);
  assert.ok(tamperedAmount.errors.length > 0);

  // Breaking previousHash link is detected
  const brokenLink = await verifyInvoiceHashChain([
    inv1,
    { ...inv2, previousHash: '0'.repeat(64) },
  ]);
  assert.equal(brokenLink.ok, false);
  assert.ok(brokenLink.errors.some((e) => e.includes('previousHash')));
});
