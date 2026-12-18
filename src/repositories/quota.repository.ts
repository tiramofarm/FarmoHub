import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { getJakartaDateKey } from '@/utils/format';
import type { SparkQuotaDailyCounter } from '@/types/rbac';

export async function recordSparkQuotaUsage(
  tenantId: string | null,
  delta: { reads?: number; writes?: number; deletes?: number; bytes?: number }
): Promise<void> {
  try {
    const db = getAdminDb();
    const dateKey = getJakartaDateKey();
    const ref = db.collection('quotaDailyCounters').doc(dateKey);
    const nowIso = new Date().toISOString();

    const payload: Record<string, unknown> = {
      date: dateKey,
      estimatedReads: FieldValue.increment(delta.reads ?? 0),
      estimatedWrites: FieldValue.increment((delta.writes ?? 0) + 1),
      estimatedDeletes: FieldValue.increment(delta.deletes ?? 0),
      estimatedStorageBytes: FieldValue.increment(delta.bytes ?? 0),
      updatedAt: nowIso,
    };

    if (tenantId) {
      payload[`byTenant.${tenantId}.reads`] = FieldValue.increment(delta.reads ?? 0);
      payload[`byTenant.${tenantId}.writes`] = FieldValue.increment(delta.writes ?? 0);
      payload[`byTenant.${tenantId}.deletes`] = FieldValue.increment(delta.deletes ?? 0);
    }

    await ref.set(payload, { merge: true });
  } catch {
    // Quota telemetry must never interrupt core business transactions.
  }
}

export async function getTodaySparkQuotaCounter(): Promise<SparkQuotaDailyCounter> {
  const db = getAdminDb();
  const dateKey = getJakartaDateKey();
  const snap = await db.collection('quotaDailyCounters').doc(dateKey).get();

  if (!snap.exists) {
    return {
      date: dateKey,
      estimatedReads: 0,
      estimatedWrites: 0,
      estimatedDeletes: 0,
      estimatedStorageBytes: 0,
      byTenant: {},
      updatedAt: new Date().toISOString(),
    };
  }

  const data = snap.data() as Partial<SparkQuotaDailyCounter>;
  return {
    date: data.date ?? dateKey,
    estimatedReads: Number(data.estimatedReads ?? 0),
    estimatedWrites: Number(data.estimatedWrites ?? 0),
    estimatedDeletes: Number(data.estimatedDeletes ?? 0),
    estimatedStorageBytes: Number(data.estimatedStorageBytes ?? 0),
    byTenant: data.byTenant ?? {},
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}
