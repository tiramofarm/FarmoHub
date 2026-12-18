import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  requirePlatformOwner,
} from '@/middleware/auth-guard';
import {
  listSubscriptionPlans,
  upsertSubscriptionPlan,
} from '@/repositories/platform-ops.repository';
import { appendActivityLog } from '@/repositories/platform.repository';
import { subscriptionPlanUpsertSchema } from '@/schemas/platform.schema';
import { PRIMARY_TENANT_ID } from '@/services/bootstrap.service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    await requirePlatformOwner(request);
    const plans = await listSubscriptionPlans(false);
    return NextResponse.json({ ok: true, data: plans });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-plans' });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { caller } = await requirePlatformOwner(request);
    const body: unknown = await request.json();
    const parsed = subscriptionPlanUpsertSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Data paket langganan tidak valid.',
        },
        { status: 400 }
      );
    }

    const plan = await upsertSubscriptionPlan(parsed.data);

    await appendActivityLog({
      tenantId: PRIMARY_TENANT_ID,
      actorUid: caller.uid,
      actorEmail: caller.email,
      activity: `Paket berlangganan "${plan.name}" (${plan.planId}) disimpan oleh Platform Owner`,
      module: 'platform',
      entityRef: plan.planId,
      status: 'success',
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      message: `Paket "${plan.name}" berhasil disimpan.`,
      data: plan,
    });
  } catch (error) {
    return handleApiRouteError(error, { module: 'platform-plans' });
  }
}
