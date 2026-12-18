'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Boxes,
  FolderSync,
  HardDrive,
  LayoutDashboard,
  Lock,
  RefreshCw,
  Settings,
  Shield,
  ShoppingCart,
  Sprout,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { AppShell, type NavItem } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { BackupSection } from '@/features/workspace/BackupSection';
import { DashboardAnalyticsSection } from '@/features/workspace/DashboardAnalyticsSection';
import { DriveSection } from '@/features/workspace/DriveSection';
import { FinanceSection } from '@/features/workspace/FinanceSection';
import { HrSection } from '@/features/workspace/HrSection';
import { InventorySection } from '@/features/workspace/InventorySection';
import { InvestorsSection } from '@/features/workspace/InvestorsSection';
import { ProductionSection } from '@/features/workspace/ProductionSection';
import { RbacSection } from '@/features/workspace/RbacSection';
import { SettingsImportSection } from '@/features/workspace/SettingsImportSection';
import { TradeSection } from '@/features/workspace/TradeSection';
import { hasModulePermission } from '@/services/rbac-presets';
import type { WorkspaceSettingsExtended } from '@/types/business';
import type { Tenant, TenantMembership } from '@/types/domain';
import type { ActivityLog, RoleDefinition, SparkQuotaEvaluation } from '@/types/rbac';

interface WorkspaceOverviewData {
  tenant: Tenant;
  membership: TenantMembership;
  role: RoleDefinition;
  roles: RoleDefinition[];
  activityLogs: ActivityLog[];
  sparkQuota: SparkQuotaEvaluation;
}

type WorkspaceTab =
  | 'dashboard'
  | 'finance'
  | 'investors'
  | 'production'
  | 'inventory'
  | 'trade'
  | 'hr'
  | 'drive'
  | 'backup'
  | 'rbac'
  | 'settings';

const TAB_LABELS: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard & Analitik',
  finance: 'Keuangan & Akuntansi',
  investors: 'Investor & Modal',
  production: 'Produksi Jamur',
  inventory: 'Inventaris & Gudang',
  trade: 'Pembelian, Penjualan & Invoice',
  hr: 'HR & Pekerja',
  drive: 'Google Drive Tenant',
  backup: 'Backup & Restore',
  rbac: 'Pengguna, Role & Audit',
  settings: 'Pengaturan & Impor',
};

