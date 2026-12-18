'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FolderSync, RefreshCw, ShieldAlert, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { BackupRecord, RestoreRecord } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { formatDateJakarta } from '@/utils/format';

interface ValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
  manifest: {
    backupId: string;
    tenantId: string;
    createdAt: string;
    scope: string;
    documentCount: number;
    checksumSha256: string;
  };
  previewByCollection: Array<{ collection: string; count: number }>;
  totalDocuments: number;
}

export function BackupSection({
  tenantId,
  role,
  driveConnected,
}: {
  tenantId: string;
  role: RoleDefinition;
  driveConnected: boolean;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [restores, setRestores] = useState<RestoreRecord[]>([]);
  const [cronConfigured, setCronConfigured] = useState(false);
  const [availableModules, setAvailableModules] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Backup form
  const [scope, setScope] = useState<'full' | 'partial'>('full');
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [uploadToDrive, setUploadToDrive] = useState(driveConnected);
  const [creating, setCreating] = useState(false);

  // Staged restore state
  const [rawPackage, setRawPackage] = useState<unknown | null>(null);
  const [validation, setValidation] = useState<ValidationReport | null>(null);
  const [confirmTenantId, setConfirmTenantId] = useState('');
  const [restoring, setRestoring] = useState(false);

  const canCreate = hasModulePermission(role, 'backup', 'create');
  const canRestore = hasModulePermission(role, 'backup', 'restore');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/backup`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat riwayat backup.');
      setBackups(json.data.backups);
      setRestores(json.data.restores);
      setCronConfigured(Boolean(json.data.cronConfigured));
      setAvailableModules(json.data.availableModules ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat backup.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateBackup() {
    setCreating(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/backup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'backup',
          payload: {
            scope,
            modules: scope === 'partial' ? selectedModules : undefined,
            uploadToDrive: driveConnected && uploadToDrive,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Backup gagal dibuat.');

      // Trigger instant local JSON download
      const pkg = json.data.packageData;
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${pkg.manifest.backupId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      pushToast(
        'success',
        'Backup Selesai',
        `${pkg.manifest.documentCount} dokumen berhasil dibackup dengan checksum SHA-256.`
      );
      await loadData();
    } catch (err) {
      pushToast('error', 'Backup Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setCreating(false);
    }
  }

  async function handleUploadRestoreFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setValidation(null);
    setRawPackage(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setRawPackage(parsed);

      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/backup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'restore',
          payload: { mode: 'validate', packageData: parsed },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Validasi file backup gagal.');
      setValidation(json.data);
    } catch (err) {
      pushToast('error', 'File Backup Tidak Valid', err instanceof Error ? err.message : 'Format JSON tidak sesuai.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleCommitRestore() {
    if (!rawPackage) return;
    setRestoring(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/backup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'restore',
          payload: {
            mode: 'commit',
            confirmTenantId: confirmTenantId.trim(),
            packageData: rawPackage,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Restore gagal dijalankan.');
      pushToast('success', 'Restore Berhasil', json.data.notes);
      setValidation(null);
      setRawPackage(null);
      setConfirmTenantId('');
      await loadData();
    } catch (err) {
      pushToast('error', 'Restore Ditolak', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setRestoring(false);
    }
  }

  if (loading && backups.length === 0) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat Backup" message={error} onRetry={loadData} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Backup & Staged Restore</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Backup penuh/parsial tingkat aplikasi (JSON + manifest + SHA-256), opsional unggah ke
            Google Drive tenant, serta Staged Restore tervalidasi 5 tahap dengan snapshot pengaman.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData}>
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </Button>
      </div>

      {/* Scheduled backup status */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--text-primary)]">
          Status Scheduler Eksternal (Vercel Cron / Netlify / GitHub Actions):
        </span>{' '}
        {cronConfigured
          ? 'Aktif (CRON_SECRET terdeteksi di server; atur frekuensi di menu Pengaturan Workspace).'
          : 'Belum diaktifkan di environment ini (tambahkan CRON_SECRET pada Vercel/Netlify untuk backup otomatis tanpa Firebase Cloud Functions).'}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Create Backup */}
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-2">
            <FolderSync className="h-4 w-4 text-[#6D9773]" />
            <h2 className="text-sm font-bold">Buat Paket Backup Baru</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Token OAuth Google Drive dan rahasia keamanan dikecualikan secara otomatis dari file backup.
          </p>

          <div className="mt-4 space-y-3 text-xs">
            <div className="flex gap-3">
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={scope === 'full'} onChange={() => setScope('full')} />
                Backup Penuh (Seluruh Modul)
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={scope === 'partial'} onChange={() => setScope('partial')} />
                Backup Parsial
              </label>
            </div>

            {scope === 'partial' && (
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-hairline)] p-3">
                {availableModules.map((mod) => (
                  <label key={mod} className="flex items-center gap-2 font-mono text-[11px]">
                    <input
                      type="checkbox"
                      checked={selectedModules.includes(mod)}
                      onChange={(e) =>
                        setSelectedModules((prev) =>
                          e.target.checked ? [...prev, mod] : prev.filter((x) => x !== mod)
                        )
                      }
                    />
                    {mod}
                  </label>
                ))}
              </div>
            )}

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled={!driveConnected}
                checked={driveConnected && uploadToDrive}
                onChange={(e) => setUploadToDrive(e.target.checked)}
              />
              Sekaligus unggah ke Google Drive (<code className="font-mono">FARMO HUB/Backup</code>)
              {!driveConnected && <span className="text-[var(--text-muted)]">(Drive belum terhubung)</span>}
            </label>

            {canCreate && (
              <Button variant="primary" size="sm" isLoading={creating} onClick={handleCreateBackup}>
                <Download className="h-3.5 w-3.5" />
                Buat & Unduh Backup JSON
              </Button>
            )}
          </div>
        </section>

        {/* Staged Restore */}
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <h2 className="text-sm font-bold">Staged Restore Tervalidasi (5 Tahap)</h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Memverifikasi format, checksum SHA-256, kecocokan tenantId, dan membuat snapshot
            pra-restore otomatis sebelum menulis data.
          </p>

          {canRestore ? (
            <div className="mt-4 space-y-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-subtle)]">
                <Upload className="h-3.5 w-3.5" />
                Pilih File Backup (.json) untuk Validasi
                <input type="file" accept=".json,application/json" className="hidden" onChange={handleUploadRestoreFile} />
              </label>

              {validation && (
                <div className="space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-xs">
                  <div className="flex items-center gap-2 font-semibold">
                    {validation.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-[#2E5B3E]" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-[#B42318]" />
                    )}
                    <span>
                      {validation.valid
                        ? `Validasi Lulus — ${validation.totalDocuments} dokumen siap dipulihkan`
                        : 'Validasi Gagal — Restore Ditolak'}
                    </span>
                  </div>

                  {validation.errors.length > 0 && (
                    <ul className="list-disc pl-5 text-[#B42318]">
                      {validation.errors.map((e, idx) => (
                        <li key={idx}>{e}</li>
                      ))}
                    </ul>
                  )}

                  {validation.valid && (
                    <>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        ID: {validation.manifest.backupId} · SHA-256: {validation.manifest.checksumSha256.slice(0, 16)}...
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {validation.previewByCollection.map((c) => (
                          <span key={c.collection} className="font-mono text-[11px]">
                            {c.collection}: <strong>{c.count}</strong>
                          </span>
                        ))}
                      </div>
                      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                        <label className="block text-[11px] font-semibold">
                          Ketik ulang <code className="font-mono">{tenantId}</code> untuk konfirmasi commit restore:
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={confirmTenantId}
                            onChange={(e) => setConfirmTenantId(e.target.value)}
                            placeholder={tenantId}
                            className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-xs"
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={restoring}
                            disabled={confirmTenantId.trim() !== tenantId}
                            onClick={handleCommitRestore}
                          >
                            Commit Restore
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="mt-4 text-xs text-[var(--text-muted)]">
              Role Anda tidak memiliki izin <code className="font-mono">backup.restore</code>.
            </p>
          )}
        </section>
      </div>

      {/* History Tables */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
        <h2 className="text-sm font-bold">Riwayat Backup ({backups.length}) & Restore ({restores.length})</h2>
        <div className="mt-3">
          {backups.length === 0 ? (
            <EmptyState title="Belum ada riwayat backup" description="Buat backup pertama Anda untuk menyimpan cadangan data workspace secara aman." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                    <th className="py-2 pr-3">ID Backup</th>
                    <th className="py-2 pr-3">Pemicu</th>
                    <th className="py-2 pr-3">Dokumen</th>
                    <th className="py-2 pr-3">Drive</th>
                    <th className="py-2 pr-3">Checksum (SHA-256)</th>
                    <th className="py-2 text-right">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {backups.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">{b.manifest.backupId}</td>
                      <td className="py-2.5 pr-3 font-mono uppercase">{b.triggerType}</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{b.manifest.documentCount}</td>
                      <td className="py-2.5 pr-3">{b.driveFileId ? 'Tersimpan' : 'Lokal'}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[var(--text-muted)]">
                        {b.manifest.checksumSha256.slice(0, 14)}...
                      </td>
                      <td className="py-2.5 text-right font-mono text-[11px]">
                        {formatDateJakarta(b.createdAt)}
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
