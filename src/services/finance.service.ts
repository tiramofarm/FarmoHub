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
  accountCreateSchema,
  arApCreateSchema,
  arApSettleSchema,
  cashTransactionCreateSchema,
  depreciateAssetSchema,
  fixedAssetCreateSchema,
  journalCreateSchema,
} from '@/schemas/business.schema';
import type {
  Account,
  CashTransaction,
  FinancialReportsBundle,
  FixedAsset,
  JournalEntry,
  JournalLine,
  PayableReceivable,
} from '@/types/business';
import { getJakartaDateKey } from '@/utils/format';
import type { z } from 'zod';

const DEFAULT_COA: Array<Omit<Account, 'id' | 'tenantId' | 'isSystem' | 'isActive' | 'createdAt' | 'updatedAt'>> = [
  { code: '1000', name: 'Kas Utama', type: 'asset', category: 'CASH', normalBalance: 'debit' },
  { code: '1010', name: 'Bank Operasional', type: 'asset', category: 'CASH', normalBalance: 'debit' },
  { code: '1100', name: 'Piutang Usaha', type: 'asset', category: 'RECEIVABLE', normalBalance: 'debit' },
  { code: '1200', name: 'Persediaan Bahan & Baglog', type: 'asset', category: 'INVENTORY', normalBalance: 'debit' },
  { code: '1210', name: 'Persediaan Jamur Segar', type: 'asset', category: 'INVENTORY', normalBalance: 'debit' },
  { code: '1500', name: 'Aset Tetap Kumbung & Peralatan', type: 'asset', category: 'CAPEX', normalBalance: 'debit' },
  { code: '1590', name: 'Akumulasi Penyusutan Aset Tetap', type: 'asset', category: 'CAPEX', normalBalance: 'credit' },
  { code: '2000', name: 'Hutang Usaha', type: 'liability', category: 'LIABILITY', normalBalance: 'credit' },
  { code: '3000', name: 'Modal Pemilik & Investor', type: 'equity', category: 'EQUITY', normalBalance: 'credit' },
  { code: '3100', name: 'Distribusi Laba & Penarikan Modal', type: 'equity', category: 'EQUITY', normalBalance: 'debit' },
  { code: '4000', name: 'Penjualan Jamur & Produk Budidaya', type: 'revenue', category: 'REVENUE', normalBalance: 'credit' },
  { code: '4100', name: 'Pendapatan Lain-lain', type: 'revenue', category: 'REVENUE', normalBalance: 'credit' },
  { code: '5000', name: 'Beban Pokok Produksi & Bahan Baku (COGS)', type: 'expense', category: 'COGS', normalBalance: 'debit' },
  { code: '6000', name: 'Beban Operasional (Listrik, Air, Pemeliharaan)', type: 'expense', category: 'OPEX', normalBalance: 'debit' },
  { code: '6100', name: 'Beban Gaji & Upah Pekerja', type: 'expense', category: 'OPEX', normalBalance: 'debit' },
  { code: '6200', name: 'Beban Penyusutan Aset Tetap', type: 'expense', category: 'OPEX', normalBalance: 'debit' },
];

