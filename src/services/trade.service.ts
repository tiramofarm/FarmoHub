import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import {
  checkIdempotency,
  createTenantDoc,
  getTenantDoc,
  listTenantDocs,
  nextTenantSequence,
  updateTenantDoc,
} from '@/repositories/tenant-data.repository';
import type {
  customerCreateSchema,
  purchaseOrderCreateSchema,
  salesInvoiceCreateSchema,
  salesInvoicePaySchema,
  supplierCreateSchema,
} from '@/schemas/business.schema';
import {
  createPayableReceivable,
  ensureDefaultChartOfAccounts,
  postJournalEntry,
} from '@/services/finance.service';
import { recordStockMovement } from '@/services/inventory.service';
import type {
  Customer,
  InvoiceLineItem,
  PurchaseOrder,
  SalesInvoice,
  Supplier,
  WorkspaceSettingsExtended,
} from '@/types/business';
import type { z } from 'zod';

export async function getTradeBundle(tenantId: string) {
  const [suppliers, purchaseOrders, customers, salesInvoices] = await Promise.all([
    listTenantDocs<Supplier>(tenantId, 'suppliers', 150),
    listTenantDocs<PurchaseOrder>(tenantId, 'purchaseOrders', 150),
    listTenantDocs<Customer>(tenantId, 'customers', 150),
    listTenantDocs<SalesInvoice>(tenantId, 'salesInvoices', 150),
  ]);
  return { suppliers, purchaseOrders, customers, salesInvoices };
}

export async function createSupplier(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof supplierCreateSchema>
): Promise<Supplier> {
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(ctx.tenant.tenantId, 'suppliers', {
    ...input,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan supplier ${input.name}`,
    module: 'purchases',
    entityRef: doc.id,
    status: 'success',
  });
  return doc as unknown as Supplier;
}

export async function createCustomer(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof customerCreateSchema>
): Promise<Customer> {
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(ctx.tenant.tenantId, 'customers', {
    ...input,
    createdAt: nowIso,
    updatedAt: nowIso,
  });
  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan pelanggan ${input.name}`,
    module: 'sales',
    entityRef: doc.id,
    status: 'success',
  });
  return doc as unknown as Customer;
}

