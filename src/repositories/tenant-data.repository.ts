import { getAdminDb } from '@/lib/firebase/admin';
import { recordSparkQuotaUsage } from './quota.repository';
import type { WorkspaceNotification } from '@/types/business';

export function tenantCol(tenantId: string, subcollection: string) {
  return getAdminDb().collection('tenants').doc(tenantId).collection(subcollection);
}

export async function listTenantDocs<T extends { id?: string; tenantId?: string; createdAt?: string }>(
  tenantId: string,
  subcollection: string,
  limitCount = 200
): Promise<T[]> {
  const snap = await tenantCol(tenantId, subcollection).limit(limitCount).get();
  await recordSparkQuotaUsage(tenantId, { reads: Math.max(1, snap.size) });
  return snap.docs
    .map((doc) => ({ id: doc.id, ...(doc.data() as Record<string, unknown>) }) as T)
    .filter((doc) => !doc.tenantId || doc.tenantId === tenantId)
    .sort((a, b) => {
      const ca = a.createdAt ?? '';
      const cb = b.createdAt ?? '';
      return ca < cb ? 1 : ca > cb ? -1 : 0;
    });
}

export async function getTenantDoc<T extends { id?: string; tenantId?: string }>(
  tenantId: string,
  subcollection: string,
  docId: string
): Promise<T | null> {
  const snap = await tenantCol(tenantId, subcollection).doc(docId).get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });
  if (!snap.exists) return null;
  const data = { id: snap.id, ...(snap.data() as Record<string, unknown>) } as T;
  if (data.tenantId && data.tenantId !== tenantId) {
    return null;
  }
  return data;
}

export async function createTenantDoc<T extends Record<string, unknown>>(
  tenantId: string,
  subcollection: string,
  data: T,
  customId?: string
): Promise<T & { id: string; tenantId: string }> {
  const col = tenantCol(tenantId, subcollection);
  const ref = customId ? col.doc(customId) : col.doc();
  const payload = { ...data, tenantId };
  await ref.set(payload);
  await recordSparkQuotaUsage(tenantId, { writes: 1, bytes: JSON.stringify(payload).length });
  return { ...payload, id: ref.id };
}

export async function updateTenantDoc(
  tenantId: string,
  subcollection: string,
  docId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const ref = tenantCol(tenantId, subcollection).doc(docId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new Error('Dokumen tidak ditemukan pada workspace ini.');
  }
  const existing = snap.data() as { tenantId?: string } | undefined;
  if (existing?.tenantId && existing.tenantId !== tenantId) {
    throw new Error('Pelanggaran isolasi tenant terdeteksi.');
  }
  await ref.set({ ...patch, tenantId }, { merge: true });
  await recordSparkQuotaUsage(tenantId, { reads: 1, writes: 1 });
}

export async function deleteTenantDoc(
  tenantId: string,
  subcollection: string,
  docId: string
): Promise<void> {
  const ref = tenantCol(tenantId, subcollection).doc(docId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const existing = snap.data() as { tenantId?: string } | undefined;
  if (existing?.tenantId && existing.tenantId !== tenantId) {
    throw new Error('Pelanggaran isolasi tenant terdeteksi.');
  }
  await ref.delete();
  await recordSparkQuotaUsage(tenantId, { reads: 1, deletes: 1 });
}

export async function nextTenantSequence(
  tenantId: string,
  counterKey: string,
  prefix: string
): Promise<string> {
  const db = getAdminDb();
  const ref = tenantCol(tenantId, 'counters').doc(counterKey);
  const year = new Date().getFullYear();

  const nextVal = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number((snap.data() as { seq?: number })?.seq ?? 0) : 0;
    const next = current + 1;
    tx.set(
      ref,
      {
        tenantId,
        key: counterKey,
        seq: next,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return next;
  });

  await recordSparkQuotaUsage(tenantId, { reads: 1, writes: 1 });
  return `${prefix}-${year}-${String(nextVal).padStart(4, '0')}`;
}

export async function checkIdempotency(
  tenantId: string,
  collection: string,
  idempotencyKey?: string
): Promise<string | null> {
  if (!idempotencyKey) return null;
  const snap = await tenantCol(tenantId, collection)
    .where('idempotencyKey', '==', idempotencyKey)
    .limit(1)
    .get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });
  if (snap.empty) return null;
  return snap.docs[0].id;
}

export async function createWorkspaceNotification(
  tenantId: string,
  input: Omit<WorkspaceNotification, 'id' | 'tenantId' | 'readBy' | 'createdAt'>
): Promise<WorkspaceNotification> {
  const nowIso = new Date().toISOString();
  const payload = {
    tenantId,
    ...input,
    readBy: [] as string[],
    createdAt: nowIso,
  };
  const created = await createTenantDoc(tenantId, 'notifications', payload);
  return created as unknown as WorkspaceNotification;
}

export async function listWorkspaceNotifications(
  tenantId: string,
  uid: string,
  roleId: string
): Promise<WorkspaceNotification[]> {
  const all = await listTenantDocs<WorkspaceNotification>(tenantId, 'notifications', 60);
  return all.filter((n) => {
    const roleMatch = !n.targetRoles?.length || n.targetRoles.includes(roleId) || roleId === 'tenant_super_admin';
    const uidMatch = !n.targetUids?.length || n.targetUids.includes(uid);
    return roleMatch && uidMatch;
  });
}

export async function markNotificationRead(
  tenantId: string,
  notifId: string,
  uid: string
): Promise<void> {
  const existing = await getTenantDoc<WorkspaceNotification>(tenantId, 'notifications', notifId);
  if (!existing) return;
  const readBy = Array.from(new Set([...(existing.readBy ?? []), uid]));
  await updateTenantDoc(tenantId, 'notifications', notifId, { readBy });
}
