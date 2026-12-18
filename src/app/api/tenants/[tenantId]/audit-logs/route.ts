import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { listTenantActivityLogs } from '@/repositories/platform.repository';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'auditLogs', 'view');
    const moduleFilter = request.nextUrl.searchParams.get('module')?.trim() || '';
    const statusFilter = request.nextUrl.searchParams.get('status')?.trim() || '';
    const q = request.nextUrl.searchParams.get('q')?.trim().toLowerCase() || '';

    const logs = await listTenantActivityLogs(ctx.tenant.tenantId, 120);
    const filtered = logs.filter((log) => {
      if (moduleFilter && log.module !== moduleFilter) return false;
      if (statusFilter && log.status !== statusFilter) return false;
      if (
        q &&
        !log.activity.toLowerCase().includes(q) &&
        !log.actorEmail.toLowerCase().includes(q) &&
        !log.entityRef.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return NextResponse.json({ ok: true, data: filtered });
  } catch (error) {
    return handleApiRouteError(error, { module: 'auditLogs', tenantId });
  }
}
