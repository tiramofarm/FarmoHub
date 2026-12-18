import { NextResponse, type NextRequest } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  handleApiRouteError,
  verifyCallerToken,
} from '@/middleware/auth-guard';
import { themePreferenceSchema } from '@/schemas/platform.schema';

export const dynamic = 'force-dynamic';

export async function PATCH(request: NextRequest) {
  try {
    const caller = await verifyCallerToken(request);
    const body: unknown = await request.json();
    const parsed = themePreferenceSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Preferensi tema tidak valid.',
        },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    await db.collection('users').doc(caller.uid).set(
      {
        themePreference: parsed.data.themePreference,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      data: { themePreference: parsed.data.themePreference },
    });
  } catch (error) {
    return handleApiRouteError(error);
  }
}