export async function createPurchaseOrder(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof purchaseOrderCreateSchema>
): Promise<PurchaseOrder> {
  const tenantId = ctx.tenant.tenantId;
  const dupId = await checkIdempotency(tenantId, 'purchaseOrders', input.idempotencyKey);
  if (dupId) {
    const existing = await getTenantDoc<PurchaseOrder>(tenantId, 'purchaseOrders', dupId);
    if (existing) return existing;
  }

  const supplier = await getTenantDoc<Supplier>(tenantId, 'suppliers', input.supplierId);
  if (!supplier) {
    throw new ApiAuthError(404, 'SUPPLIER_NOT_FOUND', 'Supplier tidak ditemukan.');
  }

  const items: InvoiceLineItem[] = input.items.map((it) => ({
    ...it,
    subtotalIdr: Math.round(it.qty * it.unitPriceIdr),
  }));
  const subtotalIdr = items.reduce((acc, i) => acc + i.subtotalIdr, 0);
  const totalIdr = Math.max(0, subtotalIdr - Math.round(input.discountIdr) + Math.round(input.taxIdr));

  const settings = await getTenantDoc<WorkspaceSettingsExtended>(tenantId, 'settings', 'workspace');
  const poNumber = await nextTenantSequence(tenantId, 'purchaseOrder', settings?.poPrefix || 'PO');

  await ensureDefaultChartOfAccounts(tenantId);
  let journalEntryId: string | undefined;

  if (totalIdr > 0 && (input.markReceived || input.markPaid)) {
    const journal = await postJournalEntry(ctx, {
      date: input.orderDate,
      description: `Pembelian ${poNumber} dari ${supplier.name}`,
      referenceType: 'purchase',
      idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}_jrn` : undefined,
      lines: [
        { accountId: 'acc_1200', debit: totalIdr, credit: 0 },
        { accountId: input.markPaid ? 'acc_1010' : 'acc_2000', debit: 0, credit: totalIdr },
      ],
    });
    journalEntryId = journal.id;
  }

  if (input.markReceived) {
    for (const line of items) {
      if (line.itemId) {
        await recordStockMovement(ctx, {
          itemId: line.itemId,
          date: input.orderDate,
          type: 'in',
          quantity: line.qty,
          unitCostIdr: line.unitPriceIdr,
          referenceType: 'purchase',
          referenceCode: poNumber,
          notes: `Penerimaan pembelian dari ${supplier.name}`,
        });
      }
    }
  }

  if (!input.markPaid && totalIdr > 0) {
    await createPayableReceivable(ctx, {
      kind: 'payable',
      counterpartyName: supplier.name,
      referenceNo: poNumber,
      issueDate: input.orderDate,
      dueDate: input.dueDate,
      totalAmountIdr: totalIdr,
      notes: input.notes || `Hutang pembelian ${poNumber}`,
    });
  }

  const nowIso = new Date().toISOString();
  const po = await createTenantDoc(tenantId, 'purchaseOrders', {
    poNumber,
    supplierId: supplier.id,
    supplierName: supplier.name,
    orderDate: input.orderDate,
    dueDate: input.dueDate,
    items,
    subtotalIdr,
    discountIdr: Math.round(input.discountIdr),
    taxIdr: Math.round(input.taxIdr),
    totalIdr,
    paidAmountIdr: input.markPaid ? totalIdr : 0,
    status: input.markPaid ? 'paid' : input.markReceived ? 'received' : 'ordered',
    notes: input.notes,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    ...(journalEntryId ? { journalEntryId } : {}),
    createdBy: ctx.caller.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menerbitkan pembelian ${poNumber} (${supplier.name}) senilai Rp ${totalIdr.toLocaleString('id-ID')}`,
    module: 'purchases',
    entityRef: po.id,
    status: 'success',
  });

  return po as unknown as PurchaseOrder;
}

