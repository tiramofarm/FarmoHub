import {
  PERMISSION_ACTIONS,
  SYSTEM_MODULES,
  type ModulePermissions,
  type PermissionAction,
  type PermissionMatrix,
  type RoleDefinition,
  type SystemModule,
} from '@/types/rbac';

function buildModulePermissions(enabled: PermissionAction[] = []): ModulePermissions {
  const result = {} as ModulePermissions;
  for (const action of PERMISSION_ACTIONS) {
    result[action] = enabled.includes(action);
  }
  return result;
}

function buildMatrix(
  overrides: Partial<Record<SystemModule, PermissionAction[]>>
): PermissionMatrix {
  const matrix = {} as PermissionMatrix;
  for (const mod of SYSTEM_MODULES) {
    matrix[mod] = buildModulePermissions(overrides[mod] ?? []);
  }
  return matrix;
}

const ALL_ACTIONS: PermissionAction[] = [...PERMISSION_ACTIONS];

export function createDefaultTenantRoles(
  tenantId: string,
  timestampIso: string
): RoleDefinition[] {
  return [
    {
      tenantId,
      roleId: 'tenant_super_admin',
      name: 'Tenant Super Admin',
      description:
        'Kontrol penuh atas seluruh modul, pengguna, custom role, Google Drive, dan backup workspace ini.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'all',
      permissions: buildMatrix({
        dashboard: ['view', 'export'],
        finance: ALL_ACTIONS,
        investors: ALL_ACTIONS,
        production: ALL_ACTIONS,
        inventory: ALL_ACTIONS,
        purchases: ALL_ACTIONS,
        sales: ALL_ACTIONS,
        hr: ALL_ACTIONS,
        documents: ALL_ACTIONS,
        drive: ['view', 'create', 'edit', 'delete', 'manage'],
        backup: ['view', 'create', 'export', 'manage', 'restore'],
        users: ['view', 'create', 'edit', 'delete', 'manage'],
        roles: ['view', 'create', 'edit', 'delete', 'manage'],
        settings: ['view', 'edit', 'manage'],
        auditLogs: ['view', 'export'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'admin',
      name: 'Admin',
      description:
        'Mengelola operasional harian dan data pengguna tanpa hak mengubah konfigurasi keamanan inti.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'all',
      permissions: buildMatrix({
        dashboard: ['view', 'export'],
        finance: ['view', 'create', 'edit', 'export'],
        investors: ['view'],
        production: ['view', 'create', 'edit', 'export'],
        inventory: ['view', 'create', 'edit', 'export'],
        purchases: ['view', 'create', 'edit', 'export'],
        sales: ['view', 'create', 'edit', 'export'],
        hr: ['view', 'create', 'edit'],
        documents: ['view', 'create', 'export'],
        drive: ['view', 'create'],
        backup: ['view'],
        users: ['view', 'create', 'edit'],
        roles: ['view'],
        settings: ['view'],
        auditLogs: ['view'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'finance',
      name: 'Finance',
      description:
        'Mengelola Chart of Accounts, kas masuk/keluar, jurnal umum, hutang/piutang, dan laporan keuangan.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'all',
      permissions: buildMatrix({
        dashboard: ['view', 'export'],
        finance: ['view', 'create', 'edit', 'approve', 'export', 'import'],
        investors: ['view', 'create', 'edit', 'export'],
        production: ['view'],
        inventory: ['view'],
        purchases: ['view', 'approve', 'export'],
        sales: ['view', 'approve', 'export'],
        hr: ['view'],
        documents: ['view', 'create', 'export'],
        drive: ['view', 'create'],
        backup: ['view'],
        auditLogs: ['view'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'pengelola',
      name: 'Pengelola',
      description:
        'Mengelola kumbung, rak, baglog, batch budidaya jamur, monitoring suhu/kelembapan, panen, dan stok.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'all',
      permissions: buildMatrix({
        dashboard: ['view'],
        production: ['view', 'create', 'edit', 'export', 'import'],
        inventory: ['view', 'create', 'edit', 'export'],
        purchases: ['view', 'create'],
        sales: ['view', 'create'],
        hr: ['view', 'create', 'edit'],
        documents: ['view', 'create', 'export'],
        drive: ['view', 'create'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'investor',
      name: 'Investor',
      description:
        'Akses terbatas hanya untuk melihat data modal, kepemilikan, pembagian hasil, dan laporan investasi miliknya.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'own_investor',
      permissions: buildMatrix({
        dashboard: ['view'],
        investors: ['view', 'export'],
        documents: ['view', 'export'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'pekerja',
      name: 'Pekerja',
      description:
        'Akses terbatas untuk melihat jadwal kerja, penugasan harian, dan pencatatan kehadiran miliknya sendiri.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'own_tasks',
      permissions: buildMatrix({
        dashboard: ['view'],
        production: ['view', 'create'],
        hr: ['view', 'create'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
    {
      tenantId,
      roleId: 'anggota',
      name: 'Anggota',
      description:
        'Akses lihat dasar (read-only) untuk ringkasan dashboard dan informasi operasional yang diizinkan.',
      isSystemRole: true,
      isActive: true,
      dataScope: 'own_tasks',
      permissions: buildMatrix({
        dashboard: ['view'],
      }),
      createdAt: timestampIso,
      updatedAt: timestampIso,
    },
  ];
}

export function hasModulePermission(
  role: RoleDefinition | null,
  module: SystemModule,
  action: PermissionAction
): boolean {
  if (!role || !role.isActive) return false;
  return Boolean(role.permissions?.[module]?.[action]);
}
