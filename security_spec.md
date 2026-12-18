# FARMO HUB — Phase 1 Security Specification (Payload-First Security TDD)

## 1. Data Invariants

1. **Default-Deny Catch-All**: Every Firestore path not explicitly matched is denied for all reads and writes.
2. **Email Verification Gate**: All authenticated writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Atomic Bootstrap Lock**: `/platformSettings/global` can only be created once by the verified Platform Owner (`tiramofarm@gmail.com`) and can never be deleted or overwritten by non-Platform Owners.
4. **Strict Tenant Isolation**: Every subcollection document under `/tenants/{tenantId}/...` requires an active `tenantMemberships/{tenantId}_{uid}` record matching the caller's UID, AND the document's `tenantId` field must strictly match the `{tenantId}` path parameter and remain immutable after creation.
5. **PII Protection**: `/users/{uid}` contains PII (`email`); reads are restricted exclusively to the owner (`request.auth.uid == uid`) or the verified Platform Owner.
6. **Anti-Privilege Escalation**: Regular users cannot set `isPlatformOwner: true` on `/users/{uid}`, cannot create/modify `/tenantMemberships` to grant themselves roles, and cannot modify `/tenants/{tenantId}/roles`.
7. **Immutable Audit Trail**: `/tenants/{tenantId}/activityLogs/{logId}` is strictly append-only; `update` and `delete` are permanently denied for all client SDK callers.
8. **Server-Only Secrets Isolation**: `/tenants/{tenantId}/driveIntegration/{docId}` (encrypted OAuth refresh tokens) is completely denied (`allow read, write: if false`) to all client SDK callers and accessible exclusively via server-side Firebase Admin SDK.
9. **Path ID & Payload Boundary Guard**: Every single-document ID must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces explicit `.size()` bounds, and timestamps use `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Malicious Payload / Action | Expected Result |
|---|---|---|---|---|
| 1 | **Privilege Escalation (Platform Owner)** | `/users/{attackerUid}` (create) | `{ uid, email, displayName, isPlatformOwner: true, themePreference: "light", status: "active", createdAt, updatedAt }` | `PERMISSION_DENIED` |
| 2 | **Shadow Field Injection** | `/users/{attackerUid}` (update) | `{ themePreference: "dark", isPlatformOwner: true, shadowFlag: 1, updatedAt }` | `PERMISSION_DENIED` |
| 3 | **Email Spoofing (Unverified)** | `/platformSettings/global` (create) | `email: "tiramofarm@gmail.com"` with `email_verified: false` | `PERMISSION_DENIED` |
| 4 | **PII Cross-User Read** | `/users/{victimUid}` (get) | Authenticated non-owner reads another user's email | `PERMISSION_DENIED` |
| 5 | **Cross-Tenant Data Read** | `/tenants/tiramo-farm/roles/super-admin` (get) | Active member of `tenant-a` reads `tiramo-farm` role | `PERMISSION_DENIED` |
| 6 | **Cross-Tenant ID Injection** | `/tenants/tenant-a/activityLogs/log1` (create) | Member of `tenant-a` writes `{ tenantId: "tiramo-farm", ... }` | `PERMISSION_DENIED` |
| 7 | **Audit Log Tampering** | `/tenants/tenant-a/activityLogs/log1` (update/delete) | Tenant Super Admin attempts to edit or delete an audit log | `PERMISSION_DENIED` |
| 8 | **OAuth Secret Exfiltration** | `/tenants/tiramo-farm/driveIntegration/config` (get) | Any authenticated user (even Platform Owner via client SDK) reads Drive tokens | `PERMISSION_DENIED` |
| 9 | **Self-Assigned Membership** | `/tenantMemberships/tiramo-farm_{attackerUid}` (create) | Non-member creates active Super Admin membership for themselves | `PERMISSION_DENIED` |
| 10 | **Resource Poisoning (Oversized ID/String)** | `/tenantRegistrations/{200-char-id}` (create) | Document ID > 128 chars or `businessName` > 140 chars | `PERMISSION_DENIED` |
| 11 | **Registration State Shortcutting** | `/tenantRegistrations/reg1` (create) | Applicant submits registration with `status: "approved"` instead of `"pending"` | `PERMISSION_DENIED` |
| 12 | **Unscoped List Scraping** | `/tenantRegistrations` (list) | Non-owner queries collection without matching `applicantUid == request.auth.uid` | `PERMISSION_DENIED` |
| 13 | **Primary Workspace Deletion** | `/tenants/tiramo-farm` (delete) | Platform Owner attempts to delete `isPrimaryWorkspace == true` tenant | `PERMISSION_DENIED` |
| 14 | **Plan Catalog Tampering** | `/subscriptionPlans/starter-spark` (update) | Tenant member tries to edit plan pricing or `maxUsers` | `PERMISSION_DENIED` |
| 15 | **Subscription History Forgery** | `/tenantSubscriptions/sub1` (create/update) | Tenant Super Admin tries to fabricate a renewal record or alter history | `PERMISSION_DENIED` |
| 16 | **System Error Log Injection** | `/systemErrors/err1` (create) | Any client SDK caller attempts to inject fake error telemetry or read errors as non-owner | `PERMISSION_DENIED` |

