import { NextResponse, type NextRequest } from 'next/server';
import { handleDriveOAuthCallback } from '@/services/drive.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  const oauthError = request.nextUrl.searchParams.get('error');
  const origin = request.nextUrl.origin;

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/workspace?drive=error&reason=${encodeURIComponent(oauthError)}`, origin)
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL('/workspace?drive=error&reason=missing_params', origin)
    );
  }

  try {
    const result = await handleDriveOAuthCallback(code, state, origin);
    return NextResponse.redirect(
      new URL(
        `/workspace?tenant=${encodeURIComponent(result.tenantId)}&tab=drive&drive=connected`,
        origin
      )
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'oauth_callback_failed';
    return NextResponse.redirect(
      new URL(`/workspace?drive=error&reason=${encodeURIComponent(msg.slice(0, 120))}`, origin)
    );
  }
}
