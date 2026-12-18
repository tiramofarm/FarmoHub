import { getAdminDb } from '@/lib/firebase/admin';
import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import {
  getTenantRole,
  listTenantActivityLogs,
  listTenantRoles,
  writeActivityLog,
} from '@/repositories/platform.repository';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import { createWorkspaceNotification, tenantCol } from '@/repositories/tenant-data.repository';
import type {
  memberInviteSchema,
  memberUpdateSchema,
  roleUpsertSchema,
} from '@/schemas/business.schema';
import type { TenantMemberRecord } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import type { z } from 'zod';

type MemberInviteInput = z.infer<typeof memberInviteSchema>;
type MemberUpdateInput = z.infer<typeof memberUpdateSchema>;
type RoleUpsertInput = z.infer<typeof roleUpsertSchema>;

export async function listTenantMembers(tenantId: string): Promise<TenantMemberRecord[]> {
  const db = getAdminDb();
  const snap = await db
    .collection('tenantMemberships')
    .where('tenantId', '==', tenantId)
    .limit(200)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });

  return snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Omit<TenantMemberRecord, 'id'>),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function activatePendingInvitesForUser(uid: string, email: string, displayName?: string) {
  const db = getAdminDb();
  const normalizedEmail = email.toLowerCase();
  const snap = await db
    .collection('tenantMemberships')
    .where('email', '==', normalizedEmail)
    .where('status', '==', 'invited')
    .limit(20)
    .get();

  if (snap.empty) return;
  const nowIso = new Date().toISOString();
  const batch = db.batch();

  for (const doc of snap.docs) {
    const data = doc.data() as Omit<TenantMemberRecord, 'id'>;
    const realDocId = `${data.tenantId}_${uid}`;
    if (doc.id !== realDocId) {
      batch.set(db.collection('tenantMemberships').doc(realDocId), {
        ...data,
        uid,
        displayName: displayName || data.displayName || normalizedEmail.split('@')[0],
        status: 'active',
        updatedAt: nowIso,
      });
      batch.delete(doc.ref);
    } else {
      batch.update(doc.ref, {
        uid,
        displayName: displayName || data.displayName || normalizedEmail.split('@')[0],
        status: 'active',
        updatedAt: nowIso,
      });
    }
  }

  await batch.commit();
  await recordSparkQuotaUsage(null, { reads: snap.size, writes: snap.size * 2 });
}

