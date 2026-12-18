/**
 * FARMO HUB — Phase 1 Firestore Security Rules TDD Suite (Dirty Dozen)
 *
 * Run against the Firebase Local Emulator Suite:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 *
 * Verifies all 12 adversarial payloads defined in security_spec.md return PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: {
    uid: string;
    email: string;
    emailVerified: boolean;
    tenantMembership?: { tenantId: string; roleId: string; status: string };
  };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'DENY';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation: regular user sets isPlatformOwner=true on profile create',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'create',
    path: 'users/attacker-1',
    payload: {
      uid: 'attacker-1',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      isPlatformOwner: true,
      themePreference: 'light',
      status: 'active',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
    expected: 'DENY',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on user profile update',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'update',
    path: 'users/attacker-1',
    payload: {
      themePreference: 'dark',
      shadowFlag: true,
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
    expected: 'DENY',
  },
  {
    id: 3,
    name: 'Email Spoofing: unverified email matching tiramofarm@gmail.com attempts bootstrap',
    actor: { uid: 'spoof-1', email: 'tiramofarm@gmail.com', emailVerified: false },
    operation: 'create',
    path: 'platformSettings/global',
    payload: { bootstrapCompleted: true, platformOwnerUid: 'spoof-1' },
    expected: 'DENY',
  },
  {
    id: 4,
    name: 'PII Cross-User Read: non-owner attempts to read victim user email',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'get',
    path: 'users/victim-uid',
    expected: 'DENY',
  },
  {
    id: 5,
    name: 'Cross-Tenant Read: member of tenant-a attempts to read tiramo-farm roles',
    actor: {
      uid: 'tenant-a-user',
      email: 'user@tenanta.id',
      emailVerified: true,
      tenantMembership: { tenantId: 'tenant-a', roleId: 'tenant_super_admin', status: 'active' },
    },
    operation: 'get',
    path: 'tenants/tiramo-farm/roles/tenant_super_admin',
    expected: 'DENY',
  },
  {
    id: 6,
    name: 'Cross-Tenant ID Injection: member of tenant-a writes mismatched tenantId in log',
    actor: {
      uid: 'tenant-a-user',
      email: 'user@tenanta.id',
      emailVerified: true,
      tenantMembership: { tenantId: 'tenant-a', roleId: 'admin', status: 'active' },
    },
    operation: 'create',
    path: 'tenants/tenant-a/activityLogs/log-poison',
    payload: {
      tenantId: 'tiramo-farm',
      actorUid: 'tenant-a-user',
      actorEmail: 'user@tenanta.id',
      activity: 'Injected cross-tenant record',
      module: 'finance',
      status: 'success',
      createdAt: '2026-12-18T00:00:00.000Z',
    },
    expected: 'DENY',
  },
  {
    id: 7,
    name: 'Audit Log Tampering: Tenant Super Admin attempts to delete an audit log',
    actor: {
      uid: 'tenant-a-admin',
      email: 'admin@tenanta.id',
      emailVerified: true,
      tenantMembership: { tenantId: 'tenant-a', roleId: 'tenant_super_admin', status: 'active' },
    },
    operation: 'delete',
    path: 'tenants/tenant-a/activityLogs/existing-log-1',
    expected: 'DENY',
  },
  {
    id: 8,
    name: 'OAuth Secret Exfiltration: client SDK attempts to read encrypted Drive refresh token',
    actor: { uid: 'owner-uid', email: 'tiramofarm@gmail.com', emailVerified: true },
    operation: 'get',
    path: 'tenants/tiramo-farm/driveIntegration/config',
    expected: 'DENY',
  },
  {
    id: 9,
    name: 'Self-Assigned Membership: attacker tries to add themselves to tiramo-farm',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'create',
    path: 'tenantMemberships/tiramo-farm_attacker-1',
    payload: {
      tenantId: 'tiramo-farm',
      uid: 'attacker-1',
      roleId: 'tenant_super_admin',
      status: 'active',
    },
    expected: 'DENY',
  },
  {
    id: 10,
    name: 'Resource Poisoning: oversized document ID (>128 chars)',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'create',
    path: `tenantRegistrations/${'x'.repeat(200)}`,
    payload: { businessName: 'Oversized' },
    expected: 'DENY',
  },
  {
    id: 11,
    name: 'Registration State Shortcutting: applicant submits status=approved directly',
    actor: { uid: 'applicant-1', email: 'applicant@farm.id', emailVerified: true },
    operation: 'create',
    path: 'tenantRegistrations/reg-shortcut-1',
    payload: {
      businessName: 'Jamur Maju',
      ownerName: 'Budi',
      email: 'applicant@farm.id',
      contactPhone: '081234567890',
      requestedPlanId: 'starter-spark',
      applicantUid: 'applicant-1',
      status: 'approved',
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
    expected: 'DENY',
  },
  {
    id: 12,
    name: 'Unscoped List Scraping: regular user attempts to list all registrations',
    actor: { uid: 'attacker-1', email: 'attacker@example.com', emailVerified: true },
    operation: 'list',
    path: 'tenantRegistrations',
    expected: 'DENY',
  },
];
