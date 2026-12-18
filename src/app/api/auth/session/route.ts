import { NextResponse, type NextRequest } from 'next/server';
import {
  handleApiRouteError,
  verifyCallerToken,
} from '@/middleware/auth-guard';
import {
  getPlatformSettings,
  getTenantById,
  getUserProfile,
  listRegistrations,
  listUserMemberships,
  upsertUserProfile,
} from '@/repositories/platform.repository';
import { APP_VERSION, getAuthorizedBootstrapEmail } from '@/services/bootstrap.service';
import { activatePendingInvitesForUser } from '@/services/rbac.service';
import type { SessionPayload, Tenant, UserProfile } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const caller = await verifyCallerToken(request);
    const nowIso = new Date().toISOString();

    const [platformSettings, existingUser] = await Promise.all([
      getPlatformSettings(),
      getUserProfile(caller.uid),
    ]);

    let user: UserProfile;
    if (!existingUser) {
      user = {
        uid: caller.uid,
        email: caller.email,
        displayName: caller.displayName,
        photoURL: caller.photoURL ?? '',
        isPlatformOwner: false,
        themePreference: 'system',
        status: 'active',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await upsertUserProfile(user);
    } else {
      user = existingUser;
    }

    await activatePendingInvitesForUser(caller.uid, caller.email, caller.displayName);

    const [memberships, registrations] = await Promise.all([
      listUserMemberships(caller.uid),
      listRegistrations({ applicantUid: caller.uid, limitCount: 15 }),
    ]);

    const activeTenantIds = Array.from(
      new Set(memberships.filter((m) => m.status === 'active').map((m) => m.tenantId))
    );
    const tenantDocs = await Promise.all(activeTenantIds.map((id) => getTenantById(id)));
    const tenants = tenantDocs.filter((t): t is Tenant => t !== null);

    const bootstrapCompleted = Boolean(platformSettings?.bootstrapCompleted);
    const bootstrapEmailHint = getAuthorizedBootstrapEmail();
    const canBootstrap =
      !bootstrapCompleted && caller.email.toLowerCase() === bootstrapEmailHint;

    const payload: SessionPayload = {
      authenticated: true,
      user,
      platform: {
        bootstrapCompleted,
        canBootstrap,
        bootstrapEmailHint,
        appVersion: platformSettings?.appVersion || APP_VERSION,
        allowExternalRegistrations: platformSettings?.allowExternalRegistrations ?? true,
        maintenanceNotice: platformSettings?.maintenanceNotice ?? '',
        supportContact: platformSettings?.supportContact ?? bootstrapEmailHint,
      },
      memberships,
      tenants,
      registrations,
    };

    return NextResponse.json({ ok: true, data: payload });
  } catch (error) {
    return handleApiRouteError(error);
  }
}
