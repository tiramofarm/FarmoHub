import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  accountCreateSchema,
  arApCreateSchema,
  arApSettleSchema,
  cashTransactionCreateSchema,
  depreciateAssetSchema,
  fixedAssetCreateSchema,
  journalCreateSchema,
} from '@/schemas/business.schema';
import {
  createAccount,
  createCashTransaction,
  createFixedAsset,
  createPayableReceivable,
  getFinanceWorkspaceBundle,
  postJournalEntry,
  runAssetDepreciation,
  settlePayableReceivable,
} from '@/services/finance.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'finance', 'view');
    const data = await getFinanceWorkspaceBundle(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'finance', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'finance', 'create');
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'account') {
      const parsed = accountCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createAccount(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'journal') {
      const parsed = journalCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await postJournalEntry(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'cash') {
      const parsed = cashTransactionCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createCashTransaction(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'ar_ap') {
      const parsed = arApCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createPayableReceivable(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'ar_ap_settle') {
      const parsed = arApSettleSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await settlePayableReceivable(ctx, parsed.data);
      return NextResponse.json({ ok: true, data });
    }

    if (action === 'asset') {
      const parsed = fixedAssetCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createFixedAsset(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'depreciate') {
      const parsed = depreciateAssetSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await runAssetDepreciation(ctx, parsed.data);
      return NextResponse.json({ ok: true, data });
    }

    return NextResponse.json({ ok: false, message: 'Aksi keuangan tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'finance', tenantId });
  }
}
