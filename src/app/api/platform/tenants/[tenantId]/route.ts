import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import { deleteTenantSchema, tenantIdSchema } from '@/schemas/platform.schema';
import {
  deleteTenantWithConfirmation,
  getTenantInspectionDetails,
} from '@/services/platform.service';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  try {
    await requirePlatformOwner(request);
    const { tenantId } = await context.params;
    const parsedId = tenantIdSchema.safeParse(tenantId);
    if (!parsedId.success) {
      return NextResponse.json(
        { ok: false, code: 'INVALID_TENANT_ID', message: 'ID workspace tidak valid.' },
        { status: 400 }
      );
    }

    const details = await getTenantInspectionDetails(parsedId.data);
    return NextResponse.json({ ok: true, data: details });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-tenant-detail' });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const { tenantId } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const parsed = deleteTenantSchema.safeParse({
      ...body,
      tenantId,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message:
            parsed.error.issues[0]?.message ||
            'Konfirmasi penghapusan tenant tidak valid.',
        },
        { status: 400 }
      );
    }

    const result = await deleteTenantWithConfirmation(caller, parsed.data);
    return NextResponse.json({
      ok: true,
      message: `Workspace "${result.deletedTenantId}" dan ${result.removedMemberships} keanggotaan berhasil dihapus. Akun Firebase Auth global pengguna tetap utuh.`,
      data: result,
    });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-tenant-delete' });
  }
}
