import { NextResponse, type NextRequest } from 'next/server';
import { ApiAuthError, handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  customerCreateSchema,
  purchaseOrderCreateSchema,
  salesInvoiceCreateSchema,
  salesInvoicePaySchema,
  supplierCreateSchema,
} from '@/schemas/business.schema';
import {
  createCustomer,
  createPurchaseOrder,
  createSalesInvoice,
  createSupplier,
  getTradeBundle,
  paySalesInvoice,
} from '@/services/trade.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    // Allow users who have either purchases.view or sales.view or documents.view
    let ctx;
    try {
      ctx = await requireTenantPermission(request, tenantId, 'sales', 'view');
    } catch (err) {
      if (err instanceof ApiAuthError && err.code === 'PERMISSION_DENIED') {
        try {
          ctx = await requireTenantPermission(request, tenantId, 'purchases', 'view');
        } catch {
          ctx = await requireTenantPermission(request, tenantId, 'documents', 'view');
        }
      } else {
        throw err;
      }
    }

    const data = await getTradeBundle(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'trade', tenantId });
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

    if (action === 'supplier') {
      const ctx = await requireTenantPermission(request, tenantId, 'purchases', 'create');
      const parsed = supplierCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createSupplier(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'purchase') {
      const ctx = await requireTenantPermission(request, tenantId, 'purchases', 'create');
      const parsed = purchaseOrderCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createPurchaseOrder(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'customer') {
      const ctx = await requireTenantPermission(request, tenantId, 'sales', 'create');
      const parsed = customerCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createCustomer(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'invoice') {
      const ctx = await requireTenantPermission(request, tenantId, 'sales', 'create');
      const parsed = salesInvoiceCreateSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createSalesInvoice(ctx, parsed.data);
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'invoice_pay') {
      const ctx = await requireTenantPermission(request, tenantId, 'sales', 'edit');
      const parsed = salesInvoicePaySchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await paySalesInvoice(ctx, parsed.data);
      return NextResponse.json({ ok: true, data });
    }

    return NextResponse.json({ ok: false, message: 'Aksi pembelian/penjualan tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'trade', tenantId });
  }
}
