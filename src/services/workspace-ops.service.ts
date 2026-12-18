import { getAdminDb } from '@/lib/firebase/admin';
import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import {
  getTenantDoc,
  listTenantDocs,
  tenantCol,
} from '@/repositories/tenant-data.repository';
import type {
  dataImportSchema,
  workspaceResetSchema,
  workspaceSettingsUpdateSchema,
} from '@/schemas/business.schema';
import {
  customerCreateSchema,
  employeeCreateSchema,
  inventoryItemCreateSchema,
  supplierCreateSchema,
} from '@/schemas/business.schema';
import { BACKUP_MODULE_COLLECTIONS, createTenantBackupPackage } from '@/services/backup.service';
import { getFinanceWorkspaceBundle } from '@/services/finance.service';
import { getScopedHrBundle } from '@/services/hr.service';
import { getInventoryBundle, createInventoryItem } from '@/services/inventory.service';
import { listScopedInvestors } from '@/services/investor.service';
import { getProductionBundle } from '@/services/production.service';
import { createCustomer, createSupplier, getTradeBundle } from '@/services/trade.service';
import { createEmployee } from '@/services/hr.service';
import type { WorkspaceSettingsExtended } from '@/types/business';
import type { z } from 'zod';

export async function getWorkspaceDashboardAnalytics(ctx: AuthorizedTenantContext) {
  const tenantId = ctx.tenant.tenantId;
  const scope = ctx.role.dataScope;

  const [finance, investorsData, production, inventory, trade, hr] = await Promise.all([
    scope === 'all' ? getFinanceWorkspaceBundle(tenantId) : Promise.resolve(null),
    listScopedInvestors(ctx),
    getProductionBundle(tenantId),
    scope === 'all' ? getInventoryBundle(tenantId) : Promise.resolve(null),
    scope === 'all' ? getTradeBundle(tenantId) : Promise.resolve(null),
    getScopedHrBundle(ctx),
  ]);

  // Monthly Revenue vs Expense series (last 6 months from journals)
  const monthlyMap = new Map<string, { month: string; revenue: number; expense: number }>();
  if (finance) {
    for (const j of finance.journals) {
      if (j.status !== 'posted') continue;
      const month = j.date.slice(0, 7);
      const bucket = monthlyMap.get(month) ?? { month, revenue: 0, expense: 0 };
      for (const line of j.lines) {
        if (line.accountCode.startsWith('4')) bucket.revenue += line.credit - line.debit;
        if (line.accountCode.startsWith('5') || line.accountCode.startsWith('6')) {
          bucket.expense += line.debit - line.credit;
        }
      }
      monthlyMap.set(month, bucket);
    }
  }
  const monthlySeries = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  // Harvest by kumbung
  const kumbungHarvest = production.kumbungs.map((k) => {
    const kBatches = production.batches.filter((b) => b.kumbungId === k.id);
    const totalHarvestKg = Number(
      kBatches.reduce((acc, b) => acc + b.totalHarvestKg, 0).toFixed(2)
    );
    const avgSuccess =
      kBatches.length > 0
        ? Number(
            (kBatches.reduce((acc, b) => acc + b.successRatePercent, 0) / kBatches.length).toFixed(1)
          )
        : 100;
    return {
      kumbungId: k.id,
      name: k.name,
      activeBaglogs: k.activeBaglogs,
      baglogCapacity: k.baglogCapacity,
      totalHarvestKg,
      avgSuccess,
    };
  });

  const lowStockItems = (inventory?.items ?? []).filter((i) => i.currentStock <= i.minStock);
  const totalHarvestKg = Number(
    production.batches.reduce((acc, b) => acc + b.totalHarvestKg, 0).toFixed(2)
  );
  const activeBatchesCount = production.batches.filter((b) => b.stage !== 'selesai').length;
  const totalInventoryValueIdr = (inventory?.items ?? []).reduce(
    (acc, i) => acc + i.inventoryValueIdr,
    0
  );
  const totalSalesIdr = (trade?.salesInvoices ?? []).reduce((acc, s) => acc + s.totalIdr, 0);
  const totalInvestorCapitalIdr = investorsData.investors.reduce(
    (acc, inv) => acc + inv.totalCapitalIdr,
    0
  );

  return {
    scope,
    kpis: {
      cashBalanceIdr: finance?.reports.cashFlow.endingCashBalanceIdr ?? 0,
      revenueIdr: finance?.reports.profitAndLoss.revenueIdr ?? 0,
      netIncomeIdr: finance?.reports.profitAndLoss.netIncomeIdr ?? 0,
      totalAssetsIdr: finance?.reports.balanceSheet.totalAssetsIdr ?? 0,
      totalHarvestKg,
      activeBatchesCount,
      kumbungCount: production.kumbungs.length,
      totalInventoryValueIdr,
      lowStockCount: lowStockItems.length,
      totalSalesIdr,
      invoiceCount: trade?.salesInvoices.length ?? 0,
      totalInvestorCapitalIdr,
      investorCount: investorsData.investors.length,
      employeeCount: hr.employees.length,
      pendingTasksCount: hr.assignments.filter((a) => a.status !== 'done').length,
    },
    monthlySeries,
    kumbungHarvest,
    lowStockItems: lowStockItems.slice(0, 8),
    recentInvoices: (trade?.salesInvoices ?? []).slice(0, 6),
    recentBatches: production.batches.slice(0, 6),
  };
}

