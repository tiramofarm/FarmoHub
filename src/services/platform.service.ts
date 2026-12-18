import { getAdminDb } from '@/lib/firebase/admin';
import { ApiAuthError, type VerifiedCaller } from '@/middleware/auth-guard';
import {
  countTenantMembers,
  listTenantSubscriptions,
  recordTenantSubscription,
} from '@/repositories/platform-ops.repository';
import {
  appendActivityLog,
  getPlatformSettings,
  getTenantById,
  listTenantActivityLogs,
} from '@/repositories/platform.repository';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import { createDefaultTenantRoles } from './rbac-presets';
import { PRIMARY_TENANT_ID } from './bootstrap.service';
import { slugifyTenantName } from '@/utils/format';
import type {
  DeleteTenantInput,
  ReviewRegistrationInput,
  TenantRegistrationInput,
  UpdateTenantStatusInput,
} from '@/schemas/platform.schema';
import type {
  Tenant,
  TenantMembership,
  TenantRegistration,
  TenantSubscriptionRecord,
  WorkspaceSettings,
} from '@/types/domain';
import type { ActivityLog } from '@/types/rbac';

export async function submitTenantRegistration(
  caller: VerifiedCaller,
  input: TenantRegistrationInput
): Promise<TenantRegistration> {
  const settings = await getPlatformSettings();
  if (settings && settings.allowExternalRegistrations === false) {
    throw new ApiAuthError(
      403,
      'REGISTRATION_CLOSED',
      'Pendaftaran tenant eksternal sedang ditutup sementara oleh Platform Owner.'
    );
  }

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  const ref = db.collection('tenantRegistrations').doc();

  const record: Omit<TenantRegistration, 'id'> = {
    businessName: input.businessName,
    ownerName: input.ownerName,
    email: caller.email,
    contactPhone: input.contactPhone,
    requestedPlanId: input.requestedPlanId,
    applicantUid: caller.uid,
    status: 'pending',
    notes: input.notes ?? '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await ref.set(record);
  await recordSparkQuotaUsage(null, { writes: 1, bytes: 512 });
  return { id: ref.id, ...record };
}

export async function reviewTenantRegistration(
  owner: VerifiedCaller,
  input: ReviewRegistrationInput
): Promise<{ registrationStatus: 'approved' | 'rejected'; createdTenantId?: string }> {
  const db = getAdminDb();
  const regRef = db.collection('tenantRegistrations').doc(input.registrationId);
  const nowIso = new Date().toISOString();

  if (input.action === 'reject') {
    await db.runTransaction(async (tx) => {
      const regSnap = await tx.get(regRef);
      if (!regSnap.exists) {
        throw new ApiAuthError(404, 'REGISTRATION_NOT_FOUND', 'Permohonan registrasi tidak ditemukan.');
      }
      const reg = regSnap.data() as Omit<TenantRegistration, 'id'>;
      if (reg.status !== 'pending') {
        throw new ApiAuthError(409, 'ALREADY_REVIEWED', 'Permohonan registrasi sudah diproses sebelumnya.');
      }

      tx.update(regRef, {
        status: 'rejected',
        rejectionReason: input.rejectionReason || 'Tidak memenuhi kriteria aktivasi saat ini.',
        reviewedBy: owner.uid,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      });
    });

    await recordSparkQuotaUsage(null, { reads: 1, writes: 1 });
    return { registrationStatus: 'rejected' };
  }

  const result = await db.runTransaction(async (tx) => {
    const regSnap = await tx.get(regRef);
    if (!regSnap.exists) {
      throw new ApiAuthError(404, 'REGISTRATION_NOT_FOUND', 'Permohonan registrasi tidak ditemukan.');
    }
    const reg = regSnap.data() as Omit<TenantRegistration, 'id'>;
    if (reg.status !== 'pending') {
      throw new ApiAuthError(409, 'ALREADY_REVIEWED', 'Permohonan registrasi sudah diproses sebelumnya.');
    }

    const baseSlug = input.tenantSlug || slugifyTenantName(reg.businessName) || `tenant-${Date.now()}`;
    if (baseSlug === PRIMARY_TENANT_ID) {
      throw new ApiAuthError(
        409,
        'RESERVED_TENANT_ID',
        'ID workspace "tiramo-farm" dicadangkan khusus untuk workspace utama Platform Owner.'
      );
    }

    const tenantRef = db.collection('tenants').doc(baseSlug);
    const existingTenant = await tx.get(tenantRef);
    if (existingTenant.exists) {
      throw new ApiAuthError(
        409,
        'TENANT_ID_EXISTS',
        `ID workspace "${baseSlug}" sudah digunakan. Tentukan slug tenant lain.`
      );
    }

    const durationDays = input.durationDays ?? 365;
    const endDateIso = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

    const newTenant: Tenant = {
      tenantId: baseSlug,
      businessName: reg.businessName,
      ownerUid: reg.applicantUid,
      ownerEmail: reg.email,
      status: 'active',
      isPrimaryWorkspace: false,
      planId: reg.requestedPlanId,
      subscriptionStatus: 'active',
      startDate: nowIso,
      endDate: endDateIso,
      driveConnected: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const membershipRef = db
      .collection('tenantMemberships')
      .doc(`${baseSlug}_${reg.applicantUid}`);
    const membershipData: Omit<TenantMembership, 'id'> = {
      tenantId: baseSlug,
      uid: reg.applicantUid,
      email: reg.email,
      roleId: 'tenant_super_admin',
      roleName: 'Tenant Super Admin',
      status: 'active',
      dataScope: 'all',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const settings: WorkspaceSettings = {
      tenantId: baseSlug,
      businessName: reg.businessName,
      address: '',
      phone: reg.contactPhone,
      email: reg.email,
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      invoicePrefix: 'INV',
      updatedAt: nowIso,
    };

    const roles = createDefaultTenantRoles(baseSlug, nowIso);

    tx.update(regRef, {
      status: 'approved',
      reviewedBy: owner.uid,
      reviewedAt: nowIso,
      updatedAt: nowIso,
    });
    tx.set(tenantRef, newTenant);
    tx.set(membershipRef, membershipData);
    tx.set(tenantRef.collection('settings').doc('workspace'), settings);
    for (const role of roles) {
      tx.set(tenantRef.collection('roles').doc(role.roleId), role);
    }
    tx.set(tenantRef.collection('activityLogs').doc(), {
      tenantId: baseSlug,
      actorUid: owner.uid,
      actorEmail: owner.email,
      activity: `Workspace "${reg.businessName}" disetujui dan diaktifkan (${durationDays} hari)`,
      module: 'platform',
      entityRef: baseSlug,
      status: 'success',
      createdAt: nowIso,
    });

    return { tenantId: baseSlug, planId: reg.requestedPlanId, endDateIso, durationDays };
  });

  await recordTenantSubscription({
    tenantId: result.tenantId,
    planId: result.planId,
    startDate: nowIso,
    endDate: result.endDateIso,
    status: 'active',
    actionType: 'initial_activation',
    actorUid: owner.uid,
    actorEmail: owner.email,
    notes: `Aktivasi awal tenant (${result.durationDays} hari)`,
    createdAt: nowIso,
  });

  await recordSparkQuotaUsage(result.tenantId, { reads: 2, writes: 13, bytes: 5632 });
  return { registrationStatus: 'approved', createdTenantId: result.tenantId };
}

export async function updateTenantLifecycle(
  owner: VerifiedCaller,
  input: UpdateTenantStatusInput
): Promise<Tenant> {
  const db = getAdminDb();
  const tenantRef = db.collection('tenants').doc(input.tenantId);
  const nowIso = new Date().toISOString();

  const outcome = await db.runTransaction(async (tx) => {
    const snap = await tx.get(tenantRef);
    if (!snap.exists) {
      throw new ApiAuthError(404, 'TENANT_NOT_FOUND', 'Workspace tenant tidak ditemukan.');
    }
    const tenant = snap.data() as Tenant;

    if (tenant.isPrimaryWorkspace && input.action === 'suspend') {
      throw new ApiAuthError(
        400,
        'PRIMARY_WORKSPACE_PROTECTED',
        'Workspace utama Tiramo Farm tidak dapat ditangguhkan.'
      );
    }

    const patch: Partial<Tenant> = { updatedAt: nowIso };
    let auditMessage = '';
    let subAction: TenantSubscriptionRecord['actionType'] = 'renewal';

    if (input.action === 'suspend') {
      patch.status = 'suspended';
      patch.subscriptionStatus = 'suspended';
      auditMessage = 'Workspace ditangguhkan oleh Platform Owner';
      subAction = 'suspension';
    } else if (input.action === 'activate') {
      patch.status = 'active';
      patch.subscriptionStatus = 'active';
      auditMessage = 'Workspace diaktifkan kembali oleh Platform Owner';
      subAction = 'reactivation';
    } else if (input.action === 'extend') {
      const days = input.extendDays ?? 30;
      const baseTime = Math.max(Date.now(), new Date(tenant.endDate).getTime());
      patch.endDate = new Date(baseTime + days * 24 * 60 * 60 * 1000).toISOString();
      patch.status = 'active';
      patch.subscriptionStatus = 'active';
      if (input.planId) patch.planId = input.planId;
      auditMessage = `Masa aktif workspace diperpanjang ${days} hari oleh Platform Owner`;
      subAction = 'renewal';
    } else if (input.action === 'update_subscription') {
      if (input.planId) patch.planId = input.planId;
      if (input.endDate) {
        patch.endDate = input.endDate;
        const isExpired = new Date(input.endDate).getTime() < Date.now();
        patch.status = isExpired ? 'expired' : 'active';
        patch.subscriptionStatus = isExpired ? 'expired' : 'active';
      }
      auditMessage = `Paket/masa aktif diperbarui (Paket: ${patch.planId ?? tenant.planId})`;
      subAction = 'plan_change';
    }

    tx.update(tenantRef, patch);
    tx.set(tenantRef.collection('activityLogs').doc(), {
      tenantId: tenant.tenantId,
      actorUid: owner.uid,
      actorEmail: owner.email,
      activity: auditMessage,
      module: 'platform',
      entityRef: tenant.tenantId,
      status: 'success',
      createdAt: nowIso,
    });

    return {
      updated: { ...tenant, ...patch },
      auditMessage,
      subAction,
    };
  });

  await recordTenantSubscription({
    tenantId: outcome.updated.tenantId,
    planId: outcome.updated.planId,
    startDate: outcome.updated.startDate,
    endDate: outcome.updated.endDate,
    status: outcome.updated.subscriptionStatus,
    actionType: outcome.subAction,
    actorUid: owner.uid,
    actorEmail: owner.email,
    notes: input.notes || outcome.auditMessage,
    createdAt: nowIso,
  });

  await recordSparkQuotaUsage(input.tenantId, { reads: 1, writes: 3 });
  return outcome.updated;
}

export async function getTenantInspectionDetails(tenantId: string): Promise<{
  tenant: Tenant;
  memberCount: number;
  subscriptions: TenantSubscriptionRecord[];
  recentLogs: ActivityLog[];
}> {
  const tenant = await getTenantById(tenantId);
  if (!tenant) {
    throw new ApiAuthError(404, 'TENANT_NOT_FOUND', 'Workspace tenant tidak ditemukan.');
  }

  const [memberCount, subscriptions, recentLogs] = await Promise.all([
    countTenantMembers(tenantId),
    listTenantSubscriptions(tenantId, 20),
    listTenantActivityLogs(tenantId, 20),
  ]);

  return { tenant, memberCount, subscriptions, recentLogs };
}

export async function deleteTenantWithConfirmation(
  owner: VerifiedCaller,
  input: DeleteTenantInput
): Promise<{ deletedTenantId: string; removedMemberships: number }> {
  if (input.tenantId !== input.confirmTenantId) {
    throw new ApiAuthError(
      400,
      'CONFIRMATION_MISMATCH',
      'Konfirmasi ID workspace tidak cocok. Ketik ulang tenantId secara tepat untuk melanjutkan.'
    );
  }

  if (input.tenantId === PRIMARY_TENANT_ID) {
    throw new ApiAuthError(
      403,
      'PRIMARY_WORKSPACE_PROTECTED',
      'Workspace utama Tiramo Farm dilindungi permanen dan tidak dapat dihapus.'
    );
  }

  const db = getAdminDb();
  const tenantRef = db.collection('tenants').doc(input.tenantId);
  const tenantSnap = await tenantRef.get();
  if (!tenantSnap.exists) {
    throw new ApiAuthError(404, 'TENANT_NOT_FOUND', 'Workspace tenant tidak ditemukan.');
  }
  const tenant = tenantSnap.data() as Tenant;
  if (tenant.isPrimaryWorkspace) {
    throw new ApiAuthError(
      403,
      'PRIMARY_WORKSPACE_PROTECTED',
      'Workspace utama tidak dapat dihapus.'
    );
  }

  // Delete memberships for this tenant only — NEVER delete global Firebase Auth accounts
  const membershipsSnap = await db
    .collection('tenantMemberships')
    .where('tenantId', '==', input.tenantId)
    .limit(400)
    .get();

  const rolesSnap = await tenantRef.collection('roles').limit(100).get();
  const settingsSnap = await tenantRef.collection('settings').limit(20).get();
  const logsSnap = await tenantRef.collection('activityLogs').limit(200).get();

  const batch = db.batch();
  for (const doc of membershipsSnap.docs) batch.delete(doc.ref);
  for (const doc of rolesSnap.docs) batch.delete(doc.ref);
  for (const doc of settingsSnap.docs) batch.delete(doc.ref);
  for (const doc of logsSnap.docs) batch.delete(doc.ref);
  batch.delete(tenantRef);
  await batch.commit();

  const totalDeletes =
    1 + membershipsSnap.size + rolesSnap.size + settingsSnap.size + logsSnap.size;
  await recordSparkQuotaUsage(PRIMARY_TENANT_ID, { deletes: totalDeletes });

  await appendActivityLog({
    tenantId: PRIMARY_TENANT_ID,
    actorUid: owner.uid,
    actorEmail: owner.email,
    activity: `Tenant "${tenant.businessName}" (${input.tenantId}) dihapus oleh Platform Owner. Alasan: ${input.reason}`,
    module: 'platform',
    entityRef: input.tenantId,
    status: 'success',
    createdAt: new Date().toISOString(),
  });

  return {
    deletedTenantId: input.tenantId,
    removedMemberships: membershipsSnap.size,
  };
}
