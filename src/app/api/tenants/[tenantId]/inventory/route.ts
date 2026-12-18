import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  inventoryItemCreateSchema,
  stockMovementCreateSchema,
} from '@/schemas/business.schema';
import {
  createInventoryItem,
  getInventoryBundle,
  recordStockMovement,
} from '@/services/inventory.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'inventory', 'view');
    const data = await getInventoryBundle(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'inventory', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'inventory', 'create');
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'item') {
      const parsed = inventoryItemCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createInventoryItem(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'movement') {
      const parsed = stockMovementCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await recordStockMovement(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    return NextResponse.json({ ok: false, message: 'Aksi inventaris tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'inventory', tenantId });
  }
}
