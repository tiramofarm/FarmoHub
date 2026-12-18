'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  Database,
  Eye,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { AppShell, type NavItem } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { GlobalSettingsSection } from './GlobalSettingsSection';
import { PlansManagerSection } from './PlansManagerSection';
import { SystemErrorsSection } from './SystemErrorsSection';
import { TenantDetailModal } from './TenantDetailModal';
import type {
  PlatformSettings,
  SubscriptionPlan,
  SystemErrorLog,
  Tenant,
  TenantRegistration,
} from '@/types/domain';
import type { SparkQuotaEvaluation } from '@/types/rbac';
import { formatDateJakarta, formatNumberID, slugifyTenantName } from '@/utils/format';

interface PlatformOverviewResponse {
  settings: PlatformSettings | null;
  summary: {
    totalTenants: number;
    activeTenants: number;
    pendingRegistrations: number;
    expiredTenants: number;
    suspendedTenants: number;
    openErrors: number;
  };
  tenants: Tenant[];
  registrations: TenantRegistration[];
  plans: SubscriptionPlan[];
  systemErrors: SystemErrorLog[];
  sparkQuota: SparkQuotaEvaluation;
}

type CommandTab = 'overview' | 'registrations' | 'plans' | 'errors' | 'settings';

export function PlatformCommandCenter() {
  const { authReady, session, getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [activeTab, setActiveTab] = useState<CommandTab>('overview');
  const [data, setData] = useState<PlatformOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Filters for tenants
  const [tenantSearch, setTenantSearch] = useState('');
  const [tenantStatusFilter, setTenantStatusFilter] = useState<
    'all' | 'active' | 'expired' | 'suspended'
  >('all');

  // Modals
  const [inspectTenantId, setInspectTenantId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    reg: TenantRegistration;
    mode: 'approve' | 'reject';
  } | null>(null);
  const [reviewSlug, setReviewSlug] = useState('');
  const [reviewDays, setReviewDays] = useState('365');
  const [reviewReason, setReviewReason] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi autentikasi diperlukan.');

      const res = await fetch('/api/platform/overview', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memuat Platform Owner Command Center.');
      }
      setData(json.data as PlatformOverviewResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memuat data.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken]);

  useEffect(() => {
    if (authReady && session?.user.isPlatformOwner) {
      loadOverview();
    } else if (authReady) {
      setLoading(false);
    }
  }, [authReady, session?.user.isPlatformOwner, loadOverview]);

  const openReviewModal = (reg: TenantRegistration, mode: 'approve' | 'reject') => {
    setReviewTarget({ reg, mode });
    setReviewSlug(slugifyTenantName(reg.businessName));
    setReviewDays(String(data?.settings?.defaultTrialDays ?? 365));
    setReviewReason('');
  };

  const handleConfirmReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setBusyId(reviewTarget.reg.id);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi autentikasi berakhir.');

      const res = await fetch('/api/platform/tenants', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: reviewTarget.mode,
          registrationId: reviewTarget.reg.id,
          ...(reviewTarget.mode === 'approve'
            ? {
                tenantSlug: reviewSlug.trim().toLowerCase() || undefined,
                durationDays: Number(reviewDays) || 365,
              }
            : {
                rejectionReason: reviewReason.trim() || undefined,
              }),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memproses pendaftaran.');
      }

      pushToast({
        title: reviewTarget.mode === 'approve' ? 'Tenant Disetujui' : 'Permohonan Ditolak',
        description: json.message,
        tone: 'success',
      });
      setReviewTarget(null);
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Aksi gagal',
        description: err instanceof Error ? err.message : 'Gagal memproses aksi.',
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTenantLifecycle = async (
    tenantId: string,
    action: 'activate' | 'suspend' | 'extend'
  ) => {
    setBusyId(tenantId);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi autentikasi berakhir.');

      const res = await fetch('/api/platform/tenants', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          tenantId,
          ...(action === 'extend' ? { extendDays: 30 } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memperbarui status tenant.');
      }
      pushToast({
        title: 'Status Tenant Diperbarui',
        description: json.message,
        tone: 'success',
      });
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Pembaruan gagal',
        description: err instanceof Error ? err.message : 'Gagal memperbarui tenant.',
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredTenants = (data?.tenants ?? []).filter((tenant) => {
    const query = tenantSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      tenant.businessName.toLowerCase().includes(query) ||
      tenant.tenantId.toLowerCase().includes(query) ||
      tenant.ownerEmail.toLowerCase().includes(query);

    const isExpired =
      !tenant.isPrimaryWorkspace &&
      (tenant.status === 'expired' || new Date(tenant.endDate).getTime() < Date.now());

    if (!matchesSearch) return false;
    if (tenantStatusFilter === 'active') return tenant.status === 'active' && !isExpired;
    if (tenantStatusFilter === 'expired') return isExpired;
    if (tenantStatusFilter === 'suspended') return tenant.status === 'suspended';
    return true;
  });

  const navItems: NavItem[] = [
    {
      label: 'Overview & Tenant',
      href: '#overview',
      icon: <ShieldCheck className="h-4 w-4" />,
      active: activeTab === 'overview',
      onClick: () => setActiveTab('overview'),
    },
    {
      label: 'Pendaftaran Tenant',
      href: '#registrations',
      icon: <UserCheck className="h-4 w-4" />,
      active: activeTab === 'registrations',
      onClick: () => setActiveTab('registrations'),
    },
    {
      label: 'Paket Berlangganan',
      href: '#plans',
      icon: <Package className="h-4 w-4" />,
      active: activeTab === 'plans',
      onClick: () => setActiveTab('plans'),
    },
    {
      label: 'Monitoring Error',
      href: '#errors',
      icon: <Activity className="h-4 w-4" />,
      active: activeTab === 'errors',
      onClick: () => setActiveTab('errors'),
    },
    {
      label: 'Pengaturan Global',
      href: '#settings',
      icon: <Settings className="h-4 w-4" />,
      active: activeTab === 'settings',
      onClick: () => setActiveTab('settings'),
    },
    {
      label: 'Workspace Tiramo Farm',
      href: '/workspace?tenant=tiramo-farm',
      icon: <Building2 className="h-4 w-4" />,
    },
  ];

  if (!authReady) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <SkeletonRows count={5} />
      </div>
    );
  }

  if (!session?.user.isPlatformOwner) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg items-center justify-center p-6">
        <div className="w-full space-y-4">
          <ErrorState
            title="Akses Platform Owner Diperlukan"
            message="Halaman Command Center hanya dapat diakses oleh akun Platform Owner yang telah terverifikasi."
          />
          <Link href="/">
            <Button variant="outline">Kembali ke Halaman Utama</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      breadcrumb={['FARMO HUB', 'Platform Owner Command Center']}
      workspaceName="Platform Owner"
      workspaceSubtitle={session.user.email}
      navItems={navItems}
      primaryAction={
        <Button variant="outline" size="sm" onClick={loadOverview} isLoading={loading}>
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </Button>
      }
    >
      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Platform Owner Command Center</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Kendali penuh multi-tenant, langganan, kuota Firebase Spark Only, error sistem, dan
              pengaturan global tanpa mengakses file pribadi Google Drive tenant.
            </p>
          </div>
        </div>

        {error ? <ErrorState message={error} onRetry={loadOverview} /> : null}

        {loading && !data ? (
          <SkeletonRows count={6} />
        ) : data ? (
          <>
            {/* KPI Summary Row */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {[
                { label: 'Total Tenant', value: data.summary.totalTenants },
                { label: 'Tenant Aktif', value: data.summary.activeTenants },
                { label: 'Menunggu Persetujuan', value: data.summary.pendingRegistrations },
                { label: 'Kedaluwarsa', value: data.summary.expiredTenants },
                { label: 'Ditangguhkan', value: data.summary.suspendedTenants },
                { label: 'Error Terbuka', value: data.summary.openErrors },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                >
                  <p className="text-xs text-[var(--text-muted)]">{kpi.label}</p>
                  <p className="mt-2 font-mono text-2xl font-bold tabular-nums">
                    {formatNumberID(kpi.value)}
                  </p>
                </div>
              ))}
            </section>

            {activeTab === 'overview' ? (
              <div className="space-y-8">
                {/* Spark Quota Monitor + Top Tenant Usage */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2.5">
                      <Database className="h-5 w-5 text-[#6D9773]" />
                      <div>
                        <h2 className="text-base font-bold">Monitoring Kuota Firebase Spark Only</h2>
                        <p className="text-xs text-[var(--text-muted)]">
                          Tanggal Jakarta:{' '}
                          <span className="font-mono">{data.sparkQuota.date}</span> · Peringatan
                          bertahap 60% / 75% / 85% / 95%
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold uppercase text-[#426448] dark:text-[#9FC0A7]">
                      Status: {data.sparkQuota.highestLevel.replace('_', ' ')}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      {
                        label: 'Pembacaan Dokumen (Harian)',
                        used: formatNumberID(data.sparkQuota.reads.used),
                        limit: formatNumberID(data.sparkQuota.reads.limit),
                        percent: data.sparkQuota.reads.percent,
                      },
                      {
                        label: 'Penulisan Dokumen (Harian)',
                        used: formatNumberID(data.sparkQuota.writes.used),
                        limit: formatNumberID(data.sparkQuota.writes.limit),
                        percent: data.sparkQuota.writes.percent,
                      },
                      {
                        label: 'Penghapusan Dokumen (Harian)',
                        used: formatNumberID(data.sparkQuota.deletes.used),
                        limit: formatNumberID(data.sparkQuota.deletes.limit),
                        percent: data.sparkQuota.deletes.percent,
                      },
                      {
                        label: 'Estimasi Penyimpanan',
                        used: `${(data.sparkQuota.storage.usedBytes / (1024 * 1024)).toFixed(2)} MB`,
                        limit: '1.024 MB',
                        percent: data.sparkQuota.storage.percent,
                      },
                    ].map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded-lg border border-[var(--border-hairline)] p-3.5"
                      >
                        <p className="text-xs text-[var(--text-muted)]">{metric.label}</p>
                        <p className="mt-1.5 font-mono text-sm font-semibold tabular-nums">
                          {metric.used} / {metric.limit}
                        </p>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className={`h-full transition-all ${
                              metric.percent >= 85
                                ? 'bg-red-600'
                                : metric.percent >= 60
                                  ? 'bg-[#BB8A52]'
                                  : 'bg-[#6D9773]'
                            }`}
                            style={{ width: `${Math.max(2, metric.percent)}%` }}
                          />
                        </div>
                        <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          {metric.percent}% terpakai
                        </p>
                      </div>
                    ))}
                  </div>

                  {data.sparkQuota.topTenants.length > 0 ? (
                    <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
                      <p className="text-xs font-semibold text-[var(--text-muted)]">
                        Tenant dengan Aktivitas Operasi Tertinggi Hari Ini
                      </p>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs">
                        {data.sparkQuota.topTenants.map((item) => (
                          <span key={item.tenantId} className="font-mono text-[var(--text-secondary)]">
                            {item.tenantId}:{' '}
                            <strong className="text-[var(--text-primary)]">
                              {formatNumberID(item.operations)} ops
                            </strong>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-4 flex items-start gap-2.5 rounded-lg bg-[var(--bg-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#BB8A52]" />
                    <p>{data.sparkQuota.recommendation}</p>
                  </div>
                </section>

                {/* Registered Tenants Directory with Search & Status Filter */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div>
                      <h2 className="text-base font-bold">Daftar Workspace Terdaftar</h2>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Klik Inspeksi untuk melihat histori langganan, aktivitas, ubah paket/masa
                        aktif, atau penghapusan terkonfirmasi.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="search"
                          value={tenantSearch}
                          onChange={(e) => setTenantSearch(e.target.value)}
                          placeholder="Cari nama, ID, atau email..."
                          className="h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pr-3 pl-8 text-xs outline-none focus:border-[#6D9773] sm:w-56"
                        />
                      </div>

                      <div className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--bg-subtle)] p-0.5 text-xs">
                        {(
                          [
                            { id: 'all', label: 'Semua' },
                            { id: 'active', label: 'Aktif' },
                            { id: 'expired', label: 'Kedaluwarsa' },
                            { id: 'suspended', label: 'Ditangguhkan' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTenantStatusFilter(opt.id)}
                            className={`rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors ${
                              tenantStatusFilter === opt.id
                                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 overflow-x-auto">
                    {filteredTenants.length === 0 ? (
                      <EmptyState
                        title="Tidak ada workspace yang cocok"
                        description="Ubah kata kunci pencarian atau filter status untuk melihat workspace lainnya."
                      />
                    ) : (
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                            <th className="py-3 pr-4 font-semibold">Workspace</th>
                            <th className="py-3 pr-4 font-semibold">Pemilik</th>
                            <th className="py-3 pr-4 font-semibold">Status & Paket</th>
                            <th className="py-3 pr-4 font-semibold">Masa Aktif</th>
                            <th className="py-3 pr-4 font-semibold">Google Drive</th>
                            <th className="py-3 text-right font-semibold">Tindakan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-hairline)]">
                          {filteredTenants.map((tenant) => (
                            <tr key={tenant.tenantId} className="hover:bg-[var(--bg-subtle)]/50">
                              <td className="py-3.5 pr-4">
                                <p className="font-semibold">
                                  {tenant.businessName}
                                  {tenant.isPrimaryWorkspace ? ' · Utama' : ''}
                                </p>
                                <p className="font-mono text-xs text-[var(--text-muted)]">
                                  {tenant.tenantId}
                                </p>
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs">{tenant.ownerEmail}</td>
                              <td className="py-3.5 pr-4 text-xs">
                                <span className="font-semibold capitalize">{tenant.status}</span> ·{' '}
                                <span className="font-mono text-[var(--text-muted)]">
                                  {tenant.planId}
                                </span>
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                                {tenant.isPrimaryWorkspace
                                  ? 'Permanen'
                                  : formatDateJakarta(tenant.endDate, false)}
                              </td>
                              <td className="py-3.5 pr-4 text-xs text-[var(--text-secondary)]">
                                {tenant.driveConnected ? 'Terhubung' : 'Belum terhubung'}
                              </td>
                              <td className="py-3.5 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setInspectTenantId(tenant.tenantId)}
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    Inspeksi
                                  </Button>
                                  {tenant.isPrimaryWorkspace ? (
                                    <Link
                                      href={`/workspace?tenant=${encodeURIComponent(
                                        tenant.tenantId
                                      )}`}
                                    >
                                      <Button size="sm" variant="secondary">
                                        Buka
                                      </Button>
                                    </Link>
                                  ) : (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        isLoading={busyId === tenant.tenantId}
                                        onClick={() =>
                                          handleTenantLifecycle(tenant.tenantId, 'extend')
                                        }
                                      >
                                        +30 Hr
                                      </Button>
                                      {tenant.status === 'suspended' ? (
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          disabled={busyId === tenant.tenantId}
                                          onClick={() =>
                                            handleTenantLifecycle(tenant.tenantId, 'activate')
                                          }
                                        >
                                          Aktifkan
                                        </Button>
                                      ) : (
                                        <Button
                                          size="sm"
                                          variant="danger"
                                          disabled={busyId === tenant.tenantId}
                                          onClick={() =>
                                            handleTenantLifecycle(tenant.tenantId, 'suspend')
                                          }
                                        >
                                          Tangguhkan
                                        </Button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>
              </div>
            ) : null}

            {activeTab === 'registrations' ? (
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
                <h2 className="text-base font-bold">
                  Manajemen Pendaftaran Tenant Eksternal ({data.registrations.length})
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Tinjau permohonan baru, tetapkan slug & durasi masa aktif saat menyetujui, atau
                  berikan alasan penolakan yang jelas.
                </p>

                <div className="mt-4">
                  {data.registrations.length === 0 ? (
                    <EmptyState
                      title="Belum ada permohonan pendaftaran"
                      description="Permohonan tenant eksternal yang masuk dari halaman /register akan tampil di sini."
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                            <th className="py-3 pr-4 font-semibold">Usaha & Pemilik</th>
                            <th className="py-3 pr-4 font-semibold">Kontak</th>
                            <th className="py-3 pr-4 font-semibold">Paket</th>
                            <th className="py-3 pr-4 font-semibold">Status & Tanggal</th>
                            <th className="py-3 text-right font-semibold">Tindakan</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-hairline)]">
                          {data.registrations.map((reg) => (
                            <tr key={reg.id} className="hover:bg-[var(--bg-subtle)]/50">
                              <td className="py-3.5 pr-4">
                                <p className="font-semibold">{reg.businessName}</p>
                                <p className="text-xs text-[var(--text-muted)]">{reg.ownerName}</p>
                                {reg.notes ? (
                                  <p className="mt-0.5 max-w-xs truncate text-[11px] text-[var(--text-secondary)]">
                                    Catatan: {reg.notes}
                                  </p>
                                ) : null}
                              </td>
                              <td className="py-3.5 pr-4">
                                <p className="font-mono text-xs">{reg.email}</p>
                                <p className="font-mono text-xs text-[var(--text-muted)]">
                                  {reg.contactPhone}
                                </p>
                              </td>
                              <td className="py-3.5 pr-4 font-mono text-xs">
                                {reg.requestedPlanId}
                              </td>
                              <td className="py-3.5 pr-4 text-xs">
                                <p className="font-semibold capitalize">
                                  {reg.status === 'pending'
                                    ? 'Menunggu'
                                    : reg.status === 'approved'
                                      ? 'Disetujui'
                                      : 'Ditolak'}
                                </p>
                                <p className="font-mono text-[11px] text-[var(--text-muted)]">
                                  {formatDateJakarta(reg.createdAt, false)}
                                </p>
                                {reg.rejectionReason ? (
                                  <p className="mt-0.5 text-[11px] text-red-700 dark:text-red-400">
                                    Alasan: {reg.rejectionReason}
                                  </p>
                                ) : null}
                              </td>
                              <td className="py-3.5 text-right">
                                {reg.status === 'pending' ? (
                                  <div className="inline-flex items-center gap-2">
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => openReviewModal(reg, 'approve')}
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Setujui
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openReviewModal(reg, 'reject')}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                      Tolak
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="font-mono text-xs text-[var(--text-muted)]">
                                    Diproses
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            ) : null}

            {activeTab === 'plans' ? (
              <PlansManagerSection plans={data.plans} onRefresh={loadOverview} />
            ) : null}

            {activeTab === 'errors' ? (
              <SystemErrorsSection errors={data.systemErrors} onRefresh={loadOverview} />
            ) : null}

            {activeTab === 'settings' ? (
              <GlobalSettingsSection settings={data.settings} onRefresh={loadOverview} />
            ) : null}
          </>
        ) : null}
      </div>

      {/* Tenant Inspection & Deletion Modal */}
      <TenantDetailModal
        tenantId={inspectTenantId}
        plans={data?.plans ?? []}
        onClose={() => setInspectTenantId(null)}
        onMutated={loadOverview}
      />

      {/* Registration Approve / Reject Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.mode === 'approve'
            ? `Setujui Workspace — ${reviewTarget.reg.businessName}`
            : `Tolak Permohonan — ${reviewTarget?.reg.businessName ?? ''}`
        }
        description={
          reviewTarget?.mode === 'approve'
            ? 'Sistem akan membentuk workspace terisolasi, 7 role bawaan, dan akses awal Tenant Super Admin.'
            : 'Pemohon akan melihat alasan penolakan pada status registrasinya.'
        }
        size="md"
      >
        {reviewTarget ? (
          <form onSubmit={handleConfirmReview} className="space-y-4">
            {reviewTarget.mode === 'approve' ? (
              <>
                <div>
                  <label htmlFor="approve-slug" className="block text-xs font-semibold">
                    ID Workspace (tenantId)
                  </label>
                  <input
                    id="approve-slug"
                    type="text"
                    required
                    pattern="[a-z0-9-]+"
                    value={reviewSlug}
                    onChange={(e) => setReviewSlug(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-sm outline-none focus:border-[#6D9773]"
                  />
                </div>
                <div>
                  <label htmlFor="approve-days" className="block text-xs font-semibold">
                    Durasi Masa Aktif Awal (Hari)
                  </label>
                  <input
                    id="approve-days"
                    type="number"
                    min={7}
                    max={3650}
                    required
                    value={reviewDays}
                    onChange={(e) => setReviewDays(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-sm outline-none focus:border-[#6D9773]"
                  />
                </div>
              </>
            ) : (
              <div>
                <label htmlFor="reject-reason" className="block text-xs font-semibold">
                  Alasan Penolakan
                </label>
                <textarea
                  id="reject-reason"
                  rows={3}
                  required
                  maxLength={300}
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="Jelaskan alasan penolakan atau data yang perlu dilengkapi"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm outline-none focus:border-[#6D9773]"
                />
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setReviewTarget(null)}>
                Batal
              </Button>
              <Button
                type="submit"
                variant={reviewTarget.mode === 'approve' ? 'secondary' : 'danger'}
                isLoading={busyId === reviewTarget.reg.id}
              >
                {reviewTarget.mode === 'approve' ? 'Aktifkan Workspace' : 'Konfirmasi Penolakan'}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </AppShell>
  );
}
