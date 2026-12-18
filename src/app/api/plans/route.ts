import { NextResponse } from 'next/server';
import { getFirebaseAdminStatus } from '@/lib/firebase/admin';
import {
  buildDefaultSubscriptionPlans,
  listSubscriptionPlans,
} from '@/repositories/platform-ops.repository';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const adminStatus = getFirebaseAdminStatus();
    if (!adminStatus.configured) {
      return NextResponse.json({
        ok: true,
        data: buildDefaultSubscriptionPlans(new Date().toISOString()),
      });
    }

    const plans = await listSubscriptionPlans(true);
    return NextResponse.json({ ok: true, data: plans });
  } catch {
    return NextResponse.json({
      ok: true,
      data: buildDefaultSubscriptionPlans(new Date().toISOString()),
    });
  }
}
