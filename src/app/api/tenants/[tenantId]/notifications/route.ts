import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  listWorkspaceNotifications,
  markNotificationRead,
} from '@/repositories/tenant-data.repository';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'dashboard', 'view');
    const notifications = await listWorkspaceNotifications(
      ctx.tenant.tenantId,
      ctx.caller.uid,
      ctx.role.roleId
    );
    return NextResponse.json({ ok: true, data: notifications });
  } catch (error) {
    return handleApiRouteError(error, { module: 'notifications', tenantId });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'dashboard', 'view');
    const body = await request.json();
    const notificationId = typeof body?.notificationId === 'string' ? body.notificationId.trim() : '';
    if (!notificationId) {
      return NextResponse.json(
        { ok: false, code: 'VALIDATION_ERROR', message: 'notificationId wajib diisi.' },
        { status: 400 }
      );
    }
    await markNotificationRead(ctx.tenant.tenantId, notificationId, ctx.caller.uid);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiRouteError(error, { module: 'notifications', tenantId });
  }
}
