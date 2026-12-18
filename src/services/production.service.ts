import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import {
  createTenantDoc,
  createWorkspaceNotification,
  getTenantDoc,
  listTenantDocs,
  updateTenantDoc,
} from '@/repositories/tenant-data.repository';
import type {
  batchCreateSchema,
  batchLogCreateSchema,
  batchStageUpdateSchema,
  kumbungCreateSchema,
} from '@/schemas/business.schema';
import { ensureDefaultChartOfAccounts, postJournalEntry } from '@/services/finance.service';
import type { BatchLog, Kumbung, ProductionBatch } from '@/types/business';
import type { z } from 'zod';

export async function getProductionBundle(tenantId: string) {
  const [kumbungs, batches, logs] = await Promise.all([
    listTenantDocs<Kumbung>(tenantId, 'kumbungs', 100),
    listTenantDocs<ProductionBatch>(tenantId, 'productionBatches', 150),
    listTenantDocs<BatchLog>(tenantId, 'batchLogs', 200),
  ]);
  return { kumbungs, batches, logs };
}

export async function createKumbung(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof kumbungCreateSchema>
): Promise<Kumbung> {
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(ctx.tenant.tenantId, 'kumbungs', {
    ...input,
    activeBaglogs: 0,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan kumbung ${input.code} (${input.name}) kapasitas ${input.baglogCapacity} baglog`,
    module: 'production',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as Kumbung;
}

export async function createProductionBatch(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof batchCreateSchema>
): Promise<ProductionBatch> {
  const tenantId = ctx.tenant.tenantId;
  const kumbung = await getTenantDoc<Kumbung>(tenantId, 'kumbungs', input.kumbungId);
  if (!kumbung) {
    throw new ApiAuthError(404, 'KUMBUNG_NOT_FOUND', 'Kumbung yang dipilih tidak ditemukan.');
  }
  if (kumbung.activeBaglogs + input.baglogCount > kumbung.baglogCapacity) {
    throw new ApiAuthError(
      400,
      'CAPACITY_EXCEEDED',
      `Kapasitas kumbung ${kumbung.name} (${kumbung.baglogCapacity}) tidak mencukupi untuk tambahan ${input.baglogCount} baglog.`
    );
  }

  const nowIso = new Date().toISOString();
  const cost = Math.round(input.allocatedCostIdr);
  const batch = await createTenantDoc(tenantId, 'productionBatches', {
    batchCode: input.batchCode,
    mushroomVariety: input.mushroomVariety,
    kumbungId: kumbung.id,
    kumbungName: kumbung.name,
    rackLabel: input.rackLabel,
    baglogCount: input.baglogCount,
    failedBaglogCount: 0,
    startDate: input.startDate,
    stage: input.stage,
    allocatedCostIdr: cost,
    totalHarvestKg: 0,
    successRatePercent: 100,
    costPerKgIdr: 0,
    notes: input.notes,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await updateTenantDoc(tenantId, 'kumbungs', kumbung.id, {
    activeBaglogs: kumbung.activeBaglogs + input.baglogCount,
    updatedAt: nowIso,
  });

  if (cost > 0) {
    await ensureDefaultChartOfAccounts(tenantId);
    await postJournalEntry(ctx, {
      date: input.startDate,
      description: `Alokasi biaya produksi batch ${input.batchCode} (${input.baglogCount} baglog)`,
      referenceType: 'production',
      referenceId: batch.id,
      lines: [
        { accountId: 'acc_5000', debit: cost, credit: 0 },
        { accountId: 'acc_1200', debit: 0, credit: cost },
      ],
    });
  }

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Membuat batch produksi ${input.batchCode} (${input.baglogCount} baglog di ${kumbung.name})`,
    module: 'production',
    entityRef: batch.id,
    status: 'success',
  });

  return batch as unknown as ProductionBatch;
}