export async function runWorkspaceSearch(ctx: AuthorizedTenantContext, rawQuery: string) {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 2) return [];
  const tenantId = ctx.tenant.tenantId;

  const [invoices, batches, items, customers, employees] = await Promise.all([
    listTenantDocs<{ id: string; invoiceNumber: string; customerName: string; totalIdr: number }>(
      tenantId,
      'salesInvoices',
      80
    ),
    listTenantDocs<{ id: string; batchCode: string; kumbungName: string; mushroomVariety: string }>(
      tenantId,
      'productionBatches',
      80
    ),
    listTenantDocs<{ id: string; sku: string; name: string; currentStock: number; unit: string }>(
      tenantId,
      'inventoryItems',
      80
    ),
    listTenantDocs<{ id: string; name: string; phone: string }>(tenantId, 'customers', 80),
    listTenantDocs<{ id: string; employeeCode: string; fullName: string; roleTitle: string }>(
      tenantId,
      'employees',
      80
    ),
  ]);

  const results: Array<{ module: string; tab: string; title: string; subtitle: string }> = [];

  for (const inv of invoices) {
    if (inv.invoiceNumber.toLowerCase().includes(q) || inv.customerName.toLowerCase().includes(q)) {
      results.push({
        module: 'Penjualan',
        tab: 'trade',
        title: `${inv.invoiceNumber} — ${inv.customerName}`,
        subtitle: `Total Rp ${inv.totalIdr.toLocaleString('id-ID')}`,
      });
    }
  }
  for (const b of batches) {
    if (
      b.batchCode.toLowerCase().includes(q) ||
      b.kumbungName.toLowerCase().includes(q) ||
      b.mushroomVariety.toLowerCase().includes(q)
    ) {
      results.push({
        module: 'Produksi',
        tab: 'production',
        title: `${b.batchCode} (${b.mushroomVariety})`,
        subtitle: `Kumbung: ${b.kumbungName}`,
      });
    }
  }
  for (const it of items) {
    if (it.sku.toLowerCase().includes(q) || it.name.toLowerCase().includes(q)) {
      results.push({
        module: 'Inventaris',
        tab: 'inventory',
        title: `${it.sku} — ${it.name}`,
        subtitle: `Stok: ${it.currentStock} ${it.unit}`,
      });
    }
  }
  for (const c of customers) {
    if (c.name.toLowerCase().includes(q) || c.phone.includes(q)) {
      results.push({
        module: 'Pelanggan',
        tab: 'trade',
        title: c.name,
        subtitle: `Telp: ${c.phone}`,
      });
    }
  }
  for (const e of employees) {
    if (e.fullName.toLowerCase().includes(q) || e.employeeCode.toLowerCase().includes(q)) {
      results.push({
        module: 'HR & Pekerja',
        tab: 'hr',
        title: `${e.employeeCode} — ${e.fullName}`,
        subtitle: e.roleTitle,
      });
    }
  }

  return results.slice(0, 20);
}

