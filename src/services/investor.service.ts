import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { writeActivityLog } from '@/repositories/platform.repository';
import {
  createTenantDoc,
  getTenantDoc,
  listTenantDocs,
  updateTenantDoc,
} from '@/repositories/tenant-data.repository';
import type { investorCreateSchema, investorTxCreateSchema } from '@/schemas/business.schema';
import { ensureDefaultChartOfAccounts, postJournalEntry } from '@/services/finance.service';
import type { Investor, InvestorTransaction } from '@/types/business';
import type { z } from 'zod';

export async function listScopedInvestors(ctx: AuthorizedTenantContext) {
  const tenantId = ctx.tenant.tenantId;
  const [allInvestors, allTxs] = await Promise.all([
    listTenantDocs<Investor>(tenantId, 'investors', 100),
    listTenantDocs<InvestorTransaction>(tenantId, 'investorTransactions', 150),
  ]);

  if (ctx.role.dataScope === 'own_investor') {
    const owned = allInvestors.filter(
      (inv) =>
        inv.linkedUid === ctx.caller.uid ||
        inv.email.toLowerCase() === ctx.caller.email.toLowerCase()
    );
    const ownedIds = new Set(owned.map((i) => i.id));
    return {
      investors: owned,
      transactions: allTxs.filter((tx) => ownedIds.has(tx.investorId)),
      isScopedOwnOnly: true,
    };
  }

  return {
    investors: allInvestors,
    transactions: allTxs,
    isScopedOwnOnly: false,
  };
}

export async function createInvestor(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof investorCreateSchema>
): Promise<Investor> {
  const tenantId = ctx.tenant.tenantId;
  const existing = await listTenantDocs<Investor>(tenantId, 'investors', 100);
  const currentTotalPct = existing
    .filter((i) => i.status === 'active')
    .reduce((acc, i) => acc + i.ownershipPercent, 0);

  if (currentTotalPct + input.ownershipPercent > 100.001) {
    throw new ApiAuthError(
      400,
      'OWNERSHIP_EXCEEDS_100',
      `Total persentase kepemilikan investor akan menjadi ${(currentTotalPct + input.ownershipPercent).toFixed(2)}% (melebihi 100%).`
    );
  }

  const nowIso = new Date().toISOString();
  const doc = await createTenantDoc(tenantId, 'investors', {
    ...input,
    totalCapitalIdr: 0,
    totalWithdrawnIdr: 0,
    totalProfitSharedIdr: 0,
    status: 'active',
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: `Mendaftarkan investor ${input.name} (${input.ownershipPercent}%)`,
    module: 'investors',
    entityRef: doc.id,
    status: 'success',
  });

  return doc as unknown as Investor;
}

export async function recordInvestorTransaction(
  ctx: AuthorizedTenantContext,
  input: z.infer<typeof investorTxCreateSchema>
): Promise<InvestorTransaction> {
  const tenantId = ctx.tenant.tenantId;
  const investor = await getTenantDoc<Investor>(tenantId, 'investors', input.investorId);
  if (!investor) {
    throw new ApiAuthError(404, 'INVESTOR_NOT_FOUND', 'Data investor tidak ditemukan.');
  }

  await ensureDefaultChartOfAccounts(tenantId);

  const amount = Math.round(input.amountIdr);
  const descMap = {
    deposit: `Setoran modal investor ${investor.name}`,
    withdrawal: `Penarikan modal investor ${investor.name}`,
    profit_share: `Pembagian hasil usaha ke investor ${investor.name}`,
  } as const;

  const lines =
    input.type === 'deposit'
      ? [
          { accountId: 'acc_1010', debit: amount, credit: 0, memo: descMap[input.type] },
          { accountId: 'acc_3000', debit: 0, credit: amount, memo: descMap[input.type] },
        ]
      : [
          { accountId: 'acc_3100', debit: amount, credit: 0, memo: descMap[input.type] },
          { accountId: 'acc_1010', debit: 0, credit: amount, memo: descMap[input.type] },
        ];

  const journal = await postJournalEntry(ctx, {
    date: input.date,
    description: descMap[input.type],
    referenceType: 'investor',
    referenceId: investor.id,
    idempotencyKey: input.idempotencyKey,
    lines,
  });

  const nowIso = new Date().toISOString();
  const tx = await createTenantDoc(tenantId, 'investorTransactions', {
    investorId: investor.id,
    investorName: investor.name,
    date: input.date,
    type: input.type,
    amountIdr: amount,
    notes: input.notes,
    journalEntryId: journal.id,
    createdBy: ctx.caller.uid,
    createdAt: nowIso,
  });

  const patch: Partial<Investor> = { updatedAt: nowIso };
  if (input.type === 'deposit') patch.totalCapitalIdr = investor.totalCapitalIdr + amount;
  if (input.type === 'withdrawal') patch.totalWithdrawnIdr = investor.totalWithdrawnIdr + amount;
  if (input.type === 'profit_share') patch.totalProfitSharedIdr = investor.totalProfitSharedIdr + amount;

  await updateTenantDoc(tenantId, 'investors', investor.id, patch);

  return tx as unknown as InvestorTransaction;
}