export function WorkspaceOverview() {
  const searchParams = useSearchParams();
  const { authReady, session, getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const requestedTenantId =
    searchParams.get('tenant') || session?.tenants[0]?.tenantId || 'tiramo-farm';
  const initialTabParam = searchParams.get('tab') as WorkspaceTab | null;
  const driveResultParam = searchParams.get('drive');
  const driveReasonParam = searchParams.get('reason');

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    initialTabParam && initialTabParam in TAB_LABELS ? initialTabParam : 'dashboard'
  );
  const [data, setData] = useState<WorkspaceOverviewData | null>(null);
  const [workspaceSettings, setWorkspaceSettings] = useState<WorkspaceSettingsExtended | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    if (driveResultParam === 'connected') {
      pushToast('success', 'Google Drive Terhubung', '8 folder FARMO HUB berhasil disiapkan di Google Drive Anda.');
    } else if (driveResultParam === 'error') {
      pushToast(
        'error',
        'Koneksi Google Drive Gagal',
        driveReasonParam ? decodeURIComponent(driveReasonParam) : 'OAuth dibatalkan atau gagal.'
      );
    }
  }, [driveResultParam, driveReasonParam, pushToast]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Silakan masuk dengan akun Google Anda.');

      const headers = { Authorization: `Bearer ${token}` };
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(requestedTenantId)}/overview`,
        { headers, cache: 'no-store' }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        setErrorCode(typeof json?.code === 'string' ? json.code : null);
        throw new Error(json?.message || 'Akses ke workspace ditolak atau tidak ditemukan.');
      }
      const overview = json.data as WorkspaceOverviewData;
      setData(overview);

      if (hasModulePermission(overview.role, 'settings', 'view')) {
        const sRes = await fetch(
          `/api/tenants/${encodeURIComponent(requestedTenantId)}/settings`,
          { headers, cache: 'no-store' }
        );
        if (sRes.ok) {
          const sJson = await sRes.json();
          if (sJson.ok) setWorkspaceSettings(sJson.data);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat workspace.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, requestedTenantId]);

  useEffect(() => {
    if (authReady && session) {
      loadWorkspace();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, session, loadWorkspace]);

  const role = data?.role ?? null;

  const navItems: NavItem[] = [
    {
      label: 'Dashboard & Analitik',
      href: '#dashboard',
      icon: <LayoutDashboard className="h-4 w-4" />,
      active: activeTab === 'dashboard',
      onClick: () => setActiveTab('dashboard'),
    },
    ...(hasModulePermission(role, 'finance', 'view')
      ? [
          {
            label: 'Keuangan & Akuntansi',
            href: '#finance',
            icon: <Wallet className="h-4 w-4" />,
            active: activeTab === 'finance',
            onClick: () => setActiveTab('finance'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'investors', 'view')
      ? [
          {
            label: 'Investor & Modal',
            href: '#investors',
            icon: <TrendingUp className="h-4 w-4" />,
            active: activeTab === 'investors',
            onClick: () => setActiveTab('investors'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'production', 'view')
      ? [
          {
            label: 'Produksi & Kumbung',
            href: '#production',
            icon: <Sprout className="h-4 w-4" />,
            active: activeTab === 'production',
            onClick: () => setActiveTab('production'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'inventory', 'view')
      ? [
          {
            label: 'Inventaris & Gudang',
            href: '#inventory',
            icon: <Boxes className="h-4 w-4" />,
            active: activeTab === 'inventory',
            onClick: () => setActiveTab('inventory'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'purchases', 'view') ||
    hasModulePermission(role, 'sales', 'view') ||
    hasModulePermission(role, 'documents', 'view')
      ? [
          {
            label: 'Dagang & Invoice',
            href: '#trade',
            icon: <ShoppingCart className="h-4 w-4" />,
            active: activeTab === 'trade',
            onClick: () => setActiveTab('trade'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'hr', 'view')
      ? [
          {
            label: 'HR & Pekerja',
            href: '#hr',
            icon: <Users className="h-4 w-4" />,
            active: activeTab === 'hr',
            onClick: () => setActiveTab('hr'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'drive', 'view')
      ? [
          {
            label: 'Google Drive Tenant',
            href: '#drive',
            icon: <HardDrive className="h-4 w-4" />,
            active: activeTab === 'drive',
            onClick: () => setActiveTab('drive'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'backup', 'view')
      ? [
          {
            label: 'Backup & Restore',
            href: '#backup',
            icon: <FolderSync className="h-4 w-4" />,
            active: activeTab === 'backup',
            onClick: () => setActiveTab('backup'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'roles', 'view') ||
    hasModulePermission(role, 'users', 'view') ||
    hasModulePermission(role, 'auditLogs', 'view')
      ? [
          {
            label: 'Pengguna & RBAC',
            href: '#rbac',
            icon: <Shield className="h-4 w-4" />,
            active: activeTab === 'rbac',
            onClick: () => setActiveTab('rbac'),
          },
        ]
      : []),
    ...(hasModulePermission(role, 'settings', 'view')
      ? [
          {
            label: 'Pengaturan & Impor',
            href: '#settings',
            icon: <Settings className="h-4 w-4" />,
            active: activeTab === 'settings',
            onClick: () => setActiveTab('settings'),
          },
        ]
      : []),
  ];

  if (!authReady) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg items-center justify-center p-6">
        <div className="w-full space-y-4">
          <ErrorState
            title="Sesi Tidak Ditemukan"
            message="Silakan masuk terlebih dahulu melalui halaman utama FARMO HUB."
          />
          <Link href="/">
            <Button variant="primary">Masuk ke FARMO HUB</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      breadcrumb={[
        'FARMO HUB',
        data?.tenant.businessName || requestedTenantId,
        TAB_LABELS[activeTab],
      ]}
      workspaceName={data?.tenant.businessName || requestedTenantId}
      workspaceSubtitle={data ? `${data.role.name} · ${data.tenant.tenantId}` : 'Memuat...'}
      navItems={navItems}
      primaryAction={
        <Button variant="outline" size="sm" onClick={loadWorkspace} isLoading={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </Button>
      }
    >
      <div className="space-y-8">
        {error && (errorCode === 'SUBSCRIPTION_EXPIRED' || errorCode === 'TENANT_SUSPENDED') ? (
          <section className="mx-auto max-w-2xl rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#BB8A52]/15 text-[#9A6E3B] dark:text-[#DFB684]">
                <Lock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  {errorCode === 'SUBSCRIPTION_EXPIRED'
                    ? 'Masa Aktif Langganan Berakhir'
                    : 'Workspace Ditangguhkan'}
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight">
                  Akses Operasional Workspace Dijeda Sementara
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {error}
                </p>
                <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Seluruh data bisnis Anda tetap aman dan tidak dihapus.
                  </p>
                  <p className="mt-1">
                    Data keuangan, investor, produksi, inventaris, dan file Google Drive tetap utuh.
                    Hubungi pengelola platform untuk memperpanjang masa aktif atau mengaktifkan
                    kembali workspace{' '}
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {requestedTenantId}
                    </span>
                    .
                  </p>
                  {session.platform.supportContact ? (
                    <p className="mt-2 font-mono text-[11px] text-[var(--text-primary)]">
                      Kontak Bantuan: {session.platform.supportContact}
                    </p>
                  ) : null}
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Link href="/">
                    <Button variant="primary" size="sm">
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Kembali ke Portal Utama
                    </Button>
                  </Link>
                  <Button variant="outline" size="sm" onClick={loadWorkspace} isLoading={loading}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Cek Ulang Status
                  </Button>
                </div>
              </div>
            </div>
          </section>
        ) : error ? (
          <ErrorState title="Akses Workspace Ditolak" message={error} onRetry={loadWorkspace} />
        ) : loading && !data ? (
          <SkeletonRows count={6} />
        ) : data ? (
          <>
            {activeTab === 'dashboard' && (
              <DashboardAnalyticsSection
                tenantId={data.tenant.tenantId}
                businessName={data.tenant.businessName}
                role={data.role}
                currentUid={session.user.uid}
                onNavigateTab={(tab) => {
                  if (tab in TAB_LABELS) setActiveTab(tab as WorkspaceTab);
                }}
              />
            )}
            {activeTab === 'finance' && (
              <FinanceSection
                tenantId={data.tenant.tenantId}
                businessName={data.tenant.businessName}
                role={data.role}
              />
            )}
            {activeTab === 'investors' && (
              <InvestorsSection tenantId={data.tenant.tenantId} role={data.role} />
            )}
            {activeTab === 'production' && (
              <ProductionSection tenantId={data.tenant.tenantId} role={data.role} />
            )}
            {activeTab === 'inventory' && (
              <InventorySection tenantId={data.tenant.tenantId} role={data.role} />
            )}
            {activeTab === 'trade' && (
              <TradeSection
                tenantId={data.tenant.tenantId}
                role={data.role}
                workspaceSettings={workspaceSettings}
                driveConnected={data.tenant.driveConnected}
              />
            )}
            {activeTab === 'hr' && (
              <HrSection tenantId={data.tenant.tenantId} role={data.role} />
            )}
            {activeTab === 'drive' && (
              <DriveSection tenantId={data.tenant.tenantId} role={data.role} />
            )}
            {activeTab === 'backup' && (
              <BackupSection
                tenantId={data.tenant.tenantId}
                role={data.role}
                driveConnected={data.tenant.driveConnected}
              />
            )}
            {activeTab === 'rbac' && (
              <RbacSection
                tenantId={data.tenant.tenantId}
                activeRole={data.role}
                currentUid={session.user.uid}
              />
            )}
            {activeTab === 'settings' && (
              <SettingsImportSection
                tenantId={data.tenant.tenantId}
                role={data.role}
                onSettingsUpdated={(updated) => setWorkspaceSettings(updated)}
              />
            )}
          </>
        ) : null}
      </div>
    </AppShell>
  );
}
