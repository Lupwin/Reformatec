# Reformatec — Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. **Strict PII Isolation**: Documents in `/leads/{leadId}` contain personal data (`name`, `phone`, `email`). No unauthenticated visitor or non-admin user may ever `get`, `list`, `update`, or `delete` any document in `/leads`.
2. **Verified Admin Gate**: Only a signed-in user with `request.auth.token.email_verified == true` and either `request.auth.token.email == 'reformatec01.es@gmail.com'` or an existing document at `/admins/$(request.auth.uid)` may read or mutate `/leads` or `/admins`.
3. **Atomic Bidirectional Reference Lock**:
   - Every `/leads/{leadId}` creation must atomically advance `/counters/leads_<year>` by exactly `+1` (or initialize it to `1` if missing).
   - Every `/counters/leads_<year>` increment must atomically create `/leads/<lastLeadId>` with matching `sequenceNumber`, `year`, and `createdAt == request.time`.
4. **Immutable Core Fields**: After creation, `referenceId`, `sequenceNumber`, `year`, `serviceType`, `location`, `surfaceM2`, `timeline`, `budget`, `description`, `name`, `phone`, `email`, `privacyAccepted`, and `createdAt` cannot be altered on `/leads/{leadId}` even by updates limited to admin workflow fields (`status`, `notes`, `collaboratorName`, `updatedAt`).
5. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Zero Shadow Fields**: Strict `keys().hasAll(...) && keys().hasOnly(...)` on create and `incoming().diff(existing()).affectedKeys().hasOnly(...)` on update.
7. **Path Hardening**: All document IDs (`leadId`, `counterId`, `adminId`) must satisfy `isValidId` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars). Counter IDs must additionally match `^leads_[0-9]{4}$`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Lead Read (`get /leads/lead_001`)**: Anonymous visitor tries to read a client's PII.
2. **Unauthenticated Lead List (`list /leads`)**: Scraper attempts to list all submitted leads.
3. **Email Spoofing (`get /leads/lead_001`)**: Signed-in user with `email: 'reformatec01.es@gmail.com'` and `email_verified: false`.
4. **Non-Admin Authenticated Read (`list /leads`)**: Signed-in Google user `other@gmail.com` with `email_verified: true`.
5. **Shadow Field Injection on Lead Create**: Valid lead payload plus `"isAdmin": true` or `"notes": "injected"`.
6. **Consent Bypass on Lead Create**: Lead payload with `"privacyAccepted": false`.
7. **Status Shortcutting on Lead Create**: Lead payload attempting `"status": "cerrado"` instead of `"nuevo"`.
8. **Orphan Lead Create (Broken Atomicity)**: Creating `/leads/lead_002` without incrementing `/counters/leads_2026` in the same transaction.
9. **Counter Inflation Attack (Broken Atomicity)**: Incrementing `/counters/leads_2026` `lastNumber` from `1` to `50`, or incrementing by `+1` without creating `/leads/<lastLeadId>`.
10. **ID Poisoning Attack**: Creating `/leads/` with a 200-character document ID or invalid characters (`lead$bad/id`).
11. **Value Poisoning & Type Tampering on Admin Update**: Updating `status` to `"deleted_invalid"` or setting `notes` to a 10,000-character string or non-string type.
12. **Self-Assigned Admin Escalation**: Non-admin signed-in user trying `setDoc('/admins/' + uid, { email, role: 'admin', createdAt })`.

## 3. Additional Red Team Checks
- **Immortal Field Override**: Trying to modify `createdAt`, `referenceId`, or `email` during an admin update.
- **Public Counter Enumeration**: Attempting `list /counters` without admin privileges.
- **Timestamp Forgery**: Providing a client date string or past timestamp instead of `serverTimestamp()` (`request.time`).

## 4. Extended Hardening Invariants (SIF/VeriFactu, RBAC & Portal)
1. **Atomic Invoice Sequences (`/invoiceCounters/{series}_{year}`)**:
   - Separate series (`ordinaria`, `rectificativa`) resetting per year.
   - `create` requires `lastNumber == 1`; `update` requires `lastNumber == existing().lastNumber + 1` with immutable `year` and `series`.
   - `delete` is unconditionally denied.
2. **Immutable Issued Invoices (`/invoices/{invoiceId}`)**:
   - `create` accepts only `status` in `['borrador', 'emitida']`.
   - `borrador` drafts have no sequential number, may be edited or deleted by `canManageBilling()`.
   - Once issued (`emitida`, `cobrada`, `rectificada`, `anulada`), fiscal fields (`invoiceNumber`, `series`, `issueDate`, `operationDate`, `itemsJson`, `baseAmount`, `vatRate`, `vatAmount`, `irpfRate`, `irpfAmount`, `totalAmount`, `chainIndex`, `previousHash`, `hash`, `sifVersion`, snapshots) are strictly immutable, status cannot revert from `anulada`/`rectificada` to `emitida`/`cobrada`, and `delete` is denied.
   - Corrections must be issued as linked `rectificativa` invoices (`total` or `parcial`).
3. **Private Settings Isolation (`/adminSettings/commissions` & `/adminSettings/operations`)**:
   - Commission tiers and launch rates live in `/adminSettings/commissions` (admin-only read, `canManageConfig()` write), never in public `siteConfig/public`.
   - `canEditOps()` may update only `waTemplatesJson` and `updatedAt` in `/adminSettings/operations`.
4. **Verified Audit Log Integrity (`/auditLogs/{logId}`)**:
   - Append-only (`update`/`delete` denied).
   - `actorEmail` must match `request.auth.token.email` (case-insensitive) and `actorRole` must match the caller's active role (`superadmin` for bootstrapped admin).
   - Supports `entityType` values including `'rgpd'` and `'backup'`.
5. **Role Separation (`leads`)**:
   - `lectura` has read-only access across admin collections.
   - `facturacion` can update only billing fields on `/leads` (`commissionStatus`, `commissionPaidDate`, `invoiceNumber`, `commissionBillingType`, `commissionPaymentsJson`, `commissionPaymentMethod`, `auditLogJson`, `updatedAt`).
6. **Public Flows Hardening**:
   - `/approvalTokens/{tokenId}` enforces server-side expiration (`request.time <= existing().expiresAt`) on unauthenticated approval/rejection updates.
   - `/portalSubmissions/{submissionId}` requires an active `/collaboratorPortals/{portalKey}` document matching the caller's `collaboratorId` and verified email.
