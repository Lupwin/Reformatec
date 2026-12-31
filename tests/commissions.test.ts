import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendAuditEntries,
  buildCommissionSnapshot,
  computeHybridFromCollections,
  DEFAULT_COMMISSION_CONFIG,
  getUtf8ByteLength,
  parseAuditLog,
  parseCommissionTermsSnapshot,
  resolveSuggestedTerms,
  serializeCommissionTermsSnapshot,
} from '../src/utils/commissions.ts';

test('resolveSuggestedTerms prioritizes custom collaborator tiers over defaults and global tiers', () => {
  const customTiers = JSON.stringify([
    {
      id: 'ct-1',
      label: 'Especial VIP',
      minBudget: 10000,
      maxBudget: 30000,
      fixedFee: 250,
      variablePercent: 4.5,
      negotiated: true,
    },
  ]);

  const fromCustomTier = resolveSuggestedTerms(20000, DEFAULT_COMMISSION_CONFIG, {
    customCommissionTiersJson: customTiers,
    defaultFixedFee: 100,
    defaultCommissionPercent: 8,
  });
  assert.equal(fromCustomTier.source, 'colaborador_tramo');
  assert.equal(fromCustomTier.fixedFee, 250);
  assert.equal(fromCustomTier.variablePercent, 4.5);
  assert.equal(fromCustomTier.negotiated, true);

  const fromCollabDefault = resolveSuggestedTerms(20000, DEFAULT_COMMISSION_CONFIG, {
    defaultFixedFee: 150,
    defaultCommissionPercent: 7,
  });
  assert.equal(fromCollabDefault.source, 'colaborador');
  assert.equal(fromCollabDefault.fixedFee, 150);
  assert.equal(fromCollabDefault.variablePercent, 7);

  const fromGlobal = resolveSuggestedTerms(20000, DEFAULT_COMMISSION_CONFIG, null);
  assert.equal(fromGlobal.source, 'global_tramo');
});

test('computeHybridFromCollections accrues fixed fee once on first positive net base and tracks cash/evidence', () => {
  const result = computeHybridFromCollections(
    [
      { id: 'p0', date: '2026-12-01', amount: 0, taxableBase: 0, method: 'transferencia', reference: '' },
      { id: 'p1', date: '2026-12-05', amount: 11000, taxableBase: 10000, method: 'transferencia', reference: 'TRF-001' },
      { id: 'p2', date: '2026-12-20', amount: 6050, taxableBase: 5000, method: 'efectivo', reference: '' },
    ],
    200,
    5,
  );

  assert.equal(result.firstAccrualIndex, 1);
  assert.equal(result.fixedAccrued, 200);
  assert.equal(result.variableAccrued, 750);
  assert.equal(result.totalAccrued, 950);
  assert.equal(result.totalCollected, 17050);
  assert.equal(result.totalTaxableBase, 15000);
  assert.equal(result.totalVatInfo, 2050);
  assert.equal(result.totalCash, 6050);
  assert.equal(result.missingEvidenceCount, 1);
  assert.equal(result.breakdown[0].fixedApplied, 0);
  assert.equal(result.breakdown[1].isFirstAccrual, true);
  assert.equal(result.breakdown[2].fixedApplied, 0);
});

test('serializeCommissionTermsSnapshot and appendAuditEntries always emit valid JSON within Firestore limits', () => {
  const hugeSnap = buildCommissionSnapshot({
    source: 'personalizado',
    tierLabel: 'Tramo especial '.repeat(20),
    baseBudget: 45000,
    fixedFee: 300,
    variablePercent: 5.5,
    collaboratorName: 'Reformas Madrid Sur '.repeat(15),
    overrideReason: 'Acuerdo firmado con acentos ñáéíóú '.repeat(40),
  });
  const snapRaw = serializeCommissionTermsSnapshot(hugeSnap);
  assert.ok(getUtf8ByteLength(snapRaw) <= 3950);
  const parsedSnap = parseCommissionTermsSnapshot(snapRaw);
  assert.equal(parsedSnap?.fixedFee, 300);
  assert.equal(parsedSnap?.variablePercent, 5.5);

  let auditRaw = '';
  for (let i = 0; i < 60; i += 1) {
    auditRaw = appendAuditEntries(auditRaw, [
      {
        by: 'admin@reformatec.com',
        field: 'Estado de comisión',
        oldValue: `pendiente_${i}`,
        newValue: `cobrada_${i}`,
        reason: 'Liquidación bancaria verificada con acentos ñáéíóú '.repeat(5),
      },
    ]);
  }
  assert.ok(getUtf8ByteLength(auditRaw) <= 16000);
  const parsedAudit = parseAuditLog(auditRaw);
  assert.ok(parsedAudit.length > 0);
  assert.equal(parsedAudit[parsedAudit.length - 1].newValue, 'cobrada_59');
});