export async function createSalesInvoice(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof salesInvoiceCreateSchema>
): Promise<SalesInvoice> {
  const tenantId = ctx.tenant.tenantId;
  const dupId = await checkIdempotency(tenantId, 'salesInvoices', input.idempotencyKey);
  if (dupId) {
    const existing = await getTenantDoc<SalesInvoice>(tenantId, 'salesInvoices', dupId);
    if (existing) return existing;
  }

  const customer = await getTenantDoc<Customer>(tenantId, 'customers', input.customerId);
  if (!customer) {
    throw new ApiAuthError(404, 'CUSTOMER_NOT_FOUND', 'Pelanggan tidak ditemukan.');
  }

  const items: InvoiceLineItem[] = input.items.map((it) => ({
    ...it,
    subtotalIdr: Math.round(it.qty * it.unitPriceIdr),
  }));
  const subtotalIdr = items.reduce((acc, i) => acc + i.subtotalIdr, 0);
  const afterDiscount = Math.max(0, subtotalIdr - Math.round(input.discountIdr));
  const taxIdr = Math.round((afterDiscount * input.taxPercent) / 100);
  const totalIdr = afterDiscount + taxIdr;

  const settings = await getTenantDoc<WorkspaceSettingsExtended>(tenantId, 'settings', 'workspace');
  const invoiceNumber = await nextTenantSequence(
    tenantId,
    'salesInvoice',
    settings?.invoicePrefix || 'INV'
  );

  // Deduct stock first so anti-negative stock guard protects before posting journal
  for (const line of items) {
    if (line.itemId) {
      await recordStockMovement(ctx, {
        itemId: line.itemId,
        date: input.issueDate,
        type: 'out',
        quantity: line.qty,
        unitCostIdr: line.unitPriceIdr,
        referenceType: 'sales',
        referenceCode: invoiceNumber,
        notes: `Penjualan ke ${customer.name}`,
      });
    }
  }

  await ensureDefaultChartOfAccounts(tenantId);
  const isPaid = input.markPaid && input.paymentMethod !== 'tempo';
  let journalEntryId: string | undefined;

  if (totalIdr > 0) {
    const debitAccount = isPaid
      ? input.paymentMethod === 'tunai'
        ? 'acc_1000'
        : 'acc_1010'
      : 'acc_1100';
    const journal = await postJournalEntry(ctx, {
      date: input.issueDate,
      description: `Penjualan ${invoiceNumber} kepada ${customer.name}`,
      referenceType: 'sales',
      idempotencyKey: input.idempotencyKey ? `${input.idempotencyKey}_jrn` : undefined,
      lines: [
        { accountId: debitAccount, debit: totalIdr, credit: 0 },
        { accountId: 'acc_4000', debit: 0, credit: totalIdr },
      ],
    });
    journalEntryId = journal.id;
  }

  if (!isPaid && totalIdr > 0) {
    await createPayableReceivable(ctx, {
      kind: 'receivable',
      counterpartyName: customer.name,
      referenceNo: invoiceNumber,
      issueDate: input.issueDate,
      dueDate: input.dueDate,
      totalAmountIdr: totalIdr,
      notes: input.notes || `Piutang penjualan ${invoiceNumber}`,
    });
  }

  const nowIso = new Date().toISOString();
  const invoice = await createTenantDoc(tenantId, 'salesInvoices', {
    invoiceNumber,
    customerId: customer.id,
    customerName: customer.name,
    customerAddress: customer.address,
    customerPhone: customer.phone,
    issueDate: input.issueDate,
    dueDate: input.dueDate,
    items,
    subtotalIdr,
    discountIdr: Math.round(input.discountIdr),
    taxPercent: input.taxPercent,
    taxIdr,
    totalIdr,
    paidAmountIdr: isPaid ? totalIdr : 0,
    paymentMethod: input.paymentMethod,
    status: isPaid ? 'paid' : 'issued',
    notes: input.notes,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    ...(journalEntryId ? { journalEntryId } : {}),
    createdBy: ctx.caller.uid,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menerbitkan invoice ${invoiceNumber} (${customer.name}) senilai Rp ${totalIdr.toLocaleString('id-ID')}`,
    module: 'sales',
    entityRef: invoice.id,
    status: 'success',
  });

  return invoice as unknown as SalesInvoice;
}

export async function paySalesInvoice(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof salesInvoicePaySchema>
): Promise<SalesInvoice> {
  const tenantId = ctx.tenant.tenantId;
  const inv = await getTenantDoc<SalesInvoice>(tenantId, 'salesInvoices', input.invoiceId);
  if (!inv) {
    throw new ApiAuthError(404, 'INVOICE_NOT_FOUND', 'Invoice penjualan tidak ditemukan.');
  }

  const remaining = Math.max(0, inv.totalIdr - inv.paidAmountIdr);
  if (input.amountIdr > remaining) {
    throw new ApiAuthError(400, 'OVERPAYMENT', `Pembayaran melebihi sisa tagihan (${remaining}).`);
  }

  await ensureDefaultChartOfAccounts(tenantId);
  await postJournalEntry(ctx, {
    date: input.date,
    description: `Pelunasan invoice ${inv.invoiceNumber} (${inv.customerName})`,
    referenceType: 'sales',
    referenceId: inv.id,
    lines: [
      { accountId: 'acc_1010', debit: input.amountIdr, credit: 0 },
      { accountId: 'acc_1100', debit: 0, credit: input.amountIdr },
    ],
  });

  const nextPaid = inv.paidAmountIdr + Math.round(input.amountIdr);
  const nextStatus = nextPaid >= inv.totalIdr ? 'paid' : 'partial';
  const nowIso = new Date().toISOString();

  await updateTenantDoc(tenantId, 'salesInvoices', inv.id, {
    paidAmountIdr: nextPaid,
    status: nextStatus,
    updatedAt: nowIso,
  });

  return { ...inv, paidAmountIdr: nextPaid, status: nextStatus, updatedAt: nowIso };
}
