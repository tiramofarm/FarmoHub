import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import { updatePlatformGlobalSettings } from '@/repositories/platform-ops.repository';
import { appendActivityLog } from '@/repositories/platform.repository';
import { platformGlobalSettingsSchema } from '@/schemas/platform.schema';
import { PRIMARY_TENANT_ID } from '@/services/bootstrap.service';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const body: unknown = await request.json();
    const parsed = platformGlobalSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Pengaturan global tidak valid.',
        },
        { status: 400 }
      );
    }

    const updated = await updatePlatformGlobalSettings(parsed.data);

    await appendActivityLog({
      tenantId: PRIMARY_TENANT_ID,
      actorUid: caller.uid,
      actorEmail: caller.email,
      activity: `Pengaturan global platform diperbarui (Registrasi eksternal: ${
        parsed.data.allowExternalRegistrations ? 'Dibuka' : 'Ditutup'
      })`,
      module: 'platform',
      entityRef: 'platformSettings/global',
      status: 'success',
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: 'Pengaturan global FARMO HUB berhasil disimpan.',
      data: updated,
    });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-settings' });
  }
}
