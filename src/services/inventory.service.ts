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
  inventoryItemCreateSchema,
  stockMovementCreateSchema,
} from '@/schemas/business.schema';
import type { InventoryItem, StockMovement } from '@/types/business';
import { getJakartaDateKey } from '@/utils/format';
import type { z } from 'zod';

export async function getInventoryBundle(tenantId: string) {
  const [items, movements] = await Promise.all([
    listTenantDocs<InventoryItem>(tenantId, 'inventoryItems', 200),
    listTenantDocs<StockMovement>(tenantId, 'stockMovements', 200),
  ]);
  return { items, movements };
}

export async function createInventoryItem(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof inventoryItemCreateSchema>
): Promise<InventoryItem> {
  const tenantId = ctx.tenant.tenantId;
  const existing = await listTenantDocs<InventoryItem>(tenantId, 'inventoryItems', 200);
  if (existing.some((i) => i.sku.toLowerCase() === input.sku.toLowerCase())) {
    throw new ApiAuthError(409, 'SKU_EXISTS', `SKU "${input.sku}" sudah terdaftar di gudang.`);
  }

  const nowIso = new Date().toISOString();
  const value = Math.round(input.initialStock * input.avgUnitCostIdr);
  const item = await createTenantDoc(tenantId, 'inventoryItems', {
    sku: input.sku.toUpperCase(),
    name: input.name,
    category: input.category,
    unit: input.unit,
    currentStock: input.initialStock,
    minStock: input.minStock,
    avgUnitCostIdr: Math.round(input.avgUnitCostIdr),
    inventoryValueIdr: value,
    allowNegativeStock: input.allowNegativeStock,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  if (input.initialStock > 0) {
    await createTenantDoc(tenantId, 'stockMovements', {
      itemId: item.id,
      sku: input.sku.toUpperCase(),
      itemName: input.name,
      date: getJakartaDateKey(),
      type: 'in',
      quantity: input.initialStock,
      unitCostIdr: Math.round(input.avgUnitCostIdr),
      balanceAfter: input.initialStock,
      referenceType: 'manual',
      referenceCode: 'STOK-AWAL',
      notes: 'Saldo stok awal item inventaris',
      actorUid: ctx.caller.uid,
      createdAt: nowIso,
    });
  }

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan item inventaris ${input.sku.toUpperCase()} — ${input.name}`,
    module: 'inventory',
    entityRef: item.id,
    status: 'success',
  });

  return item as unknown as InventoryItem;
}

export async function recordStockMovement(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof stockMovementCreateSchema>
): Promise<{ item: InventoryItem; movement: StockMovement }> {
  const tenantId = ctx.tenant.tenantId;
  const item = await getTenantDoc<InventoryItem>(tenantId, 'inventoryItems', input.itemId);
  if (!item) {
    throw new ApiAuthError(404, 'ITEM_NOT_FOUND', 'Item inventaris tidak ditemukan.');
  }

  let nextStock = item.currentStock;
  let nextAvgCost = item.avgUnitCostIdr;

  if (input.type === 'in') {
    const incomingCost = input.unitCostIdr > 0 ? input.unitCostIdr : item.avgUnitCostIdr;
    const totalPrevValue = Math.max(0, item.currentStock) * item.avgUnitCostIdr;
    const totalInValue = input.quantity * incomingCost;
    nextStock = Number((item.currentStock + input.quantity).toFixed(3));
    if (nextStock > 0) {
      nextAvgCost = Math.round((totalPrevValue + totalInValue) / nextStock);
    }
  } else if (input.type === 'out') {
    nextStock = Number((item.currentStock - input.quantity).toFixed(3));
    if (nextStock < 0 && !item.allowNegativeStock) {
      throw new ApiAuthError(
        400,
        'NEGATIVE_STOCK_BLOCKED',
        `Stok "${item.name}" tidak mencukupi (tersedia ${item.currentStock} ${item.unit}, diminta ${input.quantity} ${item.unit}).`
      );
    }
  } else if (input.type === 'opname') {
    nextStock = Number(input.quantity.toFixed(3));
  } else {
    nextStock = Number((item.currentStock + input.quantity).toFixed(3));
  }

  const nextValue = Math.round(Math.max(0, nextStock) * nextAvgCost);
  const nowIso = new Date().toISOString();

  await updateTenantDoc(tenantId, 'inventoryItems', item.id, {
    currentStock: nextStock,
    avgUnitCostIdr: nextAvgCost,
    inventoryValueIdr: nextValue,
    updatedAt: nowIso,
  });

  const movement = await createTenantDoc(tenantId, 'stockMovements', {
    itemId: item.id,
    sku: item.sku,
    itemName: item.name,
    date: input.date,
    type: input.type,
    quantity: input.quantity,
    unitCostIdr: input.unitCostIdr > 0 ? Math.round(input.unitCostIdr) : nextAvgCost,
    balanceAfter: nextStock,
    referenceType: input.referenceType,
    referenceCode: input.referenceCode,
    notes: input.notes,
    actorUid: ctx.caller.uid,
    createdAt: nowIso,
  });

  if (nextStock <= item.minStock) {
    await createWorkspaceNotification(tenantId, {
      type: 'warning',
      module: 'inventory',
      title: `Stok Rendah: ${item.name}`,
      message: `Sisa stok ${item.sku} saat ini ${nextStock} ${item.unit} (batas minimum ${item.minStock} ${item.unit}).`,
      targetRoles: ['tenant_super_admin', 'pengelola', 'admin'],
      targetUids: [],
    });
  }

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mutasi stok (${input.type.toUpperCase()}) ${item.sku}: ${input.quantity} ${item.unit} (saldo ${nextStock})`,
    module: 'inventory',
    entityRef: movement.id,
    status: 'success',
  });

  return {
    item: {
      ...item,
      currentStock: nextStock,
      avgUnitCostIdr: nextAvgCost,
      inventoryValueIdr: nextValue,
      updatedAt: nowIso,
    },
    movement: movement as unknown as StockMovement,
  };
}