export async function runValidatedDataImport(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof dataImportSchema>
) {
  const validRows: Array<{ index: number; parsed: unknown }> = [];
  const invalidRows: Array<{ index: number; error: string }> = [];

  for (let idx = 0; idx < input.rows.length; idx++) {
    const row = input.rows[idx];
    if (input.target === 'inventoryItems') {
      const p = inventoryItemCreateSchema.safeParse({
        sku: String(row.sku ?? '').trim(),
        name: String(row.name ?? '').trim(),
        category: String(row.category ?? 'bahan_baku').trim(),
        unit: String(row.unit ?? 'kg').trim(),
        initialStock: Number(row.initialStock ?? 0),
        minStock: Number(row.minStock ?? 5),
        avgUnitCostIdr: Number(row.avgUnitCostIdr ?? 0),
        allowNegativeStock: false,
      });
      if (p.success) validRows.push({ index: idx + 1, parsed: p.data });
      else invalidRows.push({ index: idx + 1, error: p.error.issues[0]?.message ?? 'Baris tidak valid' });
    } else if (input.target === 'customers') {
      const p = customerCreateSchema.safeParse({
        name: String(row.name ?? '').trim(),
        segment: String(row.segment ?? 'pasar').trim(),
        phone: String(row.phone ?? '').trim(),
        email: String(row.email ?? '').trim(),
        address: String(row.address ?? '').trim(),
        notes: String(row.notes ?? '').trim(),
      });
      if (p.success) validRows.push({ index: idx + 1, parsed: p.data });
      else invalidRows.push({ index: idx + 1, error: p.error.issues[0]?.message ?? 'Baris tidak valid' });
    } else if (input.target === 'suppliers') {
      const p = supplierCreateSchema.safeParse({
        name: String(row.name ?? '').trim(),
        contactPerson: String(row.contactPerson ?? '').trim(),
        phone: String(row.phone ?? '').trim(),
        email: String(row.email ?? '').trim(),
        address: String(row.address ?? '').trim(),
        notes: String(row.notes ?? '').trim(),
      });
      if (p.success) validRows.push({ index: idx + 1, parsed: p.data });
      else invalidRows.push({ index: idx + 1, error: p.error.issues[0]?.message ?? 'Baris tidak valid' });
    } else if (input.target === 'employees') {
      const p = employeeCreateSchema.safeParse({
        employeeCode: String(row.employeeCode ?? '').trim(),
        fullName: String(row.fullName ?? '').trim(),
        roleTitle: String(row.roleTitle ?? 'Pekerja Kumbung').trim(),
        department: String(row.department ?? 'produksi').trim(),
        phone: String(row.phone ?? '').trim(),
        email: String(row.email ?? '').trim(),
        dailyWageIdr: Number(row.dailyWageIdr ?? 0),
        monthlySalaryIdr: Number(row.monthlySalaryIdr ?? 0),
        employmentType: String(row.employmentType ?? 'tetap').trim(),
        joinedDate: String(row.joinedDate ?? new Date().toISOString().slice(0, 10)).trim(),
      });
      if (p.success) validRows.push({ index: idx + 1, parsed: p.data });
      else invalidRows.push({ index: idx + 1, error: p.error.issues[0]?.message ?? 'Baris tidak valid' });
    }
  }

  if (input.mode === 'preview') {
    return {
      mode: 'preview' as const,
      totalRows: input.rows.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      invalidRows: invalidRows.slice(0, 20),
    };
  }

  let importedCount = 0;
  const skippedDuplicates: Array<{ index: number; reason: string }> = [];

  for (const item of validRows) {
    try {
      if (input.target === 'inventoryItems') {
        await createInventoryItem(ctx, item.parsed as z.infer<typeof inventoryItemCreateSchema>);
      } else if (input.target === 'customers') {
        await createCustomer(ctx, item.parsed as z.infer<typeof customerCreateSchema>);
      } else if (input.target === 'suppliers') {
        await createSupplier(ctx, item.parsed as z.infer<typeof supplierCreateSchema>);
      } else if (input.target === 'employees') {
        await createEmployee(ctx, item.parsed as z.infer<typeof employeeCreateSchema>);
      }
      importedCount += 1;
    } catch (err) {
      skippedDuplicates.push({
        index: item.index,
        reason: err instanceof Error ? err.message : 'Gagal impor baris.',
      });
    }
  }

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Impor data ${input.target}: ${importedCount} berhasil, ${skippedDuplicates.length + invalidRows.length} dilewati`,
    module: 'settings',
    entityRef: input.target,
    status: 'success',
  });

  return {
    mode: 'commit' as const,
    totalRows: input.rows.length,
    importedCount,
    invalidCount: invalidRows.length,
    skippedDuplicates,
    invalidRows: invalidRows.slice(0, 20),
  };
}

export async function getWorkspaceSettings(tenantId: string): Promise<WorkspaceSettingsExtended> {
  const existing = await getTenantDoc<WorkspaceSettingsExtended>(tenantId, 'settings', 'workspace');
  if (existing) return existing;
  return {
    tenantId,
    businessName: tenantId,
    address: '',
    phone: '',
    email: '',
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
    invoicePrefix: 'INV',
    poPrefix: 'PO',
    taxPercentDefault: 0,
    bankAccountInfo: '',
    backupSchedule: 'manual',
    updatedAt: new Date().toISOString(),
  };
}

export async function updateWorkspaceSettings(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof workspaceSettingsUpdateSchema>
): Promise<WorkspaceSettingsExtended> {
  const tenantId = ctx.tenant.tenantId;
  const nowIso = new Date().toISOString();
  const payload: WorkspaceSettingsExtended = {
    tenantId,
    businessName: input.businessName,
    address: input.address,
    phone: input.phone,
    email: input.email,
    currency: 'IDR',
    timezone: input.timezone,
    invoicePrefix: input.invoicePrefix.toUpperCase(),
    poPrefix: input.poPrefix.toUpperCase(),
    taxPercentDefault: input.taxPercentDefault,
    bankAccountInfo: input.bankAccountInfo,
    ...(input.logoDataUrl !== undefined ? { logoDataUrl: input.logoDataUrl } : {}),
    backupSchedule: input.backupSchedule,
    updatedAt: nowIso,
  };

  await tenantCol(tenantId, 'settings').doc('workspace').set(payload, { merge: true });
  await getAdminDb().collection('tenants').doc(tenantId).set(
    { businessName: input.businessName, updatedAt: nowIso },
    { merge: true }
  );
  await recordSparkQuotaUsage(tenantId, { writes: 2 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Memperbarui pengaturan workspace (${input.businessName}, jadwal backup: ${input.backupSchedule})`,
    module: 'settings',
    entityRef: 'workspace',
    status: 'success',
  });

  return payload;
}

