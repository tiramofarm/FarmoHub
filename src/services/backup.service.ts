import { getAdminDb } from '@/lib/firebase/admin';
import { computeSha256 } from '@/lib/crypto/vault';
import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import {
  createTenantDoc,
  createWorkspaceNotification,
  listTenantDocs,
  tenantCol,
} from '@/repositories/tenant-data.repository';
import { APP_VERSION } from '@/services/bootstrap.service';
import { getDriveStatusSummary, uploadBufferToTenantDrive } from '@/services/drive.service';
import type { BackupManifest, BackupRecord, RestoreRecord } from '@/types/business';

export const BACKUP_MODULE_COLLECTIONS: Record<string, string[]> = {
  settings: ['settings', 'roles'],
  finance: ['accounts', 'journalEntries', 'cashTransactions', 'payablesReceivables', 'fixedAssets'],
  investors: ['investors', 'investorTransactions'],
  production: ['kumbungs', 'productionBatches', 'batchLogs'],
  inventory: ['inventoryItems', 'stockMovements'],
  purchases: ['suppliers', 'purchaseOrders'],
  sales: ['customers', 'salesInvoices'],
  hr: ['employees', 'workAssignments', 'attendances', 'payrollRuns'],
};

const ALLOWED_RESTORE_COLLECTIONS = new Set(
  Object.values(BACKUP_MODULE_COLLECTIONS).flat()
);

export interface BackupPackage {
  manifest: BackupManifest;
  data: Record<string, Array<Record<string, unknown>>>;
}

export async function createTenantBackupPackage(
  tenantId: string,
  actorUid: string,
  actorEmail: string,
  options: {
    scope: 'full' | 'partial';
    modules?: string[];
    uploadToDrive?: boolean;
    triggerType: 'manual' | 'scheduled' | 'pre_restore';
  }
): Promise<{ record: BackupRecord; packageData: BackupPackage }> {
  const selectedModules =
    options.scope === 'partial' && options.modules?.length
      ? options.modules.filter((m) => m in BACKUP_MODULE_COLLECTIONS)
      : Object.keys(BACKUP_MODULE_COLLECTIONS);

  if (selectedModules.length === 0) {
    throw new ApiAuthError(400, 'NO_BACKUP_MODULES', 'Pilih minimal satu modul untuk di-backup.');
  }

  const data: Record<string, Array<Record<string, unknown>>> = {};
  let documentCount = 0;

  for (const mod of selectedModules) {
    const collections = BACKUP_MODULE_COLLECTIONS[mod] ?? [];
    for (const colName of collections) {
      // Strictly excludes driveIntegration (OAuth tokens) and activityLogs (immutable audit)
      const docs = await listTenantDocs<Record<string, unknown>>(tenantId, colName, 1000);
      data[colName] = docs;
      documentCount += docs.length;
    }
  }

  const nowIso = new Date().toISOString();
  const backupId = `BKP-${tenantId}-${nowIso.replace(/[-:.TZ]/g, '').slice(0, 14)}`;
  const serializedData = JSON.stringify(data);
  const checksumSha256 = computeSha256(serializedData);

  const manifest: BackupManifest = {
    backupId,
    tenantId,
    applicationVersion: APP_VERSION,
    backupFormatVersion: '1.0',
    createdAt: nowIso,
    scope: options.scope,
    modulesIncluded: selectedModules,
    documentCount,
    checksumSha256,
    backupStatus: 'completed',
  };

  const packageData: BackupPackage = { manifest, data };
  const packageJson = JSON.stringify(packageData, null, 2);
  const sizeBytes = Buffer.byteLength(packageJson, 'utf8');

  let driveFileId: string | undefined;
  let driveFileName: string | undefined;

  if (options.uploadToDrive) {
    const driveStatus = await getDriveStatusSummary(tenantId);
    if (driveStatus.connected) {
      const fileName = `${backupId}.json`;
      const uploaded = await uploadBufferToTenantDrive(tenantId, actorUid, actorEmail, {
        fileName,
        mimeType: 'application/json',
        folderCategory: 'Backup',
        entityRef: backupId,
        contentBuffer: Buffer.from(packageJson, 'utf8'),
      });
      driveFileId = uploaded.driveFileId;
      driveFileName = uploaded.name;
    }
  }

  const saved = await createTenantDoc(
    tenantId,
    'backupHistory',
    {
      manifest,
      sizeBytes,
      ...(driveFileId ? { driveFileId, driveFileName } : {}),
      triggerType: options.triggerType,
      actorEmail,
      createdAt: nowIso,
    },
    backupId
  );

  await writeActivityLog({
    tenantId,
    actorUid,
    actorEmail,
    activity: `Membuat backup ${options.scope} (${documentCount} dokumen${driveFileId ? ', tersimpan ke Google Drive' : ''})`,
    module: 'backup',
    entityRef: backupId,
    status: 'success',
  });

  return { record: saved as unknown as BackupRecord, packageData };
}

export interface StagedRestoreValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  manifest: BackupManifest;
  previewByCollection: Array<{ collection: string; count: number }>;
  totalDocuments: number;
}

