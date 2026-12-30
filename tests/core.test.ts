import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_COMMISSION_CONFIG,
  computeHybridFromCollections,
  getUtf8ByteLength,
  matchCommissionTier,
  resolveSuggestedTerms,
  truncateUtf8,
} from '../src/utils/commissions.ts';
import {
  DEFAULT_PUBLIC_BASE_URL,
  resolvePublicBaseUrl,
  sanitizePublicBaseUrl,
} from '../src/services/adminSettingsStore.ts';
import { computeSha256Hex } from '../src/utils/contractTemplates.ts';
import { buildClientStatusTrackingUrl } from '../src/utils/leadStatusNotify.ts';
import {
  calculateReformEstimate,
  type CalculatorExtraConfig,
  DEFAULT_CALCULATOR_CONFIG,
  DEFAULT_CALCULATOR_RATES,
  getCalculatorConfigSizeInfo,
  matchTerritoryByQuery,
  serializeCalculatorConfig,
} from '../src/utils/calculatorConfig.ts';

test('UTF-8 byte length and truncation preserve valid boundaries', () => {
  const accented = 'Reforma integral baño y cocina ñ €';
  assert.ok(getUtf8ByteLength(accented) > accented.length);
  const truncated = truncateUtf8(accented, 20);
  assert.ok(getUtf8ByteLength(truncated) <= 20);
  assert.equal(truncateUtf8('Hola', 50), 'Hola');
});

test('Commission tier matching and hybrid calculation compute accurate totals', () => {
  const tier = matchCommissionTier(10000, DEFAULT_COMMISSION_CONFIG.tiers);
  assert.ok(tier, 'Expected matching tier for 10,000 €');

  const suggested = resolveSuggestedTerms(10000, DEFAULT_COMMISSION_CONFIG, undefined);
  assert.equal(suggested.fixedFee, tier!.fixedFee);
  assert.equal(suggested.variablePercent, tier!.variablePercent);

  const hybrid = computeHybridFromCollections(
    [
      { id: 'c1', amount: 4000, date: '2026-01-10', method: 'transferencia', note: '' },
      { id: 'c2', amount: 6000, date: '2026-02-10', method: 'transferencia', note: '' },
    ],
    100,
    5,
  );
  assert.equal(hybrid.totalCollected, 10000);
  assert.equal(hybrid.fixedAccrued, 100);
  assert.equal(hybrid.variableAccrued, 500);
  assert.equal(hybrid.totalAccrued, 600);
  assert.equal(hybrid.firstAccrualIndex, 0);
});

test('Public base URL resolver never leaks private ais-dev preview origins', () => {
  assert.equal(sanitizePublicBaseUrl('https://www.reformatec.com/'), 'https://www.reformatec.com');
  assert.equal(
    sanitizePublicBaseUrl('javascript:alert(1)'),
    DEFAULT_PUBLIC_BASE_URL,
  );
  assert.equal(
    resolvePublicBaseUrl('https://ais-dev-abc123.europe-west2.run.app'),
    DEFAULT_PUBLIC_BASE_URL,
  );
  assert.equal(
    resolvePublicBaseUrl('http://localhost:3000'),
    DEFAULT_PUBLIC_BASE_URL,
  );
  assert.equal(
    buildClientStatusTrackingUrl('RF-2026-0001', 'https://app.reformatec.com/'),
    'https://app.reformatec.com/estado?ref=RF-2026-0001',
  );
});

test('computeSha256Hex returns real 64-char SHA-256 hex digest', async () => {
  const hash1 = await computeSha256Hex('contrato-prueba');
  const hash2 = await computeSha256Hex('contrato-prueba');
  const hash3 = await computeSha256Hex('contrato-modificado');
  assert.equal(hash1.length, 64);
  assert.match(hash1, /^[0-9a-f]{64}$/);
  assert.equal(hash1, hash2);
  assert.notEqual(hash1, hash3);
});

test('Calculator engine matches Dec 2026 study scenarios and stays within Firestore JSON cap', () => {
  // Integral 80 m² Madrid gama media sin IVA -> 56.680 – 76.736 €
  const madrid80 = calculateReformEstimate({
    kind: 'integral',
    area: 80,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.integral,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.09,
    activeExtras: [],
    ivaMode: 'none',
  });
  assert.equal(madrid80.qualityFactor, 1);
  assert.equal(madrid80.surfaceFactor, 1);
  assert.equal(madrid80.rawBaseLow, 56680);
  assert.equal(madrid80.rawBaseHigh, 76736);

  // Integral 25 m² Colmenar Viejo activa el suelo mínimo (22.000 * 1.06 = 23.320 €)
  const colmenar25 = calculateReformEstimate({
    kind: 'integral',
    area: 25,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.integral,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.06,
    activeExtras: [],
    ivaMode: 'none',
  });
  assert.equal(colmenar25.minGapFloorApplied, true);
  assert.equal(colmenar25.rawBaseLow, 23320);
  assert.equal(colmenar25.rawBaseHigh, 33920);

  // Local 100 m² Alicante -> 39.480 – 61.100 €
  const alicanteLocal = calculateReformEstimate({
    kind: 'local',
    area: 100,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.local,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 0.94,
    activeExtras: [],
    ivaMode: 'none',
  });
  assert.equal(alicanteLocal.rawBaseLow, 39480);
  assert.equal(alicanteLocal.rawBaseHigh, 61100);

  // Cocina 10 m² Valencia -> 8.075 – 11.400 €
  const valenciaCocina = calculateReformEstimate({
    kind: 'cocina',
    area: 10,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.cocina,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 0.95,
    activeExtras: [],
    ivaMode: 'none',
  });
  assert.equal(valenciaCocina.rawBaseLow, 8075);
  assert.equal(valenciaCocina.rawBaseHigh, 11400);

  // Serialized defaults comfortably fit inside firestore.rules 12000-char cap
  const serialized = serializeCalculatorConfig(DEFAULT_CALCULATOR_CONFIG);
  assert.ok(serialized.length < 10000, `Expected <10000 chars, got ${serialized.length}`);

  // New 6-tier commission defaults match Table 6
  const tier65k = matchCommissionTier(65000, DEFAULT_COMMISSION_CONFIG.tiers);
  assert.equal(tier65k?.fixedFee, 600);
  assert.equal(tier65k?.variablePercent, 2.5);
});

