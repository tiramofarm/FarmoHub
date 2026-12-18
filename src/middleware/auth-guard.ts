import { NextResponse, type NextRequest } from 'next/server';
import { getAdminAuth } from '@/lib/firebase/admin';
import {
  getPlatformSettings,
  getTenantById,
  getTenantMembership,
  getTenantRole,
  getUserProfile,
} from '@/repositories/platform.repository';
import { hasModulePermission } from '@/services/rbac-presets';
import { tenantIdSchema } from '@/schemas/platform.schema';
import type { Tenant, TenantMembership, UserProfile } from '@/types/domain';
import type { PermissionAction, RoleDefinition, SystemModule } from '@/types/rbac';

export interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL?: string;
}

export interface AuthorizedTenantContext {
  caller: VerifiedCaller;
  user: UserProfile;
  tenant: Tenant;
  membership: TenantMembership;
  role: RoleDefinition;
}

export class ApiAuthError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function verifyCallerToken(request: NextRequest): Promise<VerifiedCaller> {
  const token = extractBearerToken(request);
  if (!token) {
    throw new ApiAuthError(401, 'UNAUTHORIZED', 'Sesi autentikasi tidak ditemukan. Silakan masuk kembali.');
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    if (!decoded.email || decoded.email_verified !== true) {
      throw new ApiAuthError(
        403,
        'EMAIL_UNVERIFIED',
        'Akun Google Anda harus memiliki email terverifikasi untuk mengakses FARMO HUB.'
      );
    }

    return {
      uid: decoded.uid,
      email: decoded.email.toLowerCase(),
      emailVerified: true,
      displayName: decoded.name || decoded.email.split('@')[0] || 'Pengguna',
      photoURL: decoded.picture,
    };
  } catch (error) {
    if (error instanceof ApiAuthError) throw error;
    throw new ApiAuthError(401, 'INVALID_TOKEN', 'Token autentikasi tidak valid atau telah kedaluwarsa.');
  }
}

export async function requirePlatformOwner(request: NextRequest): Promise<{
  caller: VerifiedCaller;
  user: UserProfile;
}> {
  const caller = await verifyCallerToken(request);
  const [settings, user] = await Promise.all([
    getPlatformSettings(),
    getUserProfile(caller.uid),
  ]);

  const recoveryEmail = process.env.PLATFORM_RECOVERY_EMAIL?.trim().toLowerCase();
  const isRecoveryAllowed = Boolean(recoveryEmail && caller.email === recoveryEmail);

  const isOwner =
    Boolean(settings?.bootstrapCompleted && settings.platformOwnerUid === caller.uid) &&
    Boolean(user?.isPlatformOwner);

  if (!isOwner && !isRecoveryAllowed) {
    throw new ApiAuthError(
      403,
      'PLATFORM_OWNER_REQUIRED',
      'Akses ditolak. Fitur ini hanya tersedia untuk Platform Owner.'
    );
  }

  if (!user) {
    throw new ApiAuthError(403, 'PROFILE_MISSING', 'Profil Platform Owner tidak ditemukan.');
  }

  return { caller, user };
}

export async function requireTenantPermission(
  request: NextRequest,
  rawTenantId: string,
  module: SystemModule,
  action: PermissionAction
): Promise<AuthorizedTenantContext> {
  const parsedId = tenantIdSchema.safeParse(rawTenantId);
  if (!parsedId.success) {
    throw new ApiAuthError(400, 'INVALID_TENANT_ID', 'Identitas workspace tidak valid.');
  }

  const tenantId = parsedId.data;
  const caller = await verifyCallerToken(request);

  const [user, tenant, membership] = await Promise.all([
    getUserProfile(caller.uid),
    getTenantById(tenantId),
    getTenantMembership(tenantId, caller.uid),
  ]);

  if (!user || user.status !== 'active') {
    throw new ApiAuthError(403, 'USER_INACTIVE', 'Akun pengguna tidak aktif.');
  }

  if (!tenant) {
    throw new ApiAuthError(404, 'TENANT_NOT_FOUND', 'Workspace tidak ditemukan.');
  }

  if (!membership || membership.status !== 'active') {
    throw new ApiAuthError(
      403,
      'TENANT_ACCESS_DENIED',
      'Anda bukan anggota aktif pada workspace ini.'
    );
  }

  // Subscription & active workspace gate (never deletes data when expired)
  const nowMs = Date.now();
  const endMs = tenant.endDate ? new Date(tenant.endDate).getTime() : Number.MAX_SAFE_INTEGER;
  if (tenant.status === 'suspended') {
    throw new ApiAuthError(
      403,
      'TENANT_SUSPENDED',
      'Workspace sedang ditangguhkan oleh Platform Owner. Hubungi pengelola platform.'
    );
  }
  if (!tenant.isPrimaryWorkspace && (tenant.status === 'expired' || nowMs > endMs)) {
    throw new ApiAuthError(
      403,
      'SUBSCRIPTION_EXPIRED',
      'Masa aktif langganan workspace telah berakhir. Data Anda tetap aman; lakukan perpanjangan untuk melanjutkan operasional.'
    );
  }

  const role = await getTenantRole(tenantId, membership.roleId);
  if (!role || !role.isActive) {
    throw new ApiAuthError(403, 'ROLE_INACTIVE', 'Role keanggotaan Anda pada workspace ini tidak aktif.');
  }

  if (!hasModulePermission(role, module, action)) {
    throw new ApiAuthError(
      403,
      'PERMISSION_DENIED',
      `Role "${role.name}" tidak memiliki izin "${action}" pada modul "${module}".`
    );
  }

  return { caller, user, tenant, membership, role };
}

export function handleApiRouteError(
  error: unknown,
  context?: { module?: string; tenantId?: string | null }
): NextResponse {
  if (error instanceof ApiAuthError) {
    return NextResponse.json(
      { ok: false, code: error.code, message: error.message },
      { status: error.status }
    );
  }

  const rawMessage = error instanceof Error ? error.message : 'Unknown internal error';
  const message = rawMessage.includes('Firebase Admin SDK belum dikonfigurasi')
    ? rawMessage
    : 'Terjadi kesalahan internal saat memproses permintaan.';

  console.error('[FARMO HUB API Error]', rawMessage);

  import('@/repositories/platform-ops.repository')
    .then(({ recordSystemError }) =>
      recordSystemError({
        tenantId: context?.tenantId ?? null,
        module: context?.module ?? 'api',
        code: 'INTERNAL_ERROR',
        safeMessage: rawMessage,
      })
    )
    .catch(() => {
      // Never block error response
    });

  return NextResponse.json(
    { ok: false, code: 'INTERNAL_ERROR', message },
    { status: 500 }
  );
}
