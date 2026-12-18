'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { KumbungHarvestChart, RevenueExpenseBarChart } from '@/components/ui/Charts';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useAuth } from '@/features/auth/AuthProvider';
import type {
  InventoryItem,
  ProductionBatch,
  SalesInvoice,
  WorkspaceNotification,
} from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatDateJakarta, formatIDR, formatNumberID } from '@/utils/format';

interface AnalyticsPayload {
  scope: string;
  kpis: {
    cashBalanceIdr: number;
    revenueIdr: number;
    netIncomeIdr: number;
    totalAssetsIdr: number;
    totalHarvestKg: number;
    activeBatchesCount: number;
    kumbungCount: number;
    totalInventoryValueIdr: number;
    lowStockCount: number;
    totalSalesIdr: number;
    invoiceCount: number;
    totalInvestorCapitalIdr: number;
    investorCount: number;
    employeeCount: number;
    pendingTasksCount: number;
  };
  monthlySeries: Array<{ month: string; revenue: number; expense: number }>;
  kumbungHarvest: Array<{
    kumbungId: string;
    name: string;
    activeBaglogs: number;
    baglogCapacity: number;
    totalHarvestKg: number;
    avgSuccess: number;
  }>;
  lowStockItems: InventoryItem[];
  recentInvoices: SalesInvoice[];
  recentBatches: ProductionBatch[];
}

