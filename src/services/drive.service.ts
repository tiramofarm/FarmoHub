import { getAdminDb } from '@/lib/firebase/admin';
import {
  decryptSecret,
  encryptSecret,
  signOAuthState,
  verifyOAuthState,
} from '@/lib/crypto/vault';
import { ApiAuthError, type AuthorizedTenantContext } from '@/middleware/auth-guard';
import { getTenantMembership, writeActivityLog } from '@/repositories/platform.repository';
import { recordSparkQuotaUsage } from '@/repositories/quota.repository';
import {
  createTenantDoc,
  createWorkspaceNotification,
  listTenantDocs,
  tenantCol,
} from '@/repositories/tenant-data.repository';
import {
  DRIVE_SUBFOLDERS,
  type DriveFileRecord,
  type DriveStatusSummary,
  type DriveSubfolderName,
} from '@/types/business';

interface StoredDriveConfig {
  tenantId: string;
  status: 'connected' | 'disconnected_revoked' | 'quota_full';
  connectedEmail: string;
  encryptedRefreshToken: string;
  iv: string;
  authTag: string;
  rootFolderId: string;
  subFolderIds: Partial<Record<DriveSubfolderName, string>>;
  quotaUsedBytes: number | null;
  quotaLimitBytes: number | null;
  lastCheckedAt: string;
  updatedAt: string;
}

export function isDriveOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()
  );
}

function getRedirectUri(originFallback?: string): string {
  if (process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim()) {
    return process.env.GOOGLE_OAUTH_REDIRECT_URI.trim();
  }
  const base =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    originFallback ||
    'http://localhost:3000';
  return `${base.replace(/\/$/, '')}/api/drive/callback`;
}

export function buildDriveConnectUrl(
  ctx: AuthorizedTenantContext,
  originFallback?: string
): { authUrl: string; redirectUri: string } {
  if (!isDriveOAuthConfigured()) {
    throw new ApiAuthError(
      503,
      'DRIVE_OAUTH_UNCONFIGURED',
      'Konfigurasi GOOGLE_OAUTH_CLIENT_ID dan GOOGLE_OAUTH_CLIENT_SECRET belum diatur di environment server.'
    );
  }

  const redirectUri = getRedirectUri(originFallback);
  const state = signOAuthState({ tenantId: ctx.tenant.tenantId, uid: ctx.caller.uid });

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/userinfo.email',
    ].join(' '),
    state,
  });

  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri,
  };
}

