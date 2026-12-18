import { getAdminDb } from '@/lib/firebase/admin';
import { recordSparkQuotaUsage } from './quota.repository';
import type {
  PlatformGlobalSettingsInput,
  SubscriptionPlanUpsertInput,
} from '@/schemas/platform.schema';
import type {
  PlatformSettings,
  SubscriptionPlan,
  SystemErrorLog,
  TenantSubscriptionRecord,
} from '@/types/domain';

export function buildDefaultSubscriptionPlans(nowIso: string): SubscriptionPlan[] {
  return [
    {
      planId: 'starter-spark',
      name: 'Starter Kumbung',
      audience: 'Untuk budidaya skala rintisan (hingga 5 pengguna)',
      priceIdr: 0,
      durationDays: 90,
      maxUsers: 5,
      featuresSummary: 'Isolasi workspace penuh · Google Drive sendiri · 7 role bawaan',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      planId: 'growth-farm',
      name: 'Growth Farm',
      audience: 'Untuk usaha budidaya berkembang (hingga 20 pengguna)',
      priceIdr: 250000,
      durationDays: 365,
      maxUsers: 20,
      featuresSummary: 'Custom role tanpa batas · Backup terjadwal · Laporan keuangan lengkap',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      planId: 'enterprise-kumbung',
      name: 'Enterprise Multi-Kumbung',
      audience: 'Untuk kemitraan dan operasional banyak investor',
      priceIdr: 650000,
      durationDays: 365,
      maxUsers: 100,
      featuresSummary: 'Audit trail penuh · Multi-kumbung & multi-gudang · Analitik prioritas',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export async function listSubscriptionPlans(onlyActive = false): Promise<SubscriptionPlan[]> {
  const db = getAdminDb();
  let queryRef = db.collection('subscriptionPlans').limit(30);
  if (onlyActive) {
    queryRef = db.collection('subscriptionPlans').where('isActive', '==', true).limit(30);
  }
  const snap = await queryRef.get();
  await recordSparkQuotaUsage(null, { reads: Math.max(1, snap.size) });

  if (snap.empty) {
    return buildDefaultSubscriptionPlans(new Date().toISOString()).filter(
      (p) => !onlyActive || p.isActive
    );
  }

  return snap.docs
    .map((d) => d.data() as SubscriptionPlan)
    .sort((a, b) => a.priceIdr - b.priceIdr);
}

export async function upsertSubscriptionPlan(
  input: SubscriptionPlanUpsertInput
): Promise<SubscriptionPlan> {
  const db = getAdminDb();
  const ref = db.collection('subscriptionPlans').doc(input.planId);
  const existing = await ref.get();
  const nowIso = new Date().toISOString();

  const plan: SubscriptionPlan = {
    planId: input.planId,
    name: input.name,
    audience: input.audience,
    priceIdr: input.priceIdr,
    durationDays: input.durationDays,
    maxUsers: input.maxUsers,
    featuresSummary: input.featuresSummary,
    isActive: input.isActive,
    createdAt: existing.exists
      ? String((existing.data() as Partial<SubscriptionPlan>)?.createdAt || nowIso)
      : nowIso,
    updatedAt: nowIso,
  };

  await ref.set(plan, { merge: true });
  await recordSparkQuotaUsage(null, { reads: 1, writes: 1, bytes: 512 });
  return plan;
}

export async function recordTenantSubscription(
  record: Omit<TenantSubscriptionRecord, 'id'>
): Promise<TenantSubscriptionRecord> {
  const db = getAdminDb();
  const ref = db.collection('tenantSubscriptions').doc();
  await ref.set(record);
  await recordSparkQuotaUsage(record.tenantId, { writes: 1, bytes: 384 });
  return { id: ref.id, ...record };
}

export async function listTenantSubscriptions(
  tenantId: string,
  limitCount = 25
): Promise<TenantSubscriptionRecord[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenantSubscriptions')
    .where('tenantId', '==', tenantId)
    .limit(limitCount)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });

  return snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<TenantSubscriptionRecord, 'id'>),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function countTenantMembers(tenantId: string): Promise<number> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenantMemberships')
    .where('tenantId', '==', tenantId)
    .limit(200)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });
  return snap.size;
}

export async function recordSystemError(params: {
  tenantId?: string | null;
  module: string;
  code: string;
  safeMessage: string;
}): Promise<void> {
  try {
    const db = getAdminDb();
    const nowIso = new Date().toISOString();
    const cleanMessage = params.safeMessage
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
      .slice(0, 280);

    await db.collection('systemErrors').doc().set({
      tenantId: params.tenantId ?? null,
      module: params.module.slice(0, 64),
      code: params.code.slice(0, 64),
      safeMessage: cleanMessage,
      status: 'open',
      createdAt: nowIso,
    });
    await recordSparkQuotaUsage(params.tenantId ?? null, { writes: 1, bytes: 320 });
  } catch {
    // Error logging must never crash the request handler
  }
}

export async function listSystemErrors(limitCount = 50): Promise<SystemErrorLog[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('systemErrors')
    .orderBy('createdAt', 'desc')
    .limit(limitCount)
    .get();
  await recordSparkQuotaUsage(null, { reads: Math.max(1, snap.size) });

  return snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Omit<SystemErrorLog, 'id'>),
  }));
}

export async function updateSystemErrorStatus(
  errorId: string,
  status: 'open' | 'resolved',
  actorUid: string
): Promise<void> {
  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  await db.collection('systemErrors').doc(errorId).update({
    status,
    resolvedBy: status === 'resolved' ? actorUid : '',
    resolvedAt: status === 'resolved' ? nowIso : '',
  });
  await recordSparkQuotaUsage(null, { writes: 1 });
}

export async function updatePlatformGlobalSettings(
  input: PlatformGlobalSettingsInput
): Promise<PlatformSettings> {
  const db = getAdminDb();
  const ref = db.collection('platformSettings').doc('global');
  const nowIso = new Date().toISOString();

  await ref.set(
    {
      allowExternalRegistrations: input.allowExternalRegistrations,
      maintenanceNotice: input.maintenanceNotice,
      supportContact: input.supportContact,
      defaultTrialDays: input.defaultTrialDays,
      updatedAt: nowIso,
    },
    { merge: true }
  );

  const updatedSnap = await ref.get();
  await recordSparkQuotaUsage(null, { reads: 1, writes: 1 });
  return updatedSnap.data() as PlatformSettings;
}