export async function inviteOrAddTenantMember(
  ctx: AuthorizedTenantContext,
  input: MemberInviteInput
): Promise<TenantMemberRecord> {
  const tenantId = ctx.tenant.tenantId;
  const role = await getTenantRole(tenantId, input.roleId);
  if (!role || !role.isActive) {
    throw new ApiAuthError(400, 'INVALID_ROLE', 'Role yang dipilih tidak ditemukan atau tidak aktif.');
  }

  // Only Tenant Super Admin can grant tenant_super_admin
  if (role.roleId === 'tenant_super_admin' && ctx.role.roleId !== 'tenant_super_admin') {
    throw new ApiAuthError(
      403,
      'PRIVILEGE_ESCALATION_BLOCKED',
      'Hanya Tenant Super Admin yang dapat menetapkan role Tenant Super Admin.'
    );
  }

  const db = getAdminDb();
  const existingUsers = await db
    .collection('users')
    .where('email', '==', input.email)
    .limit(1)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });

  const nowIso = new Date().toISOString();
  const matchedUser = existingUsers.empty ? null : existingUsers.docs[0];
  const uid = matchedUser ? matchedUser.id : `invited_${Buffer.from(input.email).toString('hex').slice(0, 24)}`;
  const docId = `${tenantId}_${uid}`;

  const existingMember = await db.collection('tenantMemberships').doc(docId).get();
  if (existingMember.exists) {
    throw new ApiAuthError(409, 'MEMBER_EXISTS', 'Email tersebut sudah terdaftar pada workspace ini.');
  }

  const record: Omit<TenantMemberRecord, 'id'> = {
    tenantId,
    uid,
    email: input.email,
    displayName:
      input.displayName ||
      (matchedUser?.data()?.displayName as string | undefined) ||
      input.email.split('@')[0],
    roleId: role.roleId,
    roleName: role.name,
    status: matchedUser ? 'active' : 'invited',
    dataScope: role.dataScope,
    ...(input.linkedInvestorId ? { linkedInvestorId: input.linkedInvestorId } : {}),
    ...(input.linkedEmployeeId ? { linkedEmployeeId: input.linkedEmployeeId } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await db.collection('tenantMemberships').doc(docId).set(record);
  await recordSparkQuotaUsage(tenantId, { writes: 1, bytes: 384 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan anggota ${input.email} dengan role ${role.name}`,
    module: 'users',
    entityRef: docId,
    status: 'success',
  });

  await createWorkspaceNotification(tenantId, {
    type: 'info',
    module: 'users',
    title: 'Anggota Baru Ditambahkan',
    message: `${input.email} bergabung dengan role ${role.name}.`,
    targetRoles: ['tenant_super_admin', 'admin'],
    targetUids: [],
  });

  return { id: docId, ...record };
}

export async function updateTenantMember(
  ctx: AuthorizedTenantContext,
  membershipId: string,
  input: MemberUpdateInput
): Promise<TenantMemberRecord> {
  const tenantId = ctx.tenant.tenantId;
  const db = getAdminDb();
  const ref = db.collection('tenantMemberships').doc(membershipId);
  const snap = await ref.get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });

  if (!snap.exists) {
    throw new ApiAuthError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan pada workspace ini.');
  }

  const current = snap.data() as Omit<TenantMemberRecord, 'id'>;
  if (current.tenantId !== tenantId) {
    throw new ApiAuthError(403, 'CROSS_TENANT_FORBIDDEN', 'Pelanggaran isolasi tenant ditolak.');
  }

  // Anti-privilege escalation: cannot modify own role/status
  if (current.uid === ctx.caller.uid && (input.roleId || input.status)) {
    throw new ApiAuthError(
      403,
      'SELF_MODIFICATION_BLOCKED',
      'Demi keamanan, Anda tidak dapat mengubah role atau status akun Anda sendiri.'
    );
  }

  let nextRoleId = current.roleId;
  let nextRoleName = current.roleName;
  let nextDataScope = current.dataScope;

  if (input.roleId && input.roleId !== current.roleId) {
    const targetRole = await getTenantRole(tenantId, input.roleId);
    if (!targetRole || !targetRole.isActive) {
      throw new ApiAuthError(400, 'INVALID_ROLE', 'Role tujuan tidak valid atau nonaktif.');
    }
    if (
      (targetRole.roleId === 'tenant_super_admin' || current.roleId === 'tenant_super_admin') &&
      ctx.role.roleId !== 'tenant_super_admin'
    ) {
      throw new ApiAuthError(
        403,
        'PRIVILEGE_ESCALATION_BLOCKED',
        'Hanya Tenant Super Admin yang dapat mengubah role Tenant Super Admin.'
      );
    }
    nextRoleId = targetRole.roleId;
    nextRoleName = targetRole.name;
    nextDataScope = targetRole.dataScope;
  }

  // Ensure at least one active tenant_super_admin remains
  if (
    current.roleId === 'tenant_super_admin' &&
    (nextRoleId !== 'tenant_super_admin' || input.status === 'disabled')
  ) {
    const members = await listTenantMembers(tenantId);
    const activeSuperAdmins = members.filter(
      (m) => m.roleId === 'tenant_super_admin' && m.status === 'active' && m.id !== membershipId
    );
    if (activeSuperAdmins.length === 0) {
      throw new ApiAuthError(
        400,
        'LAST_SUPER_ADMIN',
        'Workspace harus memiliki minimal satu Tenant Super Admin yang aktif.'
      );
    }
  }

  const nowIso = new Date().toISOString();
  const updated: Omit<TenantMemberRecord, 'id'> = {
    ...current,
    roleId: nextRoleId,
    roleName: nextRoleName,
    dataScope: nextDataScope,
    status: input.status ?? current.status,
    linkedInvestorId:
      input.linkedInvestorId !== undefined ? input.linkedInvestorId : current.linkedInvestorId,
    linkedEmployeeId:
      input.linkedEmployeeId !== undefined ? input.linkedEmployeeId : current.linkedEmployeeId,
    updatedAt: nowIso,
  };

  await ref.set(updated, { merge: true });
  await recordSparkQuotaUsage(tenantId, { writes: 1 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Memperbarui anggota ${current.email} (role: ${nextRoleName}, status: ${updated.status})`,
    module: 'users',
    entityRef: membershipId,
    status: 'success',
  });

  return { id: membershipId, ...updated };
}

export async function removeTenantMember(
  ctx: AuthorizedTenantContext,
  membershipId: string
): Promise<void> {
  const tenantId = ctx.tenant.tenantId;
  const db = getAdminDb();
  const ref = db.collection('tenantMemberships').doc(membershipId);
  const snap = await ref.get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });

  if (!snap.exists) {
    throw new ApiAuthError(404, 'MEMBER_NOT_FOUND', 'Keanggotaan tidak ditemukan.');
  }

  const current = snap.data() as Omit<TenantMemberRecord, 'id'>;
  if (current.tenantId !== tenantId) {
    throw new ApiAuthError(403, 'CROSS_TENANT_FORBIDDEN', 'Pelanggaran isolasi tenant ditolak.');
  }
  if (current.uid === ctx.caller.uid) {
    throw new ApiAuthError(403, 'SELF_REMOVE_BLOCKED', 'Anda tidak dapat mengeluarkan diri sendiri dari workspace.');
  }

  if (current.roleId === 'tenant_super_admin') {
    const members = await listTenantMembers(tenantId);
    const others = members.filter(
      (m) => m.roleId === 'tenant_super_admin' && m.status === 'active' && m.id !== membershipId
    );
    if (others.length === 0) {
      throw new ApiAuthError(400, 'LAST_SUPER_ADMIN', 'Tidak dapat mengeluarkan Tenant Super Admin terakhir.');
    }
  }

  // Delete ONLY tenant membership — NEVER delete global Firebase Auth account
  await ref.delete();
  await recordSparkQuotaUsage(tenantId, { deletes: 1 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mengeluarkan ${current.email} dari workspace (akun global tetap aman)`,
    module: 'users',
    entityRef: membershipId,
    status: 'success',
  });
}

export async function upsertTenantRole(
  ctx: AuthorizedTenantContext,
  input: RoleUpsertInput
): Promise<RoleDefinition> {
  const tenantId = ctx.tenant.tenantId;

  if (input.roleId === ctx.role.roleId && ctx.role.roleId !== 'tenant_super_admin') {
    throw new ApiAuthError(
      403,
      'SELF_ROLE_EDIT_BLOCKED',
      'Anda tidak dapat mengubah izin role Anda sendiri.'
    );
  }
  if (input.roleId === 'tenant_super_admin' && !input.isActive) {
    throw new ApiAuthError(400, 'SYSTEM_ROLE_LOCKED', 'Role Tenant Super Admin tidak dapat dinonaktifkan.');
  }

  const existing = await getTenantRole(tenantId, input.roleId);
  const nowIso = new Date().toISOString();

  const role: RoleDefinition = {
    tenantId,
    roleId: input.roleId,
    name: input.name,
    description: input.description,
    isSystemRole: existing?.isSystemRole ?? false,
    isActive: input.roleId === 'tenant_super_admin' ? true : input.isActive,
    dataScope: input.roleId === 'tenant_super_admin' ? 'all' : input.dataScope,
    permissions: input.permissions,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  await tenantCol(tenantId, 'roles').doc(role.roleId).set(role, { merge: true });
  await recordSparkQuotaUsage(tenantId, { writes: 1, bytes: 1024 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: existing
      ? `Memperbarui izin role ${role.name} (${role.roleId})`
      : `Membuat custom role baru: ${role.name} (${role.roleId})`,
    module: 'roles',
    entityRef: role.roleId,
    status: 'success',
  });

  return role;
}

export async function deleteCustomRole(
  ctx: AuthorizedTenantContext,
  roleId: string
): Promise<void> {
  const tenantId = ctx.tenant.tenantId;
  const role = await getTenantRole(tenantId, roleId);
  if (!role) {
    throw new ApiAuthError(404, 'ROLE_NOT_FOUND', 'Role tidak ditemukan.');
  }
  if (role.isSystemRole) {
    throw new ApiAuthError(400, 'SYSTEM_ROLE_PROTECTED', 'Role bawaan sistem tidak dapat dihapus.');
  }

  const members = await listTenantMembers(tenantId);
  if (members.some((m) => m.roleId === roleId)) {
    throw new ApiAuthError(
      400,
      'ROLE_IN_USE',
      'Role masih digunakan oleh anggota workspace. Pindahkan anggota ke role lain terlebih dahulu.'
    );
  }

  await tenantCol(tenantId, 'roles').doc(roleId).delete();
  await recordSparkQuotaUsage(tenantId, { deletes: 1 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menghapus custom role ${role.name} (${roleId})`,
    module: 'roles',
    entityRef: roleId,
    status: 'success',
  });
}

export async function getRbacOverview(tenantId: string) {
  const [roles, members, auditLogs] = await Promise.all([
    listTenantRoles(tenantId),
    listTenantMembers(tenantId),
    listTenantActivityLogs(tenantId, 60),
  ]);
  return { roles, members, auditLogs };
}
