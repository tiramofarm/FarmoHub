import { NextResponse, type NextRequest } from 'next/server';
import { listAllTenants } from '@/repositories/platform.repository';
import { createTenantBackupPackage } from '@/services/backup.service';
import { getWorkspaceSettings } from '@/services/workspace-ops.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    return NextResponse.json(
      { ok: false, code: 'CRON_UNCONFIGURED', message: 'CRON_SECRET belum diatur di environment server.' },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${expectedSecret}`) {
    return NextResponse.json(
      { ok: false, code: 'UNAUTHORIZED', message: 'Otorisasi scheduler tidak valid.' },
      { status: 401 }
    );
  }

  try {
    const tenants = await listAllTenants(100);
    const now = new Date();
    const dayOfWeek = now.getUTCDay(); // 0 = Sunday
    const dayOfMonth = now.getUTCDate();

    const executed: Array<{ tenantId: string; backupId: string; uploadedToDrive: boolean }> = [];

    for (const tenant of tenants) {
      if (tenant.status !== 'active') continue;
      const settings = await getWorkspaceSettings(tenant.tenantId);
      const sched = settings.backupSchedule ?? 'manual';

      const shouldRun =
        sched === 'daily' ||
        (sched === 'weekly' && dayOfWeek === 0) ||
        (sched === 'monthly' && dayOfMonth === 1);

      if (!shouldRun) continue;

      const result = await createTenantBackupPackage(
        tenant.tenantId,
        'system_cron',
        'scheduler@farmohub.internal',
        {
          scope: 'full',
          uploadToDrive: tenant.driveConnected,
          triggerType: 'scheduled',
        }
      );

      executed.push({
        tenantId: tenant.tenantId,
        backupId: result.record.manifest.backupId,
        uploadedToDrive: Boolean(result.record.driveFileId),
      });
    }

    return NextResponse.json({
      ok: true,
      data: { ranAt: now.toISOString(), count: executed.length, executed },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Scheduled backup error';
    return NextResponse.json({ ok: false, message: msg }, { status: 500 });
  }
}
