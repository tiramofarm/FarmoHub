import { getAdminDb } from '@/lib/firebase/admin';
import type {
  PlatformSettings,
  Tenant,
  TenantMembership,
  TenantRegistration,
  UserProfile,
} from '@/types/domain';
import type { ActivityLog, RoleDefinition } from '@/types/rbac';
import { recordSparkQuotaUsage } from './quota.repository';

export async function getPlatformSettings(): Promise<PlatformSettings | null> {
  const db = getAdminDb();
  const snap = await db.collection('platformSettings').doc('global').get();
  if (!snap.exists) return null;
  return snap.data() as PlatformSettings;
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getAdminDb();
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return null;
  return snap.data() as UserProfile;
}

export async function upsertUserProfile(profile: UserProfile): Promise<void> {
  const db = getAdminDb();
  await db.collection('users').doc(profile.uid).set(profile, { merge: true });
  await recordSparkQuotaUsage(null, { writes: 1, bytes: 512 });
}

export async function listUserMemberships(uid: string): Promise<TenantMembership[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenantMemberships')
    .where('uid', '==', uid)
    .limit(25)
    .get();

  await recordSparkQuotaUsage(null, { reads: Math.max(1, snap.size) });
  return snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<TenantMembership, 'id'>),
  }));
}

export async function getTenantMembership(
  tenantId: string,
  uid: string
): Promise<TenantMembership | null> {
  const db = getAdminDb();
  const membershipId = `${tenantId}_${uid}`;
  const snap = await db.collection('tenantMemberships').doc(membershipId).get();
  if (!snap.exists) return null;
  const data = snap.data() as Omit<TenantMembership, 'id'>;
  if (data.tenantId !== tenantId || data.uid !== uid) {
    return null;
  }
  return { id: snap.id, ...data };
}

export async function getTenantById(tenantId: string): Promise<Tenant | null> {
  const db = getAdminDb();
  const snap = await db.collection('tenants').doc(tenantId).get();
  if (!snap.exists) return null;
  return snap.data() as Tenant;
}

export async function listAllTenants(limitCount = 100): Promise<Tenant[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenants')
    .orderBy('createdAt', 'desc')
    .limit(limitCount)
    .get();
  await recordSparkQuotaUsage(null, { reads: Math.max(1, snap.size) });
  return snap.docs.map((doc) => doc.data() as Tenant);
}

export async function listRegistrations(
  filter?: { applicantUid?: string; limitCount?: number }
): Promise<TenantRegistration[]> {
  const db = getAdminDb();
  const limitCount = filter?.limitCount ?? 50;
  let queryRef = db.collection('tenantRegistrations').limit(limitCount);
  if (filter?.applicantUid) {
    queryRef = db
      .collection('tenantRegistrations')
      .where('applicantUid', '==', filter.applicantUid)
      .limit(limitCount);
  }
  const snap = await queryRef.get();
  await recordSparkQuotaUsage(null, { reads: Math.max(1, snap.size) });
  return snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<TenantRegistration, 'id'>),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function getTenantRole(
  tenantId: string,
  roleId: string
): Promise<RoleDefinition | null> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenants')
    .doc(tenantId)
    .collection('roles')
    .doc(roleId)
    .get();
  if (!snap.exists) return null;
  const role = snap.data() as RoleDefinition;
  if (role.tenantId !== tenantId) return null;
  return role;
}

export async function listTenantRoles(tenantId: string): Promise<RoleDefinition[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenants')
    .doc(tenantId)
    .collection('roles')
    .limit(50)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });
  return snap.docs
    .map((d) => d.data() as RoleDefinition)
    .filter((role) => role.tenantId === tenantId);
}

export async function appendActivityLog(
  entry: Omit<ActivityLog, 'id'>
): Promise<ActivityLog> {
  const db = getAdminDb();
  const ref = db
    .collection('tenants')
    .doc(entry.tenantId)
    .collection('activityLogs')
    .doc();
  await ref.set(entry);
  await recordSparkQuotaUsage(entry.tenantId, { writes: 1, bytes: 384 });
  return { id: ref.id, ...entry };
}

export async function writeActivityLog(
  entry: Omit<ActivityLog, 'id' | 'createdAt' | 'entityRef' | 'status'> & {
    entityRef?: string;
    status?: ActivityLog['status'];
    createdAt?: string;
  }
): Promise<ActivityLog> {
  return appendActivityLog({
    tenantId: entry.tenantId,
    actorUid: entry.actorUid,
    actorEmail: entry.actorEmail,
    activity: entry.activity,
    module: entry.module,
    entityRef: entry.entityRef ?? '-',
    status: entry.status ?? 'success',
    createdAt: entry.createdAt ?? new Date().toISOString(),
  });
}

export async function listTenantActivityLogs(
  tenantId: string,
  limitCount = 25
): Promise<ActivityLog[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenants')
    .doc(tenantId)
    .collection('activityLogs')
    .orderBy('createdAt', 'desc')
    .limit(limitCount)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });
  return snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<ActivityLog, 'id'>),
    }))
    .filter((log) => log.tenantId === tenantId);
}
