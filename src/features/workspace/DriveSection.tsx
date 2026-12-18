'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CloudUpload,
  ExternalLink,
  Folder,
  HardDrive,
  Link2,
  RefreshCw,
  Unlink,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import {
  DRIVE_SUBFOLDERS,
  type DriveStatusSummary,
  type DriveSubfolderName,
} from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatDateJakarta } from '@/utils/format';

function formatBytes(bytes: number | null): string {
  if (bytes === null || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function DriveSection({
  tenantId,
  role,
}: {
  tenantId: string;
  role: RoleDefinition;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [status, setStatus] = useState<DriveStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [folder, setFolder] = useState<DriveSubfolderName>('Documents');
  const [entityRef, setEntityRef] = useState('');

  const canManage = hasModulePermission(role, 'drive', 'manage');
  const canCreate = hasModulePermission(role, 'drive', 'create');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/drive`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat status Google Drive.');
      setStatus(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat Google Drive.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleConnect() {
    setConnecting(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/drive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'connect_url' }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memulai OAuth Google Drive.');
      window.location.href = json.data.authUrl;
    } catch (err) {
      pushToast('error', 'Koneksi Drive Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/drive`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memutuskan koneksi.');
      pushToast('success', 'Drive Diputuskan', 'Token terenkripsi telah dihapus dari server.');
      await loadData();
    } catch (err) {
      pushToast('error', 'Gagal Memutuskan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4.5 * 1024 * 1024) {
      pushToast('error', 'File Terlalu Besar', 'Maksimal ukuran unggah langsung per file adalah 4,5 MB.');
      return;
    }

    setUploading(true);
    try {
      const base64Content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/drive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'upload',
          payload: {
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            folderCategory: folder,
            entityRef: entityRef.trim() || 'manual',
            base64Content,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal mengunggah file.');
      pushToast('success', 'File Terunggah', `"${file.name}" disimpan ke FARMO HUB/${folder}.`);
      setEntityRef('');
      await loadData();
    } catch (err) {
      pushToast('error', 'Upload Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  if (loading && !status) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat Google Drive" message={error} onRetry={loadData} />;
  if (!status) return null;

  const quotaPct =
    status.quotaUsedBytes !== null && status.quotaLimitBytes
      ? Math.min(100, Math.round((status.quotaUsedBytes / status.quotaLimitBytes) * 100))
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Google Drive Individual per Tenant</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Penyimpanan file privat di akun Google Drive milik workspace Anda sendiri tanpa
            Firebase Storage. Refresh token dienkripsi AES-256-GCM di server.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="h-3.5 w-3.5" />
            Segarkan
          </Button>
          {canManage && !status.connected && (
            <Button variant="primary" size="sm" onClick={handleConnect} isLoading={connecting}>
              <Link2 className="h-3.5 w-3.5" />
              {status.status === 'disconnected_revoked'
                ? 'Hubungkan Ulang Google Drive'
                : 'Hubungkan Google Drive'}
            </Button>
          )}
          {canManage && status.connected && (
            <Button variant="outline" size="sm" onClick={handleDisconnect}>
              <Unlink className="h-3.5 w-3.5" />
              Putuskan Koneksi
            </Button>
          )}
        </div>
      </div>

      {/* Status card */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#6D9773]/15 text-[#0C3B2E] dark:text-[#9FC0A7]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold">
                Status:{' '}
                {status.status === 'connected'
                  ? 'Terhubung Aktif'
                  : status.status === 'disconnected_revoked'
                    ? 'Token Dicabut — Perlu Hubungkan Ulang'
                    : status.status === 'quota_full'
                      ? 'Penyimpanan Drive Penuh'
                      : 'Belum Terhubung'}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {status.connectedEmail
                  ? `Akun Drive: ${status.connectedEmail}`
                  : 'Hubungkan akun Google Drive tenant agar invoice, bukti transaksi, dan backup otomatis tersimpan rapi.'}
              </p>
              {!status.configuredOnServer && (
                <p className="mt-1.5 text-xs text-[#9A6E3B] dark:text-[#DFB684]">
                  Catatan Deployment: Variabel server <code className="font-mono">GOOGLE_OAUTH_CLIENT_ID</code> &{' '}
                  <code className="font-mono">GOOGLE_OAUTH_CLIENT_SECRET</code> perlu diisi pada hosting (lihat{' '}
                  <code className="font-mono">docs/DEPLOYMENT.md</code>).
                </p>
              )}
            </div>
          </div>

          {quotaPct !== null && (
            <div className="w-full max-w-xs text-xs">
              <div className="flex justify-between font-mono tabular-nums">
                <span>Kapasitas Drive</span>
                <span>{quotaPct}%</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div className="h-full bg-[#6D9773]" style={{ width: `${quotaPct}%` }} />
              </div>
              <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                {formatBytes(status.quotaUsedBytes)} / {formatBytes(status.quotaLimitBytes)}
              </p>
            </div>
          )}
        </div>

        {/* 8 Auto Subfolders */}
        <div className="mt-6 border-t border-[var(--border-hairline)] pt-4">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Struktur Otomatis Folder <code className="font-mono">FARMO HUB/</code> (8 Subfolder Terisolasi)
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            {DRIVE_SUBFOLDERS.map((sub) => {
              const ready = Boolean(status.subFolderIds?.[sub]);
              return (
                <div
                  key={sub}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Folder className="h-3.5 w-3.5 text-[#BB8A52]" />
                    {sub}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {ready ? 'SIAP' : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Upload Box */}
      {status.connected && canCreate && (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Unggah Dokumen ke Google Drive Tenant</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value as DriveSubfolderName)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              {DRIVE_SUBFOLDERS.map((sub) => (
                <option key={sub} value={sub}>
                  FARMO HUB/{sub}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={entityRef}
              onChange={(e) => setEntityRef(e.target.value)}
              placeholder="Referensi (mis. INV-2026-0001)"
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0C3B2E] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 dark:bg-[#6D9773] dark:text-[#081F19]">
              <CloudUpload className="h-3.5 w-3.5" />
              {uploading ? 'Mengunggah...' : 'Pilih & Unggah File'}
              <input type="file" className="hidden" disabled={uploading} onChange={handleFileUpload} />
            </label>
          </div>
        </section>
      )}

      {/* Recent Files */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Arsip Metadata File Tenant ({status.recentFiles.length})</h2>
        <div className="mt-3">
          {status.recentFiles.length === 0 ? (
            <EmptyState
              title="Belum ada file terunggah"
              description="File invoice, bukti kas, atau paket backup yang diunggah ke Google Drive akan terdaftar di sini."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">Nama File</th>
                    <th className="py-2 pr-3">Folder</th>
                    <th className="py-2 pr-3">Referensi</th>
                    <th className="py-2 pr-3 text-right">Ukuran</th>
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 text-right">Tautan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {status.recentFiles.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2.5 pr-3 font-medium">{f.name}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{f.folderCategory}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">{f.entityRef}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatBytes(f.sizeBytes)}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {formatDateJakarta(f.createdAt)}
                      </td>
                      <td className="py-2.5 text-right">
                        {f.webViewLink ? (
                          <a
                            href={f.webViewLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#0C3B2E] underline dark:text-[#9FC0A7]"
                          >
                            Buka
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          '—'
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
    </div>
  );
}
