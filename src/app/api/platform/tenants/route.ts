import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import {
  reviewRegistrationSchema,
  updateTenantStatusSchema,
} from '@/schemas/platform.schema';
import {
  reviewTenantRegistration,
  updateTenantLifecycle,
} from '@/services/platform.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const body: unknown = await request.json();
    const parsed = reviewRegistrationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Permintaan persetujuan tidak valid.',
        },
        { status: 400 }
      );
    }

    const result = await reviewTenantRegistration(caller, parsed.data);
    return NextResponse.json({
      ok: true,
      message:
        result.registrationStatus === 'approved'
          ? `Tenant baru (${result.createdTenantId}) berhasil disetujui dan diaktifkan.`
          : 'Permohonan pendaftaran tenant telah ditolak.',
      data: result,
    });
  } catch (error) {
    return handleApiRouteError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const body: unknown = await request.json();
    const parsed = updateTenantStatusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Perubahan status tenant tidak valid.',
        },
        { status: 400 }
      );
    }

    const updated = await updateTenantLifecycle(caller, parsed.data);
    return NextResponse.json({
      ok: true,
      message: 'Status workspace tenant berhasil diperbarui.',
      data: updated,
    });
  } catch (error) {
    return handleApiRouteError(error);
  }
}
