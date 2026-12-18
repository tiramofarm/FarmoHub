import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import {
  listSubscriptionPlans,
  listSystemErrors,
} from '@/repositories/platform-ops.repository';
import {
  getPlatformSettings,
  listAllTenants,
  listRegistrations,
} from '@/repositories/platform.repository';
import { getTodaySparkQuotaCounter } from '@/repositories/quota.repository';
import { evaluateSparkQuota } from '@/utils/format';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformOwner(request);

    const [settings, tenants, registrations, quotaCounter, plans, systemErrors] =
      await Promise.all([
        getPlatformSettings(),
        listAllTenants(100),
        listRegistrations({ limitCount: 100 }),
        getTodaySparkQuotaCounter(),
        listSubscriptionPlans(false),
        listSystemErrors(40),
      ]);

    const nowMs = Date.now();
    const summary = {
      totalTenants: tenants.length,
      activeTenants: tenants.filter(
        (t) =>
          t.status === 'active' &&
          (t.isPrimaryWorkspace || new Date(t.endDate).getTime() >= nowMs)
      ).length,
      pendingRegistrations: registrations.filter((r) => r.status === 'pending').length,
      expiredTenants: tenants.filter(
        (t) =>
          !t.isPrimaryWorkspace &&
          (t.status === 'expired' || new Date(t.endDate).getTime() < nowMs)
      ).length,
      suspendedTenants: tenants.filter((t) => t.status === 'suspended').length,
      openErrors: systemErrors.filter((e) => e.status === 'open').length,
    };

    return NextResponse.json({
      ok: true,
      data: {
        settings,
        summary,
        tenants,
        registrations,
        plans,
        systemErrors,
        sparkQuota: evaluateSparkQuota(quotaCounter),
      },
    });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-overview' });
  }
}
