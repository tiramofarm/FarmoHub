import { getAdminDb } from '@/lib/firebase/admin';
import { ApiAuthError, type VerifiedCaller } from '@/middleware/auth-guard';
import { buildDefaultSubscriptionPlans } from '@/repositories/platform-ops.repository';
import { createDefaultTenantRoles } from './rbac-presets';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import type {
  PlatformSettings,
  Tenant,
  TenantMembership,
  UserProfile,
  WorkspaceSettings,
} from '@/types/domain';

import { getValidEmailEnv } from '@/lib/env';

export const PRIMARY_TENANT_ID = 'tiramo-farm';
export const APP_VERSION = '1.0.0';

export function getAuthorizedBootstrapEmail(): string {
  return getValidEmailEnv(
    process.env.PLATFORM_BOOTSTRAP_EMAIL,
    'PLATFORM_BOOTSTRAP_EMAIL',
    'tiramofarm@gmail.com'
  );
}

export async function executeAtomicFirstAdminBootstrap(caller: VerifiedCaller): Promise<{
  platformSettings: PlatformSettings;
  primaryTenant: Tenant;
  membership: TenantMembership;
}> {
  const allowedEmail = getAuthorizedBootstrapEmail();

  if (caller.email.toLowerCase() !== allowedEmail) {
    throw new ApiAuthError(
      403,
      'BOOTSTRAP_EMAIL_MISMATCH',
      `First Admin Bootstrap hanya dapat diklaim secara atomik oleh akun resmi yang ditetapkan (${allowedEmail}).`
    );
  }

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  const tenYearsIso = new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000).toISOString();

  const platformRef = db.collection('platformSettings').doc('global');
  const userRef = db.collection('users').doc(caller.uid);
  const tenantRef = db.collection('tenants').doc(PRIMARY_TENANT_ID);
  const membershipRef = db
    .collection('tenantMemberships')
    .doc(`${PRIMARY_TENANT_ID}_${caller.uid}`);
  const settingsRef = tenantRef.collection('settings').doc('workspace');
  const auditRef = tenantRef.collection('activityLogs').doc();

  const roles = createDefaultTenantRoles(PRIMARY_TENANT_ID, nowIso);

  const result = await db.runTransaction(async (tx) => {
    const existingPlatform = await tx.get(platformRef);
    if (existingPlatform.exists && existingPlatform.data()?.bootstrapCompleted === true) {
      throw new ApiAuthError(
        409,
        'BOOTSTRAP_ALREADY_COMPLETED',
        'Platform Owner sudah terbentuk sebelumnya. Mekanisme bootstrap pertama telah dinonaktifkan secara permanen.'
      );
    }

    const platformSettings: PlatformSettings = {
      bootstrapCompleted: true,
      platformOwnerUid: caller.uid,
      platformOwnerEmail: caller.email,
      primaryTenantId: PRIMARY_TENANT_ID,
      appVersion: APP_VERSION,
      timezone: 'Asia/Jakarta',
      currency: 'IDR',
      allowExternalRegistrations: true,
      maintenanceNotice: '',
      supportContact: caller.email,
      defaultTrialDays: 365,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ownerUser: UserProfile = {
      uid: caller.uid,
      email: caller.email,
      displayName: caller.displayName,
      photoURL: caller.photoURL ?? '',
      isPlatformOwner: true,
      themePreference: 'system',
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const primaryTenant: Tenant = {
      tenantId: PRIMARY_TENANT_ID,
      businessName: 'Tiramo Farm',
      ownerUid: caller.uid,
      ownerEmail: caller.email,
      status: 'active',
      isPrimaryWorkspace: true,
      planId: 'platform-owner-primary',
      subscriptionStatus: 'active',
      startDate: nowIso,
      endDate: tenYearsIso,
      driveConnected: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const membershipData: Omit<TenantMembership, 'id'> = {
      tenantId: PRIMARY_TENANT_ID,
      uid: caller.uid,
      email: caller.email,
      roleId: 'tenant_super_admin',
      roleName: 'Tenant Super Admin',
      status: 'active',
      dataScope: 'all',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const workspaceSettings: WorkspaceSettings = {
      tenantId: PRIMARY_TENANT_ID,
      businessName: 'Tiramo Farm',
      address: '',
      phone: '',
      email: caller.email,
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      invoicePrefix: 'INV-TF',
      updatedAt: nowIso,
    };

    tx.set(platformRef, platformSettings);
    tx.set(userRef, ownerUser, { merge: true });
    tx.set(tenantRef, primaryTenant);
    tx.set(membershipRef, membershipData);
    tx.set(settingsRef, workspaceSettings);

    const defaultPlans = buildDefaultSubscriptionPlans(nowIso);
    for (const plan of defaultPlans) {
      tx.set(db.collection('subscriptionPlans').doc(plan.planId), plan, { merge: true });
    }

    for (const role of roles) {
      const roleRef = tenantRef.collection('roles').doc(role.roleId);
      tx.set(roleRef, role);
    }

    tx.set(auditRef, {
      tenantId: PRIMARY_TENANT_ID,
      actorUid: caller.uid,
      actorEmail: caller.email,
      activity: 'First Admin Bootstrap berhasil — Platform Owner & workspace Tiramo Farm terbentuk',
      module: 'platform',
      entityRef: PRIMARY_TENANT_ID,
      status: 'success',
      createdAt: nowIso,
    });

    return {
      platformSettings,
      primaryTenant,
      membership: { id: membershipRef.id, ...membershipData },
    };
  });

  await recordSparkQuotaUsage(PRIMARY_TENANT_ID, {
    reads: 1,
    writes: 9 + roles.length,
    bytes: 7168,
  });

  return result;
}