export async function updateBatchStage(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof batchStageUpdateSchema>
): Promise<ProductionBatch> {
  const tenantId = ctx.tenant.tenantId;
  const batch = await getTenantDoc<ProductionBatch>(tenantId, 'productionBatches', input.batchId);
  if (!batch) {
    throw new ApiAuthError(404, 'BATCH_NOT_FOUND', 'Batch produksi tidak ditemukan.');
  }

  const nowIso = new Date().toISOString();
  const nextCost = batch.allocatedCostIdr + Math.round(input.additionalCostIdr ?? 0);
  const nextCostPerKg = batch.totalHarvestKg > 0 ? Math.round(nextCost / batch.totalHarvestKg) : 0;

  await updateTenantDoc(tenantId, 'productionBatches', batch.id, {
    stage: input.stage,
    allocatedCostIdr: nextCost,
    costPerKgIdr: nextCostPerKg,
    updatedAt: nowIso,
  });

  // Free kumbung baglog capacity when batch is marked selesai
  if (input.stage === 'selesai' && batch.stage !== 'selesai') {
    const kumbung = await getTenantDoc<Kumbung>(tenantId, 'kumbungs', batch.kumbungId);
    if (kumbung) {
      await updateTenantDoc(tenantId, 'kumbungs', kumbung.id, {
        activeBaglogs: Math.max(0, kumbung.activeBaglogs - batch.baglogCount),
        updatedAt: nowIso,
      });
    }
  }

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Memperbarui tahap batch ${batch.batchCode} menjadi "${input.stage}"`,
    module: 'production',
    entityRef: batch.id,
    status: 'success',
  });

  return {
    ...batch,
    stage: input.stage,
    allocatedCostIdr: nextCost,
    costPerKgIdr: nextCostPerKg,
    updatedAt: nowIso,
  };
}

export async function recordBatchLog(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof batchLogCreateSchema>
): Promise<{ log: BatchLog; batch: ProductionBatch }> {
  const tenantId = ctx.tenant.tenantId;
  const batch = await getTenantDoc<ProductionBatch>(tenantId, 'productionBatches', input.batchId);
  if (!batch) {
    throw new ApiAuthError(404, 'BATCH_NOT_FOUND', 'Batch produksi tidak ditemukan.');
  }

  const nowIso = new Date().toISOString();
  const log = await createTenantDoc(tenantId, 'batchLogs', {
    batchId: batch.id,
    batchCode: batch.batchCode,
    date: input.date,
    logType: input.logType,
    ...(input.temperatureC !== undefined ? { temperatureC: input.temperatureC } : {}),
    ...(input.humidityPercent !== undefined ? { humidityPercent: input.humidityPercent } : {}),
    harvestKg: input.harvestKg,
    failedCount: input.failedCount,
    notes: input.notes,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    createdAt: nowIso,
  });

  const nextHarvest = Number((batch.totalHarvestKg + input.harvestKg).toFixed(2));
  const nextFailed = Math.min(batch.baglogCount, batch.failedBaglogCount + input.failedCount);
  const successRate =
    batch.baglogCount > 0
      ? Number((((batch.baglogCount - nextFailed) / batch.baglogCount) * 100).toFixed(1))
      : 0;
  const costPerKg = nextHarvest > 0 ? Math.round(batch.allocatedCostIdr / nextHarvest) : 0;

  await updateTenantDoc(tenantId, 'productionBatches', batch.id, {
    totalHarvestKg: nextHarvest,
    failedBaglogCount: nextFailed,
    successRatePercent: successRate,
    costPerKgIdr: costPerKg,
    ...(input.harvestKg > 0 && batch.stage !== 'selesai' ? { stage: 'panen' } : {}),
    updatedAt: nowIso,
  });

  if (successRate < 80) {
    await createWorkspaceNotification(tenantId, {
      type: 'warning',
      module: 'production',
      title: `Tingkat Keberhasilan Batch ${batch.batchCode} Menurun`,
      message: `Keberhasilan baglog saat ini ${successRate}% (${nextFailed} gagal dari ${batch.baglogCount}). Periksa suhu dan kelembapan kumbung.`,
      targetRoles: ['tenant_super_admin', 'pengelola'],
      targetUids: [],
    });
  }

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mencatat log ${input.logType} batch ${batch.batchCode}${input.harvestKg > 0 ? ` (panen ${input.harvestKg} kg)` : ''}`,
    module: 'production',
    entityRef: log.id,
    status: 'success',
  });

  return {
    log: log as unknown as BatchLog,
    batch: {
      ...batch,
      totalHarvestKg: nextHarvest,
      failedBaglogCount: nextFailed,
      successRatePercent: successRate,
      costPerKgIdr: costPerKg,
      updatedAt: nowIso,
    },
  };
}
