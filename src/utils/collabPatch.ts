import type { CollaboratorEntityType, CollaboratorRecord, CollaboratorStatus } from '../services/collaboratorsStore';

export interface CollaboratorDraftInput {
  status: CollaboratorStatus;
  provinces: string;
  specialties: string;
  entityType: CollaboratorEntityType | '';
  monthlyCapacity: string;
  website: string;
  hasInsurance: boolean;
  insuranceExpiryDate: string;
  insuranceInsurer: string;
  insurancePolicyNumber: string;
  taxId: string;
  fiscalAddress: string;
  legalRepName: string;
  legalRepRole: string;
  legalRepId: string;
  verificationStatus: 'pendiente' | 'verificado' | 'incompleto' | 'suspendido';
  defaultCommissionPercent: number | null;
  defaultFixedFee: number | null;
  customCommissionTiersJson: string;
  commissionEffectiveDate: string;
  commissionSpecialties: string;
  contractAccepted: boolean;
  contractAcceptedDate: string;
  nextFollowUpDate: string;
  internalNotes: string;
  complianceJson: string;
  portalEnabled: boolean;
}

export interface CollaboratorPatchPayload {
  status?: CollaboratorStatus;
  internalNotes?: string;
  provinces?: string;
  specialties?: string;
  website?: string | null;
  entityType?: CollaboratorEntityType | null;
  monthlyCapacity?: string | null;
  hasInsurance?: boolean | null;
  insuranceExpiryDate?: string | null;
  insuranceInsurer?: string | null;
  insurancePolicyNumber?: string | null;
  taxId?: string | null;
  fiscalAddress?: string | null;
  legalRepName?: string | null;
  legalRepRole?: string | null;
  legalRepId?: string | null;
  verificationStatus?: 'pendiente' | 'verificado' | 'incompleto' | 'suspendido' | null;
  complianceJson?: string | null;
  portalEnabled?: boolean | null;
  defaultCommissionPercent?: number | null;
  defaultFixedFee?: number | null;
  customCommissionTiersJson?: string | null;
  commissionEffectiveDate?: string | null;
  commissionSpecialties?: string | null;
  contractAccepted?: boolean | null;
  contractAcceptedDate?: string | null;
  nextFollowUpDate?: string | null;
}

/**
 * Builds a minimal Firestore update patch containing only fields that actually changed
 * relative to the persisted collaborator record, using `null` to clear optional fields.
 */
export function buildCollaboratorDiffPatch(
  collab: CollaboratorRecord,
  draft: CollaboratorDraftInput,
): CollaboratorPatchPayload {
  const patch: CollaboratorPatchPayload = {};

  if (draft.status !== collab.status) patch.status = draft.status;
  if (draft.provinces.trim() !== (collab.provinces || '').trim()) {
    patch.provinces = draft.provinces.trim();
  }
  if (draft.specialties.trim() !== (collab.specialties || '').trim()) {
    patch.specialties = draft.specialties.trim();
  }
  if ((draft.entityType || '') !== (collab.entityType || '')) {
    patch.entityType = draft.entityType || null;
  }
  if (draft.monthlyCapacity.trim() !== (collab.monthlyCapacity || '').trim()) {
    patch.monthlyCapacity = draft.monthlyCapacity.trim() || null;
  }
  if (draft.website.trim() !== (collab.website || '').trim()) {
    patch.website = draft.website.trim() || null;
  }
  if (Boolean(draft.hasInsurance) !== Boolean(collab.hasInsurance)) {
    patch.hasInsurance = draft.hasInsurance;
  }
  if ((draft.insuranceExpiryDate || '') !== (collab.insuranceExpiryDate || '')) {
    patch.insuranceExpiryDate = draft.insuranceExpiryDate || null;
  }
  if (draft.insuranceInsurer.trim() !== (collab.insuranceInsurer || '').trim()) {
    patch.insuranceInsurer = draft.insuranceInsurer.trim() || null;
  }
  if (draft.insurancePolicyNumber.trim() !== (collab.insurancePolicyNumber || '').trim()) {
    patch.insurancePolicyNumber = draft.insurancePolicyNumber.trim() || null;
  }
  if (draft.taxId.trim() !== (collab.taxId || '').trim()) {
    patch.taxId = draft.taxId.trim() || null;
  }
  if (draft.fiscalAddress.trim() !== (collab.fiscalAddress || '').trim()) {
    patch.fiscalAddress = draft.fiscalAddress.trim() || null;
  }
  if (draft.legalRepName.trim() !== (collab.legalRepName || '').trim()) {
    patch.legalRepName = draft.legalRepName.trim() || null;
  }
  if (draft.legalRepRole.trim() !== (collab.legalRepRole || '').trim()) {
    patch.legalRepRole = draft.legalRepRole.trim() || null;
  }
  if (draft.legalRepId.trim() !== (collab.legalRepId || '').trim()) {
    patch.legalRepId = draft.legalRepId.trim() || null;
  }
  if (draft.verificationStatus !== (collab.verificationStatus || 'pendiente')) {
    patch.verificationStatus = draft.verificationStatus;
  }
  if ((draft.defaultCommissionPercent ?? null) !== (collab.defaultCommissionPercent ?? null)) {
    patch.defaultCommissionPercent = draft.defaultCommissionPercent;
  }
  if ((draft.defaultFixedFee ?? null) !== (collab.defaultFixedFee ?? null)) {
    patch.defaultFixedFee = draft.defaultFixedFee;
  }
  if ((draft.customCommissionTiersJson || '') !== (collab.customCommissionTiersJson || '')) {
    patch.customCommissionTiersJson = draft.customCommissionTiersJson || null;
  }
  if ((draft.commissionEffectiveDate || '') !== (collab.commissionEffectiveDate || '')) {
    patch.commissionEffectiveDate = draft.commissionEffectiveDate || null;
  }
  if (draft.commissionSpecialties.trim() !== (collab.commissionSpecialties || '').trim()) {
    patch.commissionSpecialties = draft.commissionSpecialties.trim() || null;
  }
  if (Boolean(draft.contractAccepted) !== Boolean(collab.contractAccepted)) {
    patch.contractAccepted = draft.contractAccepted;
  }
  if ((draft.contractAcceptedDate || '') !== (collab.contractAcceptedDate || '')) {
    patch.contractAcceptedDate = draft.contractAcceptedDate || null;
  }
  if ((draft.nextFollowUpDate || '') !== (collab.nextFollowUpDate || '')) {
    patch.nextFollowUpDate = draft.nextFollowUpDate || null;
  }
  if (draft.internalNotes !== (collab.internalNotes || '')) {
    patch.internalNotes = draft.internalNotes;
  }
  if ((draft.complianceJson || '') !== (collab.complianceJson || '')) {
    patch.complianceJson = draft.complianceJson || null;
  }
  if (Boolean(draft.portalEnabled) !== Boolean(collab.portalEnabled)) {
    patch.portalEnabled = draft.portalEnabled;
  }

  return patch;
}
