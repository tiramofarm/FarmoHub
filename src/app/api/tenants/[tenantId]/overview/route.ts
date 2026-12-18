import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requireTenantPermission,
} from '@/middleware/auth-guard';
import {
  listTenantActivityLogs,
  listTenantRoles,
} from '@/repositories/platform.repository';
import { getTodaySparkQuotaCounter } from '@/repositories/quota.repository';
import { hasModulePermission } from '@/services/rbac-presets';
import { evaluateSparkQuota } from '@/utils/format';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  try {
    const { tenantId } = await context.params;
    const authCtx = await requireTenantPermission(request, tenantId, 'dashboard', 'view');

    const canViewLogs = hasModulePermission(authCtx.role, 'auditLogs', 'view');
    const canViewRoles = hasModulePermission(authCtx.role, 'roles', 'view');

    const [activityLogs, roles, quotaCounter] = await Promise.all([
      canViewLogs ? listTenantActivityLogs(authCtx.tenant.tenantId, 20) : Promise.resolve([]),
      canViewRoles ? listTenantRoles(authCtx.tenant.tenantId) : Promise.resolve([authCtx.role]),
      getTodaySparkQuotaCounter(),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        tenant: authCtx.tenant,
        membership: authCtx.membership,
        role: authCtx.role,
        roles,
        activityLogs,
        sparkQuota: evaluateSparkQuota(quotaCounter),
      },
    });
  } catch (error) {
    return handleApiRouteError(error);
  }
}
