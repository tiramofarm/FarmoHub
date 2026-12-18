import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeSha256,
  decryptSecret,
  encryptSecret,
  signOAuthState,
  verifyOAuthState,
} from '../src/lib/crypto/vault';
import {
  backupCreateSchema,
  dataImportSchema,
  inventoryItemCreateSchema,
  investorCreateSchema,
  journalCreateSchema,
  restorePayloadSchema,
  workspaceResetSchema,
} from '../src/schemas/business.schema';
import {
  createDefaultTenantRoles,
  hasModulePermission,
} from '../src/services/rbac-presets';

describe('FARMO HUB — Keamanan Kriptografi & OAuth Vault', () => {
  it('mengenkripsi dan mendekripsi refresh token dengan AES-256-GCM secara akurat', () => {
    const sampleToken = '1//0g-refresh-token-farmo-hub-tiramo-farm-secret';
    const encrypted = encryptSecret(sampleToken);

    assert.notEqual(encrypted.ciphertext, sampleToken);
    assert.ok(encrypted.iv.length > 0);
    assert.ok(encrypted.authTag.length > 0);

    const decrypted = decryptSecret(encrypted);
    assert.equal(decrypted, sampleToken);
  });

  it('menolak ciphertext atau authTag yang dimodifikasi (anti-tampering)', () => {
    const encrypted = encryptSecret('secret-drive-token');
    const tampered = {
      ...encrypted,
      ciphertext: Buffer.from('corrupted-payload').toString('base64'),
    };
    assert.throws(() => decryptSecret(tampered));
  });

  it('menandatangani dan memverifikasi CSRF state OAuth Google Drive terikat tenant & UID', () => {
    const state = signOAuthState({ tenantId: 'tiramo-farm', uid: 'uid-owner-123' });
    const verified = verifyOAuthState(state);

    assert.ok(verified);
    assert.equal(verified.tenantId, 'tiramo-farm');
    assert.equal(verified.uid, 'uid-owner-123');
    assert.ok(verified.exp > Date.now());
  });

  it('menolak CSRF state OAuth yang dimanipulasi', () => {
    const state = signOAuthState({ tenantId: 'tiramo-farm', uid: 'uid-owner-123' });
    const [payload, sig] = state.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ tenantId: 'tenant-lain', uid: 'uid-owner-123', nonce: 'abc', exp: Date.now() + 60_000 })
    ).toString('base64url');

    assert.equal(verifyOAuthState(`${forgedPayload}.${sig}`), null);
    assert.equal(verifyOAuthState(`${payload}.invalid-signature`), null);
    assert.equal(verifyOAuthState('malformed-token'), null);
  });

  it('menghasilkan checksum SHA-256 deterministik 64 karakter hex untuk integritas backup', () => {
    const json = JSON.stringify({ accounts: [{ id: 'acc_1110', code: '1110' }] });
    const hash1 = computeSha256(json);
    const hash2 = computeSha256(json);
    const hashDifferent = computeSha256(`${json} `);

    assert.match(hash1, /^[a-f0-9]{64}$/);
    assert.equal(hash1, hash2);
    assert.notEqual(hash1, hashDifferent);
  });
});

describe('FARMO HUB — RBAC Presets & Data-Level Scoping', () => {
  const roles = createDefaultTenantRoles('tiramo-farm', '2026-12-18T00:00:00.000Z');

  it('membentuk tepat 7 role sistem bawaan dengan isolasi tenantId', () => {
    assert.equal(roles.length, 7);
    for (const role of roles) {
      assert.equal(role.tenantId, 'tiramo-farm');
      assert.equal(role.isSystemRole, true);
      assert.equal(role.isActive, true);
    }
  });

  it('menegakkan dataScope ketat untuk Investor (own_investor) dan Pekerja (own_tasks)', () => {
    const investor = roles.find((r) => r.roleId === 'investor') ?? null;
    const pekerja = roles.find((r) => r.roleId === 'pekerja') ?? null;
    const superAdmin = roles.find((r) => r.roleId === 'tenant_super_admin') ?? null;

    assert.ok(investor && pekerja && superAdmin);
    assert.equal(investor.dataScope, 'own_investor');
    assert.equal(pekerja.dataScope, 'own_tasks');
    assert.equal(superAdmin.dataScope, 'all');

    // Investor tidak boleh mengakses keuangan operasional atau mengubah role/backup
    assert.equal(hasModulePermission(investor, 'investors', 'view'), true);
    assert.equal(hasModulePermission(investor, 'finance', 'view'), false);
    assert.equal(hasModulePermission(investor, 'roles', 'manage'), false);
    assert.equal(hasModulePermission(investor, 'backup', 'restore'), false);

    // Pekerja tidak boleh mengakses keuangan atau investor
    assert.equal(hasModulePermission(pekerja, 'hr', 'view'), true);
    assert.equal(hasModulePermission(pekerja, 'finance', 'view'), false);
    assert.equal(hasModulePermission(pekerja, 'investors', 'view'), false);

    // Super admin memiliki kontrol penuh atas backup & restore
    assert.equal(hasModulePermission(superAdmin, 'backup', 'restore'), true);
    assert.equal(hasModulePermission(superAdmin, 'drive', 'manage'), true);
  });

  it('menolak seluruh izin jika role non-aktif atau null', () => {
    const superAdmin = roles.find((r) => r.roleId === 'tenant_super_admin')!;
    const disabledRole = { ...superAdmin, isActive: false };

    assert.equal(hasModulePermission(null, 'dashboard', 'view'), false);
    assert.equal(hasModulePermission(disabledRole, 'dashboard', 'view'), false);
    assert.equal(hasModulePermission(disabledRole, 'finance', 'manage'), false);
  });
});

