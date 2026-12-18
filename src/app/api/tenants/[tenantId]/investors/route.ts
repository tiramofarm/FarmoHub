import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { investorCreateSchema, investorTxCreateSchema } from '@/schemas/business.schema';
import {
  createInvestor,
  listScopedInvestors,
  recordInvestorTransaction,
} from '@/services/investor.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'investors', 'view');
    const data = await listScopedInvestors(ctx);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'investors', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'investors', 'create');
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'investor') {
      const parsed = investorCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createInvestor(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'transaction') {
      const parsed = investorTxCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await recordInvestorTransaction(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    return NextResponse.json({ ok: false, message: 'Aksi investor tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'investors', tenantId });
  }
}
