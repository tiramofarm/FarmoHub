import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import {
  listSystemErrors,
  updateSystemErrorStatus,
} from '@/repositories/platform-ops.repository';
import { resolveSystemErrorSchema } from '@/schemas/platform.schema';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformOwner(request);
    const errors = await listSystemErrors(50);
    return NextResponse.json({ ok: true, data: errors });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-errors' });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const body: unknown = await request.json();
    const parsed = resolveSystemErrorSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Permintaan pembaruan status error tidak valid.',
        },
        { status: 400 }
      );
    }

    await updateSystemErrorStatus(parsed.data.errorId, parsed.data.status, caller.uid);
    return NextResponse.json({
      ok: true,
      message:
        parsed.data.status === 'resolved'
          ? 'Log error ditandai selesai.'
          : 'Log error dibuka kembali.',
    });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-errors' });
  }
}
