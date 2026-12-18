import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  verifyCallerToken,
} from '@/middleware/auth-guard';
import {
  getUserProfile,
  listRegistrations,
} from '@/repositories/platform.repository';
import { tenantRegistrationSchema } from '@/schemas/platform.schema';
import { submitTenantRegistration } from '@/services/platform.service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await verifyCallerToken(request);
    const profile = await getUserProfile(caller.uid);
    const registrations = profile?.isPlatformOwner
      ? await listRegistrations({ limitCount: 100 })
      : await listRegistrations({ applicantUid: caller.uid, limitCount: 25 });

    return NextResponse.json({ ok: true, data: registrations });
  } catch (error) {
    return handleApiRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const caller = await verifyCallerToken(request);
    const body: unknown = await request.json();
    const parsed = tenantRegistrationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.',
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const created = await submitTenantRegistration(caller, parsed.data);
    return NextResponse.json(
      {
        ok: true,
        message: 'Permohonan registrasi workspace berhasil dikirim dan menunggu persetujuan Platform Owner.',
        data: created,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiRouteError(error);
  }
}
