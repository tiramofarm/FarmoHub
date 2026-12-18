import { NextResponse } from 'next/server';
import { getValidTimezoneEnv, resolvePublicFirebaseConfig } from '@/lib/env';
import { getFirebaseAdminStatus } from '@/lib/firebase/admin';
import { APP_VERSION, getAuthorizedBootstrapEmail } from '@/services/bootstrap.service';

export const dynamic = 'force-dynamic';

export async function GET() {
  const adminStatus = getFirebaseAdminStatus();
  const publicResolved = resolvePublicFirebaseConfig(process.env);

  return NextResponse.json({
    ok: true,
    app: 'FARMO HUB',
    version: APP_VERSION,
    policy: 'FIREBASE_SPARK_ONLY',
    timezone: getValidTimezoneEnv(process.env.NEXT_PUBLIC_APP_TIMEZONE),
    currency: 'IDR',
    firebase: {
      clientConfigured: publicResolved.configured,
      adminConfigured: adminStatus.configured,
      adminMode: adminStatus.mode,
      databaseId: adminStatus.databaseId,
      projectConnected: Boolean(adminStatus.projectId && publicResolved.configured),
      missingClientKeys: publicResolved.missingKeys,
      missingAdminKeys: adminStatus.missingKeys,
      // Strictly public Firebase Web SDK fields (never Admin SDK secrets)
      publicConfig: publicResolved.configured ? publicResolved.config : null,
    },
    bootstrapEmailHint: getAuthorizedBootstrapEmail(),
  });
}
