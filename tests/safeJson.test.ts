import assert from 'node:assert/strict';
import test from 'node:test';
import { serializeAuditDetailsSafe, serializeJsonWithLimit } from '../src/utils/safeJson.ts';

test('serializeJsonWithLimit returns valid JSON when within limit', () => {
  const payload = { items: [{ concept: 'Reforma baño', amount: 4500 }] };
  const json = serializeJsonWithLimit(payload, 200, 'Líneas de factura');
  assert.deepEqual(JSON.parse(json), payload);
});

test('serializeJsonWithLimit throws descriptive Spanish error instead of truncating JSON', () => {
  const payload = { text: 'x'.repeat(250) };
  assert.throws(
    () => serializeJsonWithLimit(payload, 100, 'Ampliaciones del presupuesto'),
    (err: unknown) =>
      err instanceof Error &&
      err.message.includes('Ampliaciones del presupuesto') &&
      err.message.includes('100'),
  );
});

test('serializeAuditDetailsSafe always produces valid JSON within maxChars', () => {
  const small = serializeAuditDetailsSafe({ action: 'update', ok: true }, 400);
  assert.deepEqual(JSON.parse(small), { action: 'update', ok: true });

  const huge = serializeAuditDetailsSafe(
    { notes: 'a'.repeat(5000), ref: 'RF-2026-0001' },
    400,
  );
  assert.ok(huge.length <= 400, `Expected <= 400 chars, got ${huge.length}`);
  const parsed = JSON.parse(huge) as Record<string, unknown>;
  assert.equal(parsed._truncated, true);
  assert.ok(Array.isArray(parsed.keys));
});
