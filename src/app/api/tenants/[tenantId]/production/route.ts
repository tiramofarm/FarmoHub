import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  batchCreateSchema,
  batchLogCreateSchema,
  batchStageUpdateSchema,
  kumbungCreateSchema,
} from '@/schemas/business.schema';
import {
  createKumbung,
  createProductionBatch,
  getProductionBundle,
  recordBatchLog,
  updateBatchStage,
} from '@/services/production.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'production', 'view');
    const data = await getProductionBundle(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'production', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'stage') {
      const ctx = await requireTenantPermission(request, tenantId, 'production', 'edit');
      const parsed = batchStageUpdateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await updateBatchStage(ctx, parsed.data);
      return NextResponse.json({ ok: true, data });
    }

    const ctx = await requireTenantPermission(request, tenantId, 'production', 'create');

    if (action === 'kumbung') {
      const parsed = kumbungCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createKumbung(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'batch') {
      const parsed = batchCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createProductionBatch(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'log') {
      const parsed = batchLogCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await recordBatchLog(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    return NextResponse.json({ ok: false, message: 'Aksi produksi tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'production', tenantId });
  }
}