export async function ensureDefaultChartOfAccounts(tenantId: string): Promise<Account[]> {
  const existing = await listTenantDocs<Account>(tenantId, 'accounts', 100);
  if (existing.length > 0) {
    return existing.sort((a, b) => a.code.localeCompare(b.code));
  }

  const nowIso = new Date().toISOString();
  const created: Account[] = [];
  for (const acc of DEFAULT_COA) {
    const doc = await createTenantDoc(
      tenantId,
      'accounts',
      {
        ...acc,
        isSystem: true,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      `acc_${acc.code}`
    );
    created.push(doc as unknown as Account);
  }
  return created.sort((a, b) => a.code.localeCompare(b.code));
}

export async function createAccount(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof accountCreateSchema>
): Promise<Account> {
  const accounts = await ensureDefaultChartOfAccounts(ctx.tenant.tenantId);
  if (accounts.some((a) => a.code === input.code)) {
    throw new ApiAuthError(409, 'ACCOUNT_CODE_EXISTS', `Kode akun ${input.code} sudah digunakan.`);
  }
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(
    ctx.tenant.tenantId,
    'accounts',
    {
      ...input,
      isSystem: false,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    `acc_${input.code}`
  );

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Menambahkan akun CoA ${input.code} — ${input.name}`,
    module: 'finance',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as Account;
}

export async function postJournalEntry(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof journalCreateSchema>
): Promise<JournalEntry> {
  const tenantId = ctx.tenant.tenantId;
  const dupId = await checkIdempotency(tenantId, 'journalEntries', input.idempotencyKey);
  if (dupId) {
    const existing = await getTenantDoc<JournalEntry>(tenantId, 'journalEntries', dupId);
    if (existing) return existing;
  }

  const accounts = await ensureDefaultChartOfAccounts(tenantId);
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  const lines: JournalLine[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of input.lines) {
    const acc = accMap.get(line.accountId);
    if (!acc) {
      throw new ApiAuthError(400, 'INVALID_ACCOUNT', `Akun ${line.accountId} tidak ditemukan di Chart of Accounts.`);
    }
    if (line.debit > 0 && line.credit > 0) {
      throw new ApiAuthError(400, 'INVALID_JOURNAL_LINE', 'Satu baris jurnal tidak boleh mengisi debit dan kredit bersamaan.');
    }
    totalDebit += line.debit;
    totalCredit += line.credit;
    lines.push({
      accountId: acc.id,
      accountCode: acc.code,
      accountName: acc.name,
      debit: Math.round(line.debit),
      credit: Math.round(line.credit),
      ...(line.memo ? { memo: line.memo } : {}),
    });
  }

  totalDebit = Math.round(totalDebit);
  totalCredit = Math.round(totalCredit);

  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    throw new ApiAuthError(
      400,
      'UNBALANCED_JOURNAL',
      `Jurnal tidak seimbang: Total Debit (${totalDebit}) harus sama dengan Total Kredit (${totalCredit}) dan lebih dari 0.`
    );
  }

  const entryNumber = await nextTenantSequence(tenantId, 'journal', 'JRN');
  const nowIso = new Date().toISOString();

  const entry = await createTenantDoc(tenantId, 'journalEntries', {
    entryNumber,
    date: input.date,
    description: input.description,
    referenceType: input.referenceType,
    ...(input.referenceId ? { referenceId: input.referenceId } : {}),
    status: 'posted',
    lines,
    totalDebit,
    totalCredit,
    ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    createdBy: ctx.caller.uid,
    createdByEmail: ctx.caller.email,
    createdAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Posting jurnal ${entryNumber}: ${input.description} (Rp ${totalDebit.toLocaleString('id-ID')})`,
    module: 'finance',
    entityRef: entry.id,
    status: 'success',
  });

  return entry as unknown as JournalEntry;
}

export async function createCashTransaction(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof cashTransactionCreateSchema>
): Promise<{ transaction: CashTransaction; journal: JournalEntry }> {
  const tenantId = ctx.tenant.tenantId;
  await ensureDefaultChartOfAccounts(tenantId);

  const lines =
    input.type === 'in'
      ? [
          { accountId: input.cashAccountId, debit: input.amountIdr, credit: 0, memo: input.description },
          { accountId: input.counterAccountId, debit: 0, credit: input.amountIdr, memo: input.description },
        ]
      : [
          { accountId: input.counterAccountId, debit: input.amountIdr, credit: 0, memo: input.description },
          { accountId: input.cashAccountId, debit: 0, credit: input.amountIdr, memo: input.description },
        ];

  const journal = await postJournalEntry(ctx, {
    date: input.date,
    description: `${input.type === 'in' ? 'Kas Masuk' : 'Kas Keluar'}: ${input.description}`,
    referenceType: 'cash',
    idempotencyKey: input.idempotencyKey,
    lines,
  });

  const nowIso = new Date().toISOString();
  const tx = await createTenantDoc(tenantId, 'cashTransactions', {
    date: input.date,
    type: input.type,
    category: input.category,
    amountIdr: Math.round(input.amountIdr),
    cashAccountId: input.cashAccountId,
    counterAccountId: input.counterAccountId,
    description: input.description,
    paymentMethod: input.paymentMethod,
    journalEntryId: journal.id,
    createdBy: ctx.caller.uid,
    createdAt: nowIso,
  });

  return { transaction: tx as unknown as CashTransaction, journal };
}