export function validateRestorePackage(
  activeTenantId: string,
  pkg: BackupPackage
): StagedRestoreValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Stage 1: Format & manifest check
  if (!pkg.manifest || !pkg.data) {
    errors.push('Struktur paket backup tidak lengkap (manifest atau data tidak ditemukan).');
  }
  if (pkg.manifest.backupFormatVersion !== '1.0') {
    warnings.push(`Versi format backup (${pkg.manifest.backupFormatVersion}) berbeda dari versi standar 1.0.`);
  }

  // Stage 2: SHA-256 integrity verification
  const recomputed = computeSha256(JSON.stringify(pkg.data));
  if (recomputed !== pkg.manifest.checksumSha256) {
    errors.push(
      'Checksum SHA-256 tidak cocok! File backup kemungkinan rusak atau telah dimodifikasi secara tidak sah.'
    );
  }

  // Stage 3: Strict tenant isolation check
  if (pkg.manifest.tenantId !== activeTenantId) {
    errors.push(
      `Isolasi tenant ditolak: paket backup milik "${pkg.manifest.tenantId}", sedangkan workspace aktif adalah "${activeTenantId}".`
    );
  }

  // Stage 4: Allowed collections & document tenantId validation
  const previewByCollection: Array<{ collection: string; count: number }> = [];
  let totalDocuments = 0;

  for (const [colName, docs] of Object.entries(pkg.data)) {
    if (!ALLOWED_RESTORE_COLLECTIONS.has(colName)) {
      errors.push(`Koleksi "${colName}" tidak diizinkan untuk di-restore (koleksi sistem/rahasia terlindungi).`);
      continue;
    }
    if (!Array.isArray(docs)) {
      errors.push(`Data koleksi "${colName}" bukan array dokumen yang valid.`);
      continue;
    }
    for (const d of docs) {
      if (d.tenantId && d.tenantId !== activeTenantId) {
        errors.push(`Ditemukan dokumen lintas tenant pada koleksi "${colName}".`);
        break;
      }
    }
    previewByCollection.push({ collection: colName, count: docs.length });
    totalDocuments += docs.length;
  }

  if (totalDocuments !== pkg.manifest.documentCount) {
    warnings.push(
      `Jumlah dokumen aktual (${totalDocuments}) berbeda dari catatan manifest (${pkg.manifest.documentCount}).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    manifest: pkg.manifest,
    previewByCollection,
    totalDocuments,
  };
}

export async function commitStagedRestore(
  ctx: AuthorizedTenantContext,
  pkg: BackupPackage,
  confirmTenantId: string
): Promise<RestoreRecord> {
  const tenantId = ctx.tenant.tenantId;
  if (confirmTenantId !== tenantId) {
    throw new ApiAuthError(
      400,
      'RESTORE_CONFIRM_MISMATCH',
      `Konfirmasi tenantId harus persis "${tenantId}".`
    );
  }

  const validation = validateRestorePackage(tenantId, pkg);
  if (!validation.valid) {
    throw new ApiAuthError(400, 'RESTORE_VALIDATION_FAILED', validation.errors.join(' '));
  }

  // Stage 5A: Automatic pre-restore safety snapshot
  const preRestore = await createTenantBackupPackage(tenantId, ctx.caller.uid, ctx.caller.email, {
    scope: 'full',
    uploadToDrive: false,
    triggerType: 'pre_restore',
  });

  // Stage 5B: Batched commit (<= 400 writes per Firestore batch)
  const db = getAdminDb();
  let batch = db.batch();
  let opsInBatch = 0;
  let totalWritten = 0;

  for (const [colName, docs] of Object.entries(pkg.data)) {
    if (!ALLOWED_RESTORE_COLLECTIONS.has(colName)) continue;
    for (const rawDoc of docs) {
      const { id, ...rest } = rawDoc;
      const docId = typeof id === 'string' && id.trim() ? id.trim() : undefined;
      const ref = docId ? tenantCol(tenantId, colName).doc(docId) : tenantCol(tenantId, colName).doc();
      batch.set(ref, { ...rest, tenantId }, { merge: true });
      opsInBatch += 1;
      totalWritten += 1;

      if (opsInBatch >= 380) {
        await batch.commit();
        batch = db.batch();
        opsInBatch = 0;
      }
    }
  }

  if (opsInBatch > 0) {
    await batch.commit();
  }
  await recordSparkQuotaUsage(tenantId, { writes: totalWritten });

  const nowIso = new Date().toISOString();
  const restoreRecord = await createTenantDoc(tenantId, 'restoreHistory', {
    backupId: pkg.manifest.backupId,
    source: 'upload',
    modulesRestored: pkg.manifest.modulesIncluded,
    documentsRestored: totalWritten,
    preRestoreBackupId: preRestore.record.manifest.backupId,
    status: 'committed',
    notes: `Restore tervalidasi selesai (${totalWritten} dokumen). Snapshot pra-restore: ${preRestore.record.manifest.backupId}`,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    createdAt: nowIso,
  });

  await createWorkspaceNotification(tenantId, {
    type: 'success',
    module: 'backup',
    title: 'Staged Restore Berhasil Dijalankan',
    message: `${totalWritten} dokumen dari paket ${pkg.manifest.backupId} telah dipulihkan dengan snapshot pengaman ${preRestore.record.manifest.backupId}.`,
    targetRoles: ['tenant_super_admin'],
    targetUids: [],
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menjalankan Staged Restore paket ${pkg.manifest.backupId} (${totalWritten} dokumen)`,
    module: 'backup',
    entityRef: restoreRecord.id,
    status: 'success',
  });

  return restoreRecord as unknown as RestoreRecord;
}

export async function getBackupHistoryBundle(tenantId: string) {
  const [backups, restores] = await Promise.all([
    listTenantDocs<BackupRecord>(tenantId, 'backupHistory', 50),
    listTenantDocs<RestoreRecord>(tenantId, 'restoreHistory', 30),
  ]);
  return {
    backups,
    restores,
    cronConfigured: Boolean(process.env.CRON_SECRET?.trim()),
    availableModules: Object.keys(BACKUP_MODULE_COLLECTIONS),
  };
}
