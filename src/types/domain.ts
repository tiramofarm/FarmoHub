export type ThemePreference = 'light' | 'dark' | 'system';

export type UserStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  isPlatformOwner: boolean;
  themePreference: ThemePreference;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSettings {
  bootstrapCompleted: boolean;
  platformOwnerUid: string;
  platformOwnerEmail: string;
  primaryTenantId: string;
  appVersion: string;
  timezone: string;
  currency: 'IDR';
  allowExternalRegistrations?: boolean;
  maintenanceNotice?: string;
  supportContact?: string;
  defaultTrialDays?: number;
  createdAt: string;
  updatedAt: string;
}

export type TenantStatus = 'pending' | 'active' | 'suspended' | 'expired';
export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'suspended';
export type MembershipStatus = 'invited' | 'active' | 'disabled';
export type DataScopeRule = 'all' | 'own_investor' | 'own_tasks';

export interface Tenant {
  tenantId: string;
  businessName: string;
  ownerUid: string;
  ownerEmail: string;
  status: TenantStatus;
  isPrimaryWorkspace: boolean;
  planId: string;
  subscriptionStatus: SubscriptionStatus;
  startDate: string;
  endDate: string;
  driveConnected: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TenantMembership {
  id: string;
  tenantId: string;
  uid: string;
  email: string;
  roleId: string;
  roleName: string;
  status: MembershipStatus;
  dataScope: DataScopeRule;
  createdAt: string;
  updatedAt: string;
}

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface TenantRegistration {
  id: string;
  businessName: string;
  ownerName: string;
  email: string;
  contactPhone: string;
  requestedPlanId: string;
  applicantUid: string;
  status: RegistrationStatus;
  notes?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  planId: string;
  name: string;
  audience: string;
  priceIdr: number;
  durationDays: number;
  maxUsers: number;
  featuresSummary: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TenantSubscriptionRecord {
  id: string;
  tenantId: string;
  planId: string;
  startDate: string;
  endDate: string;
  status: SubscriptionStatus;
  actionType: 'initial_activation' | 'renewal' | 'plan_change' | 'suspension' | 'reactivation';
  actorUid: string;
  actorEmail: string;
  notes: string;
  createdAt: string;
}

export interface SystemErrorLog {
  id: string;
  tenantId: string | null;
  module: string;
  code: string;
  safeMessage: string;
  status: 'open' | 'resolved';
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface WorkspaceSettings {
  tenantId: string;
  businessName: string;
  address: string;
  phone: string;
  email: string;
  currency: 'IDR';
  timezone: string;
  invoicePrefix: string;
  updatedAt: string;
}

export interface SessionPayload {
  authenticated: boolean;
  user: UserProfile;
  platform: {
    bootstrapCompleted: boolean;
    canBootstrap: boolean;
    bootstrapEmailHint: string;
    appVersion: string;
    allowExternalRegistrations: boolean;
    maintenanceNotice: string;
    supportContact: string;
  };
  memberships: TenantMembership[];
  tenants: Tenant[];
  registrations: TenantRegistration[];
}
