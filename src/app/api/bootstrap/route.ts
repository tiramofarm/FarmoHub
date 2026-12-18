import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  verifyCallerToken,
} from '@/middleware/auth-guard';
import { executeAtomicFirstAdminBootstrap } from '@/services/bootstrap.service';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const caller = await verifyCallerToken(request);
    const result = await executeAtomicFirstAdminBootstrap(caller);

    return NextResponse.json(
      {
        ok: true,
        message:
          'First Admin Bootstrap berhasil. Platform Owner dan workspace Tiramo Farm telah diaktifkan secara atomik.',
        data: result,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiRouteError(error);
  }
}
