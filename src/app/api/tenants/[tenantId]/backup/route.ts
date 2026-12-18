import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { backupCreateSchema, restorePayloadSchema } from '@/schemas/business.schema';
import {
  commitStagedRestore,
  createTenantBackupPackage,
  getBackupHistoryBundle,
  validateRestorePackage,
} from '@/services/backup.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'backup', 'view');
    const data = await getBackupHistoryBundle(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'backup', tenantId });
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

    if (action === 'backup') {
      const ctx = await requireTenantPermission(request, tenantId, 'backup', 'create');
      const parsed = backupCreateSchema.safeParse(body.payload ?? {});
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const data = await createTenantBackupPackage(
        ctx.tenant.tenantId,
        ctx.caller.uid,
        ctx.caller.email,
        {
          scope: parsed.data.scope,
          modules: parsed.data.modules,
          uploadToDrive: parsed.data.uploadToDrive,
          triggerType: 'manual',
        }
      );
      return NextResponse.json({ ok: true, data }, { status: 201 });
    }

    if (action === 'restore') {
      const ctx = await requireTenantPermission(request, tenantId, 'backup', 'restore');
      const parsed = restorePayloadSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, message: parsed.error.issues[0]?.message ?? 'Format file backup tidak valid.' },
          { status: 400 }
        );
      }

      if (parsed.data.mode === 'validate') {
        const report = validateRestorePackage(ctx.tenant.tenantId, parsed.data.packageData);
        return NextResponse.json({ ok: true, data: report });
      }

      const record = await commitStagedRestore(
        ctx,
        parsed.data.packageData,
        parsed.data.confirmTenantId ?? ''
      );
      return NextResponse.json({ ok: true, data: record });
    }

    return NextResponse.json({ ok: false, message: 'Aksi backup/restore tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'backup', tenantId });
  }
}