export async function createPayableReceivable(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof arApCreateSchema>
): Promise<PayableReceivable> {
  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(ctx.tenant.tenantId, 'payablesReceivables', {
    ...input,
    totalAmountIdr: Math.round(input.totalAmountIdr),
    paidAmountIdr: 0,
    status: 'open',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mencatat ${input.kind === 'payable' ? 'Hutang' : 'Piutang'} ${input.counterpartyName} (${input.referenceNo})`,
    module: 'finance',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as PayableReceivable;
}

export async function settlePayableReceivable(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof arApSettleSchema>
): Promise<PayableReceivable> {
  const tenantId = ctx.tenant.tenantId;
  const item = await getTenantDoc<PayableReceivable>(tenantId, 'payablesReceivables', input.id);
  if (!item) {
    throw new ApiAuthError(404, 'AR_AP_NOT_FOUND', 'Catatan hutang/piutang tidak ditemukan.');
  }

  const remaining = Math.max(0, item.totalAmountIdr - item.paidAmountIdr);
  if (input.paymentAmountIdr > remaining) {
    throw new ApiAuthError(400, 'OVERPAYMENT', `Nominal pelunasan melebihi sisa tagihan (${remaining}).`);
  }

  await ensureDefaultChartOfAccounts(tenantId);
  const cashAcc = input.cashAccountId || 'acc_1000';
  const nextPaid = item.paidAmountIdr + Math.round(input.paymentAmountIdr);
  const nextStatus = nextPaid >= item.totalAmountIdr ? 'paid' : 'partial';

  await postJournalEntry(ctx, {
    date: input.date,
    description: `Pembayaran ${item.kind === 'payable' ? 'Hutang' : 'Piutang'} ${item.counterpartyName} (${item.referenceNo})`,
    referenceType: 'cash',
    referenceId: item.id,
    lines:
      item.kind === 'receivable'
        ? [
            { accountId: cashAcc, debit: input.paymentAmountIdr, credit: 0 },
            { accountId: 'acc_1100', debit: 0, credit: input.paymentAmountIdr },
          ]
        : [
            { accountId: 'acc_2000', debit: input.paymentAmountIdr, credit: 0 },
            { accountId: cashAcc, debit: 0, credit: input.paymentAmountIdr },
          ],
  });

  const nowIso = new Date().toISOString();
  await updateTenantDoc(tenantId, 'payablesReceivables', item.id, {
    paidAmountIdr: nextPaid,
    status: nextStatus,
    updatedAt: nowIso,
  });

  return { ...item, paidAmountIdr: nextPaid, status: nextStatus, updatedAt: nowIso };
}

export async function createFixedAsset(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof fixedAssetCreateSchema>
): Promise<FixedAsset> {
  if (input.residualValueIdr >= input.acquisitionCostIdr) {
    throw new ApiAuthError(400, 'INVALID_RESIDUAL', 'Nilai residu harus lebih kecil dari harga perolehan.');
  }
  const monthlyDep = Math.round((input.acquisitionCostIdr - input.residualValueIdr) / input.usefulLifeMonths);
  const nowIso = new Date().toISOString();

  const asset = await createTenantDoc(ctx.tenant.tenantId, 'fixedAssets', {
    ...input,
    acquisitionCostIdr: Math.round(input.acquisitionCostIdr),
    residualValueIdr: Math.round(input.residualValueIdr),
    accumulatedDepreciationIdr: 0,
    monthlyDepreciationIdr: monthlyDep,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId: ctx.tenant.tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mendaftarkan aset tetap CAPEX ${input.assetCode} — ${input.name}`,
    module: 'finance',
    entityRef: asset.id,
    status: 'success',
  });

  return asset as unknown as FixedAsset;
}

export async function runAssetDepreciation(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof depreciateAssetSchema>
): Promise<FixedAsset> {
  const tenantId = ctx.tenant.tenantId;
  const asset = await getTenantDoc<FixedAsset>(tenantId, 'fixedAssets', input.assetId);
  if (!asset) {
    throw new ApiAuthError(404, 'ASSET_NOT_FOUND', 'Aset tetap tidak ditemukan.');
  }
  if (asset.lastDepreciatedMonth === input.periodMonth) {
    throw new ApiAuthError(409, 'ALREADY_DEPRECIATED', `Aset ${asset.assetCode} sudah disusutkan untuk bulan ${input.periodMonth}.`);
  }

  const maxDepreciable = asset.acquisitionCostIdr - asset.residualValueIdr;
  const remaining = Math.max(0, maxDepreciable - asset.accumulatedDepreciationIdr);
  if (remaining <= 0) {
    throw new ApiAuthError(400, 'FULLY_DEPRECIATED', 'Aset telah mencapai nilai residu.');
  }

  const depAmount = Math.min(asset.monthlyDepreciationIdr, remaining);
  await ensureDefaultChartOfAccounts(tenantId);

  await postJournalEntry(ctx, {
    date: `${input.periodMonth}-28`,
    description: `Penyusutan bulanan aset ${asset.assetCode} (${asset.name}) periode ${input.periodMonth}`,
    referenceType: 'depreciation',
    referenceId: asset.id,
    lines: [
      { accountId: 'acc_6200', debit: depAmount, credit: 0 },
      { accountId: 'acc_1590', debit: 0, credit: depAmount },
    ],
  });

  const nextAcc = asset.accumulatedDepreciationIdr + depAmount;
  const nowIso = new Date().toISOString();
  await updateTenantDoc(tenantId, 'fixedAssets', asset.id, {
    accumulatedDepreciationIdr: nextAcc,
    lastDepreciatedMonth: input.periodMonth,
    updatedAt: nowIso,
  });

  return {
    ...asset,
    accumulatedDepreciationIdr: nextAcc,
    lastDepreciatedMonth: input.periodMonth,
    updatedAt: nowIso,
  };
}

