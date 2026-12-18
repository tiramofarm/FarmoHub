import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { roleUpsertSchema } from '@/schemas/business.schema';
import { listTenantRoles } from '@/repositories/platform.repository';
import { deleteCustomRole, upsertTenantRole } from '@/services/rbac.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'roles', 'view');
    const roles = await listTenantRoles(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data: roles });
  } catch (error) {
    return handleApiRouteError(error, { module: 'roles', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'roles', 'manage');
    const body = await request.json();
    const parsed = roleUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message ?? 'Konfigurasi role tidak valid.' },
        { status: 400 }
      );
    }
    const saved = await upsertTenantRole(ctx, parsed.data);
    return NextResponse.json({ ok: true, data: saved });
  } catch (error) {
    return handleApiRouteError(error, { module: 'roles', tenantId });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'roles', 'delete');
    const roleId = request.nextUrl.searchParams.get('roleId')?.trim() || '';
    if (!roleId) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: 'roleId wajib diisi.' },
        { status: 400 }
      );
    }
    await deleteCustomRole(ctx, roleId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiRouteError(error, { module: 'roles', tenantId });
  }
}