test('Calculator supports raw local multiplier, per_unit extras, zone matching, and size guardrails', () => {
  // Raw local multiplier applies only to local when isRawLocal is true
  const standardLocal = calculateReformEstimate({
    kind: 'local',
    area: 100,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.local,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.0,
    activeExtras: [],
    isRawLocal: false,
    ivaMode: 'none',
  });
  const rawLocal = calculateReformEstimate({
    kind: 'local',
    area: 100,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.local,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.0,
    activeExtras: [],
    isRawLocal: true,
    ivaMode: 'none',
  });
  assert.equal(standardLocal.rawLocalFactor, 1);
  assert.equal(rawLocal.rawLocalFactor, DEFAULT_CALCULATOR_CONFIG.rawLocalMultiplier);
  assert.equal(
    rawLocal.rawBaseLow,
    Math.round(standardLocal.rawBaseLow * DEFAULT_CALCULATOR_CONFIG.rawLocalMultiplier),
  );

  // per_unit extra multiplies by provided quantity and respects maxUnits
  const perUnitExtra: CalculatorExtraConfig = {
    id: 'puerta_extra',
    label: 'Puertas interiores',
    note: '',
    appliesTo: ['integral'],
    mode: 'per_unit',
    min: 200,
    max: 300,
    applyTerritory: false,
    unitLabel: 'ud.',
    defaultUnits: 2,
    maxUnits: 5,
  };
  const withoutExtra = calculateReformEstimate({
    kind: 'integral',
    area: 80,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.integral,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.0,
    activeExtras: [],
    ivaMode: 'none',
  });
  const withThreeUnits = calculateReformEstimate({
    kind: 'integral',
    area: 80,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.integral,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.0,
    activeExtras: [perUnitExtra],
    extraQuantities: { puerta_extra: 3 },
    ivaMode: 'none',
  });
  const withClampedUnits = calculateReformEstimate({
    kind: 'integral',
    area: 80,
    quality: 'media',
    rates: DEFAULT_CALCULATOR_RATES.integral,
    advanced: DEFAULT_CALCULATOR_CONFIG,
    territoryFactor: 1.0,
    activeExtras: [perUnitExtra],
    extraQuantities: { puerta_extra: 99 },
    ivaMode: 'none',
  });
  assert.equal(withThreeUnits.rawBaseLow - withoutExtra.rawBaseLow, 600);
  assert.equal(withThreeUnits.rawBaseHigh - withoutExtra.rawBaseHigh, 900);
  assert.equal(withClampedUnits.rawBaseLow - withoutExtra.rawBaseLow, 1000);
  assert.equal(withClampedUnits.rawBaseHigh - withoutExtra.rawBaseHigh, 1500);

  // Accent-insensitive territory matching for SEO landing query params
  const matchAccented = matchTerritoryByQuery('Málaga', DEFAULT_CALCULATOR_CONFIG.territories);
  const matchPlain = matchTerritoryByQuery('malaga', DEFAULT_CALCULATOR_CONFIG.territories);
  assert.ok(matchAccented, 'Expected to match Málaga');
  assert.equal(matchAccented?.id, matchPlain?.id);
  assert.equal(matchTerritoryByQuery('', DEFAULT_CALCULATOR_CONFIG.territories), null);

  // Size info reports safe capacity for defaults and flags oversized configs
  const defaultSize = getCalculatorConfigSizeInfo(DEFAULT_CALCULATOR_CONFIG);
  assert.equal(defaultSize.isOverLimit, false);
  assert.ok(defaultSize.ratio > 0 && defaultSize.ratio < 1);

  const oversizedConfig = {
    ...DEFAULT_CALCULATOR_CONFIG,
    territories: Array.from({ length: 60 }, (_, i) => ({
      id: `zona_larga_${String(i).padStart(2, '0')}_municipio_extenso`,
      name: `Municipio de prueba muy extenso número ${i} `.slice(0, 60),
      factor: 1.05,
      priority: 1 as const,
      confidence: 'media' as const,
    })),
    extras: Array.from({ length: 25 }, (_, i) => ({
      id: `extra_${i}`,
      label: `Extra muy largo ${i} `.repeat(6),
      note: 'Descripción detallada de prueba '.repeat(6),
      appliesTo: ['integral' as const, 'cocina' as const, 'bano' as const, 'local' as const],
      mode: 'flat' as const,
      min: 100,
      max: 200,
      applyTerritory: false,
    })),
  };
  const oversizedInfo = getCalculatorConfigSizeInfo(oversizedConfig);
  assert.equal(oversizedInfo.isOverLimit, true);
  assert.throws(() => serializeCalculatorConfig(oversizedConfig));
});