export function computeFinancialReports(
  accounts: Account[],
  journals: JournalEntry[],
  cashTransactions: CashTransaction[]
): FinancialReportsBundle {
  const totals = new Map<string, { debit: number; credit: number }>();
  for (const acc of accounts) {
    totals.set(acc.id, { debit: 0, credit: 0 });
  }

  for (const entry of journals) {
    if (entry.status !== 'posted') continue;
    for (const line of entry.lines) {
      const bucket = totals.get(line.accountId) ?? { debit: 0, credit: 0 };
      bucket.debit += line.debit;
      bucket.credit += line.credit;
      totals.set(line.accountId, bucket);
    }
  }

  const trialBalance = accounts.map((acc) => {
    const t = totals.get(acc.id) ?? { debit: 0, credit: 0 };
    const balance = acc.normalBalance === 'debit' ? t.debit - t.credit : t.credit - t.debit;
    return {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      type: acc.type,
      category: acc.category,
      totalDebit: t.debit,
      totalCredit: t.credit,
      balance,
    };
  });

  const sumBy = (pred: (r: (typeof trialBalance)[number]) => boolean) =>
    trialBalance.filter(pred).reduce((acc, r) => acc + r.balance, 0);

  const revenueIdr = sumBy((r) => r.type === 'revenue');
  const cogsIdr = sumBy((r) => r.type === 'expense' && r.category === 'COGS');
  const opexIdr = sumBy((r) => r.type === 'expense' && r.category !== 'COGS');
  const grossProfitIdr = revenueIdr - cogsIdr;
  const netIncomeIdr = grossProfitIdr - opexIdr;

  // Assets: debit-normal minus contra-asset (1590 credit-normal)
  const totalAssetsIdr = trialBalance
    .filter((r) => r.type === 'asset')
    .reduce((acc, r) => acc + (r.totalDebit - r.totalCredit), 0);
  const totalLiabilitiesIdr = trialBalance
    .filter((r) => r.type === 'liability')
    .reduce((acc, r) => acc + (r.totalCredit - r.totalDebit), 0);
  const totalEquityIdr = trialBalance
    .filter((r) => r.type === 'equity')
    .reduce((acc, r) => acc + (r.totalCredit - r.totalDebit), 0);

  const endingCashBalanceIdr = trialBalance
    .filter((r) => r.category === 'CASH')
    .reduce((acc, r) => acc + (r.totalDebit - r.totalCredit), 0);

  const cashInIdr = cashTransactions
    .filter((c) => c.type === 'in')
    .reduce((acc, c) => acc + c.amountIdr, 0);
  const cashOutIdr = cashTransactions
    .filter((c) => c.type === 'out')
    .reduce((acc, c) => acc + c.amountIdr, 0);

  return {
    asOfDate: getJakartaDateKey(),
    trialBalance,
    profitAndLoss: {
      revenueIdr,
      cogsIdr,
      grossProfitIdr,
      opexIdr,
      netIncomeIdr,
    },
    balanceSheet: {
      totalAssetsIdr,
      totalLiabilitiesIdr,
      totalEquityIdr,
      retainedEarningsIdr: netIncomeIdr,
      isBalanced: Math.abs(totalAssetsIdr - (totalLiabilitiesIdr + totalEquityIdr + netIncomeIdr)) <= 1,
    },
    cashFlow: {
      cashInIdr,
      cashOutIdr,
      netCashFlowIdr: cashInIdr - cashOutIdr,
      endingCashBalanceIdr,
    },
  };
}

export async function getFinanceWorkspaceBundle(tenantId: string) {
  const [accounts, journals, cashTransactions, arAp, fixedAssets] = await Promise.all([
    ensureDefaultChartOfAccounts(tenantId),
    listTenantDocs<JournalEntry>(tenantId, 'journalEntries', 150),
    listTenantDocs<CashTransaction>(tenantId, 'cashTransactions', 150),
    listTenantDocs<PayableReceivable>(tenantId, 'payablesReceivables', 100),
    listTenantDocs<FixedAsset>(tenantId, 'fixedAssets', 100),
  ]);

  const reports = computeFinancialReports(accounts, journals, cashTransactions);
  return { accounts, journals, cashTransactions, arAp, fixedAssets, reports };
}