export async function resetWorkspaceOperationalData(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof workspaceResetSchema>
): Promise<{ deletedDocuments: number; safetyBackupId: string }> {
  const tenantId = ctx.tenant.tenantId;
  if (ctx.role.roleId !== 'tenant_super_admin') {
    throw new ApiAuthError(403, 'SUPER_ADMIN_ONLY', 'Hanya Tenant Super Admin yang dapat mereset data operasional.');
  }
  if (input.confirmTenantId !== tenantId) {
    throw new ApiAuthError(400, 'CONFIRM_MISMATCH', `Konfirmasi tenantId harus persis "${tenantId}".`);
  }

  // Automatic pre-reset backup snapshot before deleting any operational data
  const backup = await createTenantBackupPackage(tenantId, ctx.caller.uid, ctx.caller.email, {
    scope: 'full',
    uploadToDrive: false,
    triggerType: 'pre_restore',
  });

  const db = getAdminDb();
  let deletedDocuments = 0;

  for (const mod of input.modules) {
    const collections = BACKUP_MODULE_COLLECTIONS[mod] ?? [];
    for (const colName of collections) {
      const snap = await tenantCol(tenantId, colName).limit(500).get();
      if (snap.empty) continue;
      let batch = db.batch();
      let count = 0;
      for (const doc of snap.docs) {
        batch.delete(doc.ref);
        count += 1;
        deletedDocuments += 1;
        if (count >= 380) {
          await batch.commit();
          batch = db.batch();
          count = 0;
        }
      }
      if (count > 0) await batch.commit();
    }
  }

  await recordSparkQuotaUsage(tenantId, { deletes: deletedDocuments });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Reset data operasional modul [${input.modules.join(', ')}] (${deletedDocuments} dokumen). Snapshot aman: ${backup.record.manifest.backupId}`,
    module: 'settings',
    entityRef: tenantId,
    status: 'success',
  });

  return {
    deletedDocuments,
    safetyBackupId: backup.record.manifest.backupId,
  };
}
