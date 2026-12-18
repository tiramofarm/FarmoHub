import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  getWorkspaceDashboardAnalytics,
  runWorkspaceSearch,
} from '@/services/workspace-ops.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'dashboard', 'view');
    const q = request.nextUrl.searchParams.get('q');

    if (q !== null) {
      const results = await runWorkspaceSearch(ctx, q);
      return NextResponse.json({ ok: true, data: results });
    }

    const data = await getWorkspaceDashboardAnalytics(ctx);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'dashboard', tenantId });
  }
}
