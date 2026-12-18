import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import {
  workspaceResetSchema,
  workspaceSettingsUpdateSchema,
} from '@/schemas/business.schema';
import {
  getWorkspaceSettings,
  resetWorkspaceOperationalData,
  updateWorkspaceSettings,
} from '@/services/workspace-ops.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'settings', 'view');
    const data = await getWorkspaceSettings(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'settings', tenantId });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'settings', 'edit');
    const body = await request.json();
    const parsed = workspaceSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Pengaturan workspace tidak valid.' },
        { status: 400 }
      );
    }
    const data = await updateWorkspaceSettings(ctx, parsed.data);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'settings', tenantId });
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'settings', 'manage');
    const body = await request.json();
    const parsed = workspaceResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, message: parsed.error.issues[0]?.message ?? 'Konfirmasi reset tidak valid.' },
        { status: 400 }
      );
    }
    const data = await resetWorkspaceOperationalData(ctx, parsed.data);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'settings', tenantId });
  }
}