export function DashboardAnalyticsSection({
  tenantId,
  businessName,
  role,
  currentUid,
  onNavigateTab,
}: {
  tenantId: string;
  businessName: string;
  role: RoleDefinition;
  currentUid: string;
  onNavigateTab: (tab: string) => void;
}) {
  const { getFreshToken } = useAuth();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Global search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ module: string; tab: string; title: string; subtitle: string }>
  >([]);
  const [searching, setSearching] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [aRes, nRes] = await Promise.all([
        fetch(`/api/tenants/${encodeURIComponent(tenantId)}/analytics`, { headers, cache: 'no-store' }),
        fetch(`/api/tenants/${encodeURIComponent(tenantId)}/notifications`, { headers, cache: 'no-store' }),
      ]);
      const aJson = await aRes.json();
      if (!aRes.ok || !aJson.ok) throw new Error(aJson.message || 'Gagal memuat analitik dashboard.');
      setData(aJson.data);

      if (nRes.ok) {
        const nJson = await nRes.json();
        if (nJson.ok) setNotifications(nJson.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGlobalSearch(e: React.FormEvent) {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(
        `/api/tenants/${encodeURIComponent(tenantId)}/analytics?q=${encodeURIComponent(searchQuery.trim())}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const json = await res.json();
      if (res.ok && json.ok) setSearchResults(json.data);
    } finally {
      setSearching(false);
    }
  }

  async function markRead(notificationId: string) {
    const token = await getFreshToken();
    await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/notifications`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ notificationId }),
    });
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readBy: [...n.readBy, currentUid] } : n))
    );
  }

  if (loading && !data) return <SkeletonRows count={6} />;
  if (error) return <ErrorState title="Gagal Memuat Dashboard" message={error} onRetry={loadData} />;
  if (!data) return null;

  const unreadCount = notifications.filter((n) => !n.readBy.includes(currentUid)).length;

  return (
    <div className="space-y-6">
      {/* Header + Global Search */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 lg:flex-row lg:items-end">
        <div>
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            {tenantId} · Role: {role.name} · Cakupan: {role.dataScope}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{businessName}</h1>
          <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
            Ringkasan operasional, keuangan, produksi jamur, inventaris, dan notifikasi real-time.
          </p>
        </div>
        <form onSubmit={handleGlobalSearch} className="flex w-full max-w-md gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setSearchResults([]);
              }}
              placeholder="Cari invoice, batch, SKU, pelanggan, pekerja..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs"
            />
          </div>
          <Button variant="outline" size="sm" type="submit" isLoading={searching}>
            Cari
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </form>
      </div>

      {/* Global Search Results */}
      {searchResults.length > 0 && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs font-bold">Hasil Pencarian Global ({searchResults.length})</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {searchResults.map((res, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onNavigateTab(res.tab)}
                className="flex flex-col rounded-lg border border-[var(--border-hairline)] p-2.5 text-left text-xs hover:bg-[var(--bg-subtle)]"
              >
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">{res.module}</span>
                <span className="font-semibold">{res.title}</span>
                <span className="text-[11px] text-[var(--text-secondary)]">{res.subtitle}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Role-aware KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {data.scope === 'all' && (
          <>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Saldo Kas & Bank</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(data.kpis.cashBalanceIdr)}</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Laba Bersih: <span className="font-mono">{formatIDR(data.kpis.netIncomeIdr)}</span>
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Total Penjualan ({data.kpis.invoiceCount} Inv)</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums">{formatIDR(data.kpis.totalSalesIdr)}</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                Modal Investor: <span className="font-mono">{formatIDR(data.kpis.totalInvestorCapitalIdr)}</span>
              </p>
            </div>
          </>
        )}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">Akumulasi Panen Jamur</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {formatNumberID(data.kpis.totalHarvestKg)} kg
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {data.kpis.activeBatchesCount} batch aktif di {data.kpis.kumbungCount} kumbung
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <p className="text-xs text-[var(--text-muted)]">
            {data.scope === 'all' ? 'Valuasi Inventaris & Stok' : 'Tugas & Tim Aktif'}
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums">
            {data.scope === 'all'
              ? formatIDR(data.kpis.totalInventoryValueIdr)
              : `${data.kpis.pendingTasksCount} Tugas`}
          </p>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {data.scope === 'all'
              ? `${data.kpis.lowStockCount} SKU di bawah stok minimum`
              : `${data.kpis.employeeCount} profil pekerja terhubung`}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        {data.scope === 'all' && (
          <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <h2 className="text-sm font-bold">Tren Pendapatan vs Beban (Bulanan)</h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Dihitung langsung dari jurnal umum berpasangan yang berstatus posted.
            </p>
            <div className="mt-4">
              <RevenueExpenseBarChart data={data.monthlySeries} />
            </div>
          </section>
        )}

        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Produktivitas Panen per Kumbung</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Perbandingan akumulasi panen (kg), tingkat keberhasilan, dan kapasitas baglog.
          </p>
          <div className="mt-4">
            <KumbungHarvestChart data={data.kumbungHarvest} />
          </div>
        </section>
      </div>

      {/* Notifications & Low Stock */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#BB8A52]" />
              <h2 className="text-sm font-bold">Pusat Notifikasi Workspace ({unreadCount} baru)</h2>
            </div>
          </div>
          <div className="mt-3 space-y-2">
            {notifications.length === 0 ? (
              <EmptyState title="Belum ada notifikasi" description="Peringatan stok rendah, produksi, Drive, dan backup muncul di sini." />
            ) : (
              notifications.slice(0, 8).map((n) => {
                const isRead = n.readBy.includes(currentUid);
                return (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-3 rounded-lg border border-[var(--border-hairline)] p-3 text-xs ${
                      isRead ? 'opacity-65' : 'bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{n.title}</p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">{n.message}</p>
                      <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                        {n.module} · {formatDateJakarta(n.createdAt)}
                      </p>
                    </div>
                    {!isRead && (
                      <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Peringatan Stok Minimum & Batch Terbaru</h2>
          <div className="mt-3 space-y-3 text-xs">
            {data.lowStockItems.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#B42318]">Item Perlu Restock Segera:</p>
                {data.lowStockItems.map((it) => (
                  <div key={it.id} className="flex justify-between rounded-lg bg-[#B42318]/5 px-3 py-2">
                    <span><strong className="font-mono">{it.sku}</strong> — {it.name}</span>
                    <span className="font-mono font-bold text-[#B42318]">
                      {it.currentStock} / min {it.minStock} {it.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {data.recentBatches.length > 0 ? (
              <div className="space-y-1.5">
                <p className="font-semibold text-[var(--text-secondary)]">Batch Produksi Terbaru:</p>
                {data.recentBatches.map((b) => (
                  <div key={b.id} className="flex justify-between rounded-lg border border-[var(--border-hairline)] px-3 py-2">
                    <span><strong className="font-mono">{b.batchCode}</strong> ({b.kumbungName})</span>
                    <span className="font-mono uppercase">{b.stage} · {b.totalHarvestKg} kg</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="Belum ada aktivitas produksi" description="Mulai buat kumbung dan batch di menu Produksi Jamur." />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