describe('FARMO HUB — Validasi Skema Bisnis & Proteksi Data', () => {
  it('menolak jurnal umum dengan kurang dari 2 baris atau tanggal tidak valid', () => {
    const singleLine = journalCreateSchema.safeParse({
      date: '2026-12-18',
      description: 'Jurnal tidak lengkap',
      lines: [{ accountId: 'acc_1110', debit: 100000, credit: 0 }],
    });
    assert.equal(singleLine.success, false);

    const badDate = journalCreateSchema.safeParse({
      date: '18-12-2026',
      description: 'Format tanggal salah',
      lines: [
        { accountId: 'acc_1110', debit: 100000, credit: 0 },
        { accountId: 'acc_4100', debit: 0, credit: 100000 },
      ],
    });
    assert.equal(badDate.success, false);
  });

  it('menolak persentase kepemilikan investor > 100% atau <= 0%', () => {
    assert.equal(
      investorCreateSchema.safeParse({
        name: 'Investor Uji',
        email: 'inv@example.com',
        phone: '08123456789',
        ownershipPercent: 105,
        profitShareScheme: 'Bagi hasil 60:40',
      }).success,
      false
    );
    assert.equal(
      investorCreateSchema.safeParse({
        name: 'Investor Uji',
        email: 'inv@example.com',
        phone: '08123456789',
        ownershipPercent: 0,
        profitShareScheme: 'Bagi hasil 60:40',
      }).success,
      false
    );
  });

  it('menolak stok awal inventaris negatif dan mewajibkan frasa konfirmasi reset tepat', () => {
    assert.equal(
      inventoryItemCreateSchema.safeParse({
        sku: 'BGL-001',
        name: 'Baglog Tiram',
        category: 'baglog',
        unit: 'pcs',
        initialStock: -10,
      }).success,
      false
    );

    assert.equal(
      workspaceResetSchema.safeParse({
        confirmTenantId: 'tiramo-farm',
        confirmPhrase: 'RESET BIASA',
        modules: ['finance'],
      }).success,
      false
    );

    assert.equal(
      workspaceResetSchema.safeParse({
        confirmTenantId: 'tiramo-farm',
        confirmPhrase: 'RESET DATA OPERASIONAL',
        modules: ['finance', 'production'],
      }).success,
      true
    );
  });

  it('memvalidasi format paket restore SHA-256 serta target impor Excel/CSV', () => {
    assert.equal(
      backupCreateSchema.safeParse({ scope: 'full', uploadToDrive: true }).success,
      true
    );

    const invalidChecksum = restorePayloadSchema.safeParse({
      mode: 'validate',
      packageData: {
        manifest: {
          backupId: 'bkp_123',
          tenantId: 'tiramo-farm',
          applicationVersion: '1.0.0',
          backupFormatVersion: '1.0',
          createdAt: '2026-12-18T00:00:00.000Z',
          scope: 'full',
          modulesIncluded: ['accounts'],
          documentCount: 1,
          checksumSha256: 'not-a-valid-sha256',
          backupStatus: 'completed',
        },
        data: { accounts: [{ id: 'acc_1110' }] },
      },
    });
    assert.equal(invalidChecksum.success, false);

    assert.equal(
      dataImportSchema.safeParse({
        target: 'inventoryItems',
        mode: 'preview',
        rows: [{ sku: 'SKU-01', name: 'Serbuk Kayu' }],
      }).success,
      true
    );
  });
});
