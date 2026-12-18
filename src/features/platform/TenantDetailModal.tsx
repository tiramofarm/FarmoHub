'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Calendar, HardDrive, Shield, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import type {
  SubscriptionPlan,
  Tenant,
  TenantSubscriptionRecord,
} from '@/types/domain';
import type { ActivityLog } from '@/types/rbac';
import { formatDateJakarta } from '@/utils/format';

interface TenantInspectionData {
  tenant: Tenant;
  memberCount: number;
  subscriptions: TenantSubscriptionRecord[];
  recentLogs: ActivityLog[];
}

interface TenantDetailModalProps {
  tenantId: string | null;
  plans: SubscriptionPlan[];
  onClose: () => void;
  onMutated: () => Promise<void>;
}

export function TenantDetailModal({
  tenantId,
  plans,
  onClose,
  onMutated,
}: TenantDetailModalProps) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [details, setDetails] = useState<TenantInspectionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Subscription update state
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [subNotes, setSubNotes] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  // Multi-layer deletion state
  const [showDeleteZone, setShowDeleteZone] = useState(false);
  const [confirmTenantId, setConfirmTenantId] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadDetails = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi autentikasi tidak ditemukan.');
      const res = await fetch(`/api/platform/tenants/${encodeURIComponent(tenantId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memuat detail workspace.');
      }
      const data = json.data as TenantInspectionData;
      setDetails(data);
      setSelectedPlanId(data.tenant.planId);
      setCustomEndDate(data.tenant.endDate ? data.tenant.endDate.slice(0, 10) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail tenant.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    if (tenantId) {
      setShowDeleteZone(false);
      setConfirmTenantId('');
      setDeleteReason('');
      setSubNotes('');
      loadDetails();
    } else {
      setDetails(null);
    }
  }, [tenantId, loadDetails]);

  const handleSaveSubscription = async (e: FormEvent) => {
    e.preventDefault();
    if (!details) return;
    setSavingSub(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');
      const isoEndDate = customEndDate
        ? new Date(`${customEndDate}T23:59:59+07:00`).toISOString()
        : undefined;

      const res = await fetch('/api/platform/tenants', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'update_subscription',
          tenantId: details.tenant.tenantId,
          planId: selectedPlanId || details.tenant.planId,
          endDate: isoEndDate,
          notes: subNotes || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memperbarui langganan.');
      }

      pushToast({
        title: 'Langganan diperbarui',
        description: `Paket dan masa aktif untuk ${details.tenant.businessName} telah disimpan.`,
        tone: 'success',
      });
      setSubNotes('');
      await Promise.all([loadDetails(), onMutated()]);
    } catch (err) {
      pushToast({
        title: 'Pembaruan gagal',
        description: err instanceof Error ? err.message : 'Gagal memperbarui langganan.',
        tone: 'error',
      });
    } finally {
      setSavingSub(false);
    }
  };

  const handleDeleteTenant = async (e: FormEvent) => {
    e.preventDefault();
    if (!details) return;
    setDeleting(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');
      const res = await fetch(
        `/api/platform/tenants/${encodeURIComponent(details.tenant.tenantId)}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            confirmTenantId,
            reason: deleteReason,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal menghapus workspace.');
      }

      pushToast({
        title: 'Workspace dihapus',
        description: json.message,
        tone: 'warning',
      });
      await onMutated();
      onClose();
    } catch (err) {
      pushToast({
        title: 'Penghapusan ditolak',
        description: err instanceof Error ? err.message : 'Gagal menghapus workspace.',
        tone: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={Boolean(tenantId)}
      onClose={onClose}
      title={details ? `Inspeksi Workspace — ${details.tenant.businessName}` : 'Inspeksi Workspace'}
      description="Platform Owner melihat status operasional dan langganan tanpa akses otomatis ke file pribadi Google Drive tenant."
      size="xl"
    >
      {loading && !details ? (
        <SkeletonRows count={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDetails} />
      ) : details ? (
        <div className="space-y-6">
          {/* Metadata Strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-hairline)] p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Users className="h-3.5 w-3.5 text-[#6D9773]" />
                Anggota Terdaftar
              </div>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                {details.memberCount} pengguna
              </p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)]">
                Pemilik: {details.tenant.ownerEmail}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5 text-[#6D9773]" />
                Masa Aktif & Paket
              </div>
              <p className="mt-1 font-mono text-sm font-bold">
                {details.tenant.isPrimaryWorkspace
                  ? 'Permanen (Utama)'
                  : formatDateJakarta(details.tenant.endDate, false)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                Paket: {details.tenant.planId} · Status: {details.tenant.status}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] p-3.5">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                <HardDrive className="h-3.5 w-3.5 text-[#6D9773]" />
                Google Drive Tenant
              </div>
              <p className="mt-1 text-sm font-bold">
                {details.tenant.driveConnected ? 'Terhubung' : 'Belum terhubung'}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Isi file Drive privat (terisolasi per tenant)
              </p>
            </div>
          </div>

          {/* Plan & Expiry Adjustment (External Tenants) */}
          {!details.tenant.isPrimaryWorkspace ? (
            <form
              onSubmit={handleSaveSubscription}
              className="rounded-xl border border-[var(--border-hairline)] p-4 space-y-4"
            >
              <h3 className="text-sm font-bold">Atur Paket & Tanggal Berakhir Masa Aktif</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="detail-plan" className="block text-xs font-semibold">
                    Paket Berlangganan
                  </label>
                  <select
                    id="detail-plan"
                    value={selectedPlanId}
                    onChange={(e) => setSelectedPlanId(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[#6D9773]"
                  >
                    {plans.map((p) => (
                      <option key={p.planId} value={p.planId}>
                        {p.name} ({p.planId})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="detail-enddate" className="block text-xs font-semibold">
                    Tanggal Berakhir (WIB)
                  </label>
                  <input
                    id="detail-enddate"
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-sm outline-none focus:border-[#6D9773]"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="detail-notes" className="block text-xs font-semibold">
                  Catatan Perubahan (Opsional)
                </label>
                <input
                  id="detail-notes"
                  type="text"
                  maxLength={300}
                  value={subNotes}
                  onChange={(e) => setSubNotes(e.target.value)}
                  placeholder="Contoh: Perpanjangan tahunan via transfer bank"
                  className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[#6D9773]"
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" variant="secondary" size="sm" isLoading={savingSub}>
                  Simpan Paket & Masa Aktif
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#6D9773]/30 bg-[#6D9773]/10 p-3.5 text-xs text-[var(--text-secondary)]">
              <Shield className="h-4 w-4 shrink-0 text-[#426448] dark:text-[#9FC0A7]" />
              <span>
                <strong>Tiramo Farm</strong> adalah workspace utama Platform Owner — dilindungi
                permanen dari kedaluwarsa, penangguhan, dan penghapusan.
              </span>
            </div>
          )}

          {/* Subscription History */}
          <div>
            <h3 className="text-sm font-bold">Histori Langganan ({details.subscriptions.length})</h3>
            {details.subscriptions.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                Belum ada riwayat transaksi langganan tercatat.
              </p>
            ) : (
              <div className="mt-2 overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-[var(--text-muted)]">
                      <th className="px-3 py-2 font-semibold">Waktu</th>
                      <th className="px-3 py-2 font-semibold">Aksi</th>
                      <th className="px-3 py-2 font-semibold">Paket</th>
                      <th className="px-3 py-2 font-semibold">Berakhir</th>
                      <th className="px-3 py-2 font-semibold">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {details.subscriptions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                          {formatDateJakarta(sub.createdAt)}
                        </td>
                        <td className="px-3 py-2 font-mono">{sub.actionType}</td>
                        <td className="px-3 py-2 font-mono">{sub.planId}</td>
                        <td className="px-3 py-2 font-mono">
                          {formatDateJakarta(sub.endDate, false)}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">{sub.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Activity Logs */}
          <div>
            <h3 className="text-sm font-bold">
              Histori Aktivitas Workspace ({details.recentLogs.length})
            </h3>
            {details.recentLogs.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">Belum ada aktivitas tercatat.</p>
            ) : (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-[var(--border-hairline)]">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {details.recentLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)] whitespace-nowrap">
                          {formatDateJakarta(log.createdAt)}
                        </td>
                        <td className="px-3 py-2 font-medium">{log.activity}</td>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                          {log.actorEmail}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Multi-Layer Delete Tenant Confirmation */}
          {!details.tenant.isPrimaryWorkspace ? (
            <div className="rounded-xl border border-red-500/30 bg-red-50/40 p-4 dark:bg-red-950/15">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-400" />
                  <div>
                    <h3 className="text-sm font-bold text-red-900 dark:text-red-200">
                      Hapus Workspace Tenant (Konfirmasi Berlapis)
                    </h3>
                    <p className="mt-0.5 text-xs text-red-800/85 dark:text-red-300/85">
                      Menghapus metadata workspace dan keanggotaan tenant ini tanpa menghapus akun
                      Firebase Auth global pengguna.
                    </p>
                  </div>
                </div>
                {!showDeleteZone ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setShowDeleteZone(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Buka Prosedur Hapus
                  </Button>
                ) : null}
              </div>

              {showDeleteZone ? (
                <form onSubmit={handleDeleteTenant} className="mt-4 space-y-3 border-t border-red-500/20 pt-4">
                  <div>
                    <label htmlFor="confirm-slug" className="block text-xs font-semibold">
                      Ketik ulang ID workspace{' '}
                      <code className="font-mono font-bold text-red-700 dark:text-red-300">
                        {details.tenant.tenantId}
                      </code>{' '}
                      untuk mengonfirmasi:
                    </label>
                    <input
                      id="confirm-slug"
                      type="text"
                      required
                      value={confirmTenantId}
                      onChange={(e) => setConfirmTenantId(e.target.value)}
                      placeholder={details.tenant.tenantId}
                      className="mt-1.5 h-10 w-full rounded-lg border border-red-500/35 bg-white px-3 font-mono text-sm outline-none dark:bg-[#071913]"
                    />
                  </div>
                  <div>
                    <label htmlFor="delete-reason" className="block text-xs font-semibold">
                      Alasan Penghapusan (Tercatat di Audit Log)
                    </label>
                    <input
                      id="delete-reason"
                      type="text"
                      required
                      minLength={5}
                      maxLength={300}
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      placeholder="Contoh: Permintaan penutupan resmi dari pemilik tenant"
                      className="mt-1.5 h-10 w-full rounded-lg border border-red-500/35 bg-white px-3 text-sm outline-none dark:bg-[#071913]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setShowDeleteZone(false)}
                    >
                      Batal
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      variant="danger"
                      isLoading={deleting}
                      disabled={confirmTenantId !== details.tenant.tenantId}
                    >
                      Konfirmasi Hapus Permanen
                    </Button>
                  </div>
                </form>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