async function ensureDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const safeName = name.replace(/'/g, "\\'");
  const qParts = [
    `mimeType = 'application/vnd.google-apps.folder'`,
    `name = '${safeName}'`,
    `trashed = false`,
  ];
  if (parentId) {
    qParts.push(`'${parentId}' in parents`);
  }

  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(' and ')
  )}&fields=files(id,name)&pageSize=1`;

  const searchRes = await fetch(searchUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (searchRes.ok) {
    const searchJson = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (searchJson.files && searchJson.files[0]?.id) {
      return searchJson.files[0].id;
    }
  }

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  if (!createRes.ok) {
    throw new Error(`Gagal membuat folder Google Drive "${name}".`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function handleDriveOAuthCallback(
  code: string,
  stateToken: string,
  originFallback?: string
): Promise<{ tenantId: string; connectedEmail: string }> {
  const state = verifyOAuthState(stateToken);
  if (!state) {
    throw new ApiAuthError(400, 'INVALID_OAUTH_STATE', 'State OAuth tidak valid atau sudah kedaluwarsa.');
  }

  const membership = await getTenantMembership(state.tenantId, state.uid);
  if (!membership || membership.status !== 'active' || membership.roleId !== 'tenant_super_admin') {
    throw new ApiAuthError(
      403,
      'DRIVE_OWNER_REQUIRED',
      'Hanya Tenant Super Admin aktif yang dapat menghubungkan Google Drive workspace.'
    );
  }

  const redirectUri = getRedirectUri(originFallback);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    throw new ApiAuthError(400, 'OAUTH_TOKEN_EXCHANGE_FAILED', 'Gagal menukar kode OAuth Google Drive.');
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!tokenData.access_token || !tokenData.refresh_token) {
    throw new ApiAuthError(
      400,
      'REFRESH_TOKEN_MISSING',
      'Google tidak mengembalikan refresh token. Cabut akses lama di akun Google Anda lalu hubungkan ulang.'
    );
  }

  // Fetch connected Drive email & quota info
  const aboutRes = await fetch(
    'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)',
    { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
  );
  let connectedEmail = membership.email;
  let quotaUsedBytes: number | null = null;
  let quotaLimitBytes: number | null = null;
  if (aboutRes.ok) {
    const aboutJson = (await aboutRes.json()) as {
      user?: { emailAddress?: string };
      storageQuota?: { limit?: string; usage?: string };
    };
    if (aboutJson.user?.emailAddress) connectedEmail = aboutJson.user.emailAddress;
    if (aboutJson.storageQuota?.usage) quotaUsedBytes = Number(aboutJson.storageQuota.usage);
    if (aboutJson.storageQuota?.limit) quotaLimitBytes = Number(aboutJson.storageQuota.limit);
  }

  // Auto-create root FARMO HUB/ + 8 subfolders
  const rootFolderId = await ensureDriveFolder(tokenData.access_token, 'FARMO HUB');
  const subFolderIds: Partial<Record<DriveSubfolderName, string>> = {};
  for (const folderName of DRIVE_SUBFOLDERS) {
    subFolderIds[folderName] = await ensureDriveFolder(
      tokenData.access_token,
      folderName,
      rootFolderId
    );
  }

  // Encrypt refresh token using AES-256-GCM before storing server-only
  const encrypted = encryptSecret(tokenData.refresh_token);
  const nowIso = new Date().toISOString();

  const configDoc: StoredDriveConfig = {
    tenantId: state.tenantId,
    status: 'connected',
    connectedEmail,
    encryptedRefreshToken: encrypted.ciphertext,
    iv: encrypted.iv,
    authTag: encrypted.authTag,
    rootFolderId,
    subFolderIds,
    quotaUsedBytes,
    quotaLimitBytes,
    lastCheckedAt: nowIso,
    updatedAt: nowIso,
  };

  await tenantCol(state.tenantId, 'driveIntegration').doc('config').set(configDoc);
  await getAdminDb().collection('tenants').doc(state.tenantId).set(
    { driveConnected: true, updatedAt: nowIso },
    { merge: true }
  );
  await recordSparkQuotaUsage(state.tenantId, { writes: 2 });

  await writeActivityLog({
    tenantId: state.tenantId,
    actorUid: state.uid,
    actorEmail: membership.email,
    activity: `Menghubungkan Google Drive workspace (${connectedEmail}) & membuat 8 folder FARMO HUB`,
    module: 'drive',
    entityRef: rootFolderId,
    status: 'success',
  });

  return { tenantId: state.tenantId, connectedEmail };
}

async function getValidDriveAccessToken(tenantId: string): Promise<{
  accessToken: string;
  config: StoredDriveConfig;
}> {
  const snap = await tenantCol(tenantId, 'driveIntegration').doc('config').get();
  await recordSparkQuotaUsage(tenantId, { reads: 1 });
  if (!snap.exists) {
    throw new ApiAuthError(
      400,
      'DRIVE_NOT_CONNECTED',
      'Google Drive belum dihubungkan untuk workspace ini.'
    );
  }

  const config = snap.data() as StoredDriveConfig;
  if (!isDriveOAuthConfigured()) {
    throw new ApiAuthError(503, 'DRIVE_OAUTH_UNCONFIGURED', 'Kredensial OAuth Google Drive server belum diatur.');
  }

  const refreshToken = decryptSecret({
    ciphertext: config.encryptedRefreshToken,
    iv: config.iv,
    authTag: config.authTag,
  });

  const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const json = (await refreshRes.json()) as { access_token?: string; error?: string };
  if (!refreshRes.ok || !json.access_token) {
    if (json.error === 'invalid_grant') {
      await tenantCol(tenantId, 'driveIntegration').doc('config').set(
        { status: 'disconnected_revoked', updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await createWorkspaceNotification(tenantId, {
        type: 'danger',
        module: 'drive',
        title: 'Koneksi Google Drive Terputus',
        message: 'Akses token Google Drive telah dicabut atau kedaluwarsa. Silakan hubungkan ulang pada menu Google Drive.',
        targetRoles: ['tenant_super_admin'],
        targetUids: [],
      });
    }
    throw new ApiAuthError(
      401,
      'DRIVE_TOKEN_REVOKED',
      'Akses Google Drive terputus atau dicabut. Silakan klik "Hubungkan Ulang Google Drive".'
    );
  }

  return { accessToken: json.access_token, config };
}

export async function getDriveStatusSummary(tenantId: string): Promise<DriveStatusSummary> {
  const [configSnap, recentFiles] = await Promise.all([
    tenantCol(tenantId, 'driveIntegration').doc('config').get(),
    listTenantDocs<DriveFileRecord>(tenantId, 'driveFiles', 40),
  ]);
  await recordSparkQuotaUsage(tenantId, { reads: 1 });

  if (!configSnap.exists) {
    return {
      configuredOnServer: isDriveOAuthConfigured(),
      connected: false,
      status: 'disconnected',
      connectedEmail: null,
      rootFolderId: null,
      subFolderIds: {},
      quotaUsedBytes: null,
      quotaLimitBytes: null,
      lastCheckedAt: null,
      recentFiles,
    };
  }

  const cfg = configSnap.data() as StoredDriveConfig;
  return {
    configuredOnServer: isDriveOAuthConfigured(),
    connected: cfg.status === 'connected',
    status: cfg.status,
    connectedEmail: cfg.connectedEmail,
    rootFolderId: cfg.rootFolderId,
    subFolderIds: cfg.subFolderIds,
    quotaUsedBytes: cfg.quotaUsedBytes,
    quotaLimitBytes: cfg.quotaLimitBytes,
    lastCheckedAt: cfg.lastCheckedAt,
    recentFiles,
  };
}

export async function uploadBufferToTenantDrive(
  tenantId: string,
  actorUid: string,
  actorEmail: string,
  params: {
    fileName: string;
    mimeType: string;
    folderCategory: DriveSubfolderName;
    entityRef: string;
    contentBuffer: Buffer;
  }
): Promise<DriveFileRecord> {
  const { accessToken, config } = await getValidDriveAccessToken(tenantId);
  const parentFolderId =
    config.subFolderIds?.[params.folderCategory] || config.rootFolderId;

  const boundary = `farmohub_${Date.now()}`;
  const metadataPart = JSON.stringify({
    name: params.fileName,
    parents: parentFolderId ? [parentFolderId] : undefined,
  });

  const bodyBuffer = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n` +
        `--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
      'utf8'
    ),
    params.contentBuffer,
    Buffer.from(`\r\n--${boundary}--`, 'utf8'),
  ]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: bodyBuffer,
    }
  );

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    if (errText.includes('storageQuotaExceeded')) {
      await tenantCol(tenantId, 'driveIntegration').doc('config').set(
        { status: 'quota_full', updatedAt: new Date().toISOString() },
        { merge: true }
      );
      await createWorkspaceNotification(tenantId, {
        type: 'danger',
        module: 'drive',
        title: 'Penyimpanan Google Drive Penuh',
        message: 'Upload gagal karena kapasitas Google Drive tenant penuh. Kosongkan ruang atau ganti akun Drive.',
        targetRoles: ['tenant_super_admin'],
        targetUids: [],
      });
      throw new ApiAuthError(
        507,
        'DRIVE_QUOTA_FULL',
        'Penyimpanan Google Drive Anda penuh. Data Firestore tetap aman; silakan bersihkan Drive atau hubungkan akun Drive lain.'
      );
    }
    throw new ApiAuthError(502, 'DRIVE_UPLOAD_FAILED', 'Gagal mengunggah file ke Google Drive tenant.');
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
    size?: string;
  };

  const nowIso = new Date().toISOString();
  const record = await createTenantDoc(tenantId, 'driveFiles', {
    driveFileId: uploaded.id,
    name: uploaded.name || params.fileName,
    folderCategory: params.folderCategory,
    mimeType: params.mimeType,
    sizeBytes: uploaded.size ? Number(uploaded.size) : params.contentBuffer.length,
    entityRef: params.entityRef,
    ...(uploaded.webViewLink ? { webViewLink: uploaded.webViewLink } : {}),
    uploadedByEmail: actorEmail,
    createdAt: nowIso,
  });

  await writeActivityLog({
    tenantId,
    actorUid,
    actorEmail,
    activity: `Mengunggah "${params.fileName}" ke Google Drive (FARMO HUB/${params.folderCategory})`,
    module: 'drive',
    entityRef: uploaded.id,
    status: 'success',
  });

  return record as unknown as DriveFileRecord;
}

export async function disconnectTenantDrive(ctx: AuthorizedTenantContext): Promise<void> {
  const tenantId = ctx.tenant.tenantId;
  await tenantCol(tenantId, 'driveIntegration').doc('config').delete();
  await getAdminDb().collection('tenants').doc(tenantId).set(
    { driveConnected: false, updatedAt: new Date().toISOString() },
    { merge: true }
  );
  await recordSparkQuotaUsage(tenantId, { writes: 1, deletes: 1 });

  await writeActivityLog({
    tenantId,
    actorUid: ctx.caller.uid,
    actorEmail: ctx.caller.email,
    activity: 'Memutuskan koneksi Google Drive workspace',
    module: 'drive',
    entityRef: tenantId,
    status: 'success',
  });
}
