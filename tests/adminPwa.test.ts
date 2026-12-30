import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildCollaboratorDiffPatch } from '../src/utils/collabPatch.ts';
import { getUtf8ByteLength } from '../src/utils/commissions.ts';
import {
  parseSentCollaborators,
  serializeSentCollaborators,
} from '../src/services/leadsStore.ts';
import type { CollaboratorRecord } from '../src/services/collaboratorsStore.ts';

function makeCollaborator(overrides: Partial<CollaboratorRecord> = {}): CollaboratorRecord {
  return {
    id: 'collab-1',
    companyName: 'Reformas Colmenar',
    contactName: 'Carlos Pérez',
    phone: '600123123',
    email: 'carlos@reformascolmenar.es',
    provinces: 'Madrid',
    specialties: 'Reforma integral, Cocinas',
    message: '',
    status: 'activo',
    privacyAccepted: true,
    internalNotes: 'Nota inicial',
    hasInsurance: true,
    verificationStatus: 'verificado',
    portalEnabled: false,
    contractAccepted: false,
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

test('buildCollaboratorDiffPatch returns empty patch when nothing changed', () => {
  const collab = makeCollaborator();
  const patch = buildCollaboratorDiffPatch(collab, {
    status: collab.status,
    provinces: collab.provinces,
    specialties: collab.specialties,
    entityType: '',
    monthlyCapacity: '',
    website: '',
    hasInsurance: true,
    insuranceExpiryDate: '',
    insuranceInsurer: '',
    insurancePolicyNumber: '',
    taxId: '',
    fiscalAddress: '',
    legalRepName: '',
    legalRepRole: '',
    legalRepId: '',
    verificationStatus: 'verificado',
    defaultCommissionPercent: null,
    defaultFixedFee: null,
    customCommissionTiersJson: '',
    commissionEffectiveDate: '',
    commissionSpecialties: '',
    contractAccepted: false,
    contractAcceptedDate: '',
    nextFollowUpDate: '',
    internalNotes: 'Nota inicial',
    complianceJson: '',
    portalEnabled: false,
  });
  assert.deepEqual(patch, {});
});

test('buildCollaboratorDiffPatch includes only changed fields and nulls cleared optional fields', () => {
  const collab = makeCollaborator({ taxId: 'B12345678', defaultCommissionPercent: 8 });
  const patch = buildCollaboratorDiffPatch(collab, {
    status: 'activo',
    provinces: 'Madrid, Málaga',
    specialties: collab.specialties,
    entityType: '',
    monthlyCapacity: '',
    website: '',
    hasInsurance: true,
    insuranceExpiryDate: '',
    insuranceInsurer: '',
    insurancePolicyNumber: '',
    taxId: '',
    fiscalAddress: '',
    legalRepName: '',
    legalRepRole: '',
    legalRepId: '',
    verificationStatus: 'verificado',
    defaultCommissionPercent: 8,
    defaultFixedFee: null,
    customCommissionTiersJson: '',
    commissionEffectiveDate: '',
    commissionSpecialties: '',
    contractAccepted: false,
    contractAcceptedDate: '',
    nextFollowUpDate: '',
    internalNotes: 'Nota inicial',
    complianceJson: '',
    portalEnabled: false,
  });
  assert.deepEqual(patch, {
    provinces: 'Madrid, Málaga',
    taxId: null,
  });
});

test('serializeSentCollaborators round-trips and respects 3000 UTF-8 byte cap', () => {
  const normal = serializeSentCollaborators([
    {
      date: '2026-12-31',
      name: 'Reformas Colmenar',
      status: 'enviada',
      note: 'Visita pendiente en Tres Cantos',
    },
  ]);
  const parsed = parseSentCollaborators(normal);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Reformas Colmenar');
  assert.equal(parsed[0].status, 'enviada');

  const huge = serializeSentCollaborators(
    Array.from({ length: 80 }, (_, idx) => ({
      date: '2026-12-31',
      name: `Empresa Reformas España ${idx + 1}`,
      status: 'enviada' as const,
      note: 'Descripción con acentos ñáéíóú y presupuesto estimado muy detallado 🏗️',
    })),
  );
  assert.ok(getUtf8ByteLength(huge) <= 3000, `Expected <= 3000 UTF-8 bytes, got ${getUtf8ByteLength(huge)}`);
});

test('manifest-admin.webmanifest meets mobile standalone PWA requirements', () => {
  const manifestPath = path.resolve(process.cwd(), 'public/manifest-admin.webmanifest');
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
    id?: string;
    name?: string;
    short_name?: string;
    start_url?: string;
    scope?: string;
    display?: string;
    icons?: Array<{ src: string; sizes: string; purpose?: string }>;
    shortcuts?: Array<{ url: string }>;
  };

  assert.equal(raw.id, '/admin');
  assert.equal(raw.start_url, '/admin');
  assert.equal(raw.scope, '/');
  assert.equal(raw.display, 'standalone');
  assert.ok(raw.short_name && raw.short_name.length <= 12);
  assert.ok(raw.icons?.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(raw.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(raw.icons?.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(raw.shortcuts && raw.shortcuts.length >= 2);
});
