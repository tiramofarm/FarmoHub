import { NextResponse, type NextRequest } from 'next/server';
import { handleApiRouteError, requireTenantPermission } from '@/middleware/auth-guard';
import { driveUploadSchema } from '@/schemas/business.schema';
import {
  buildDriveConnectUrl,
  disconnectTenantDrive,
  getDriveStatusSummary,
  uploadBufferToTenantDrive,
} from '@/services/drive.service';

export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'drive', 'view');
    const data = await getDriveStatusSummary(ctx.tenant.tenantId);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    return handleApiRouteError(error, { module: 'drive', tenantId });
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

    if (action === 'connect_url') {
      const ctx = await requireTenantPermission(request, tenantId, 'drive', 'manage');
      const origin = request.nextUrl.origin;
      const data = buildDriveConnectUrl(ctx, origin);
      return NextResponse.json({ ok: true, data });
    }

    if (action === 'upload') {
      const ctx = await requireTenantPermission(request, tenantId, 'drive', 'create');
      const parsed = driveUploadSchema.safeParse(body.payload);
      if (!parsed.success) {
        return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message }, { status: 400 });
      }
      const buffer = Buffer.from(parsed.data.base64Content, 'base64');
      const record = await uploadBufferToTenantDrive(
        ctx.tenant.tenantId,
        ctx.caller.uid,
        ctx.caller.email,
        {
          fileName: parsed.data.fileName,
          mimeType: parsed.data.mimeType,
          folderCategory: parsed.data.folderCategory,
          entityRef: parsed.data.entityRef,
          contentBuffer: buffer,
        }
      );
      return NextResponse.json({ ok: true, data: record }, { status: 201 });
    }

    return NextResponse.json({ ok: false, message: 'Aksi Google Drive tidak dikenali.' }, { status: 400 });
  } catch (error) {
    return handleApiRouteError(error, { module: 'drive', tenantId });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ tenantId: string }> }
) {
  const { tenantId } = await context.params;
  try {
    const ctx = await requireTenantPermission(request, tenantId, 'drive', 'manage');
    await disconnectTenantDrive(ctx);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiRouteError(error, { module: 'drive', tenantId });
  }
}
