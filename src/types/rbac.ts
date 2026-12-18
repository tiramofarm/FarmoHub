import type { DataScopeRule } from './domain';

export const SYSTEM_MODULES = [
  'dashboard',
  'finance',
  'investors',
  'production',
  'inventory',
  'purchases',
  'sales',
  'hr',
  'documents',
  'drive',
  'backup',
  'users',
  'roles',
  'settings',
  'auditLogs',
] as const;

export type SystemModule = (typeof SYSTEM_MODULES)[number];

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'export',
  'import',
  'manage',
  'restore',
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export type ModulePermissions = Record<PermissionAction, boolean>;
export type PermissionMatrix = Record<SystemModule, ModulePermissions>;

export interface RoleDefinition {
  tenantId: string;
  roleId: string;
  name: string;
  description: string;
  isSystemRole: boolean;
  isActive: boolean;
  dataScope: DataScopeRule;
  permissions: PermissionMatrix;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  tenantId: string;
  actorUid: string;
  actorEmail: string;
  activity: string;
  module: string;
  entityRef: string;
  status: 'success' | 'failed' | 'denied';
  createdAt: string;
}

export type SparkQuotaAlertLevel = 'normal' | 'warn_60' | 'warn_75' | 'critical_85' | 'danger_95';

export interface SparkQuotaDailyCounter {
  date: string;
  estimatedReads: number;
  estimatedWrites: number;
  estimatedDeletes: number;
  estimatedStorageBytes: number;
  byTenant?: Record<
    string,
    {
      reads: number;
      writes: number;
      deletes: number;
    }
  >;
  updatedAt: string;
}

export interface SparkQuotaEvaluation {
  date: string;
  reads: { used: number; limit: number; percent: number; level: SparkQuotaAlertLevel };
  writes: { used: number; limit: number; percent: number; level: SparkQuotaAlertLevel };
  deletes: { used: number; limit: number; percent: number; level: SparkQuotaAlertLevel };
  storage: { usedBytes: number; limitBytes: number; percent: number; level: SparkQuotaAlertLevel };
  highestLevel: SparkQuotaAlertLevel;
  recommendation: string;
  topTenants: Array<{ tenantId: string; operations: number }>;
}
