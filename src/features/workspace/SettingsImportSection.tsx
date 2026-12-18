'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, FileSpreadsheet, Save, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { hasModulePermission } from '@/services/rbac-presets';
import type { WorkspaceSettingsExtended } from '@/types/business';
import type { RoleDefinition } from '@/types/rbac';
import { exportToExcel, parseExcelOrCsvFile } from '@/utils/export-documents';

const IMPORT_TEMPLATES = {
  inventoryItems: [
    { sku: 'BB-SRB-01', name: 'Serbuk Kayu Sengon', category: 'bahan_baku', unit: 'kg', initialStock: 500, minStock: 100, avgUnitCostIdr: 1500 },
  ],
  customers: [
    { name: 'Pasar Induk Jamur', segment: 'pasar', phone: '081234567890', email: '', address: 'Jl. Pasar Baru No. 1', notes: '' },
  ],
  suppliers: [
    { name: 'CV Kayu Makmur', contactPerson: 'Hendra', phone: '081298765432', email: '', address: 'Bandung', notes: '' },
  ],
  employees: [
    { employeeCode: 'EMP-01', fullName: 'Agus Pratama', roleTitle: 'Operator Kumbung', department: 'produksi', phone: '081311223344', email: '', dailyWageIdr: 0, monthlySalaryIdr: 2600000, employmentType: 'tetap', joinedDate: '2026-01-10' },
  ],
} as const;

export function SettingsImportSection({
  tenantId,
  role,
  onSettingsUpdated,
}: {
  tenantId: string;
  role: RoleDefinition;
  onSettingsUpdated?: (settings: WorkspaceSettingsExtended) => void;
}) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [settings, setSettings] = useState<WorkspaceSettingsExtended | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Import state
  const [importTarget, setImportTarget] = useState<'inventoryItems' | 'customers' | 'suppliers' | 'employees'>('inventoryItems');
  const [importRows, setImportRows] = useState<Array<Record<string, unknown>>>([]);
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    validCount: number;
    invalidCount: number;
    invalidRows: Array<{ index: number; error: string }>;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  // Layered reset state
  const [resetModules, setResetModules] = useState<string[]>([]);
  const [resetTenantConfirm, setResetTenantConfirm] = useState('');
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetting, setResetting] = useState(false);

  const canEdit = hasModulePermission(role, 'settings', 'edit');
  const isSuperAdmin = role.roleId === 'tenant_super_admin';

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/settings`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal memuat pengaturan.');
      setSettings(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan.');
    } finally {
      setLoading(false);
    }
  }, [getFreshToken, tenantId]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          businessName: settings.businessName,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          timezone: settings.timezone,
          invoicePrefix: settings.invoicePrefix,
          poPrefix: settings.poPrefix || 'PO',
          taxPercentDefault: Number(settings.taxPercentDefault ?? 0),
          bankAccountInfo: settings.bankAccountInfo || '',
          backupSchedule: settings.backupSchedule || 'manual',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Gagal menyimpan pengaturan.');
      setSettings(json.data);
      onSettingsUpdated?.(json.data);
      pushToast('success', 'Pengaturan Disimpan', 'Identitas usaha dan preferensi dokumen telah diperbarui.');
    } catch (err) {
      pushToast('error', 'Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSelectImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportPreview(null);
    try {
      const rows = await parseExcelOrCsvFile(file);
      if (rows.length === 0) throw new Error('File tidak berisi baris data.');
      setImportRows(rows);

      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ target: importTarget, mode: 'preview', rows }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Validasi impor gagal.');
      setImportPreview(json.data);
    } catch (err) {
      pushToast('error', 'Gagal Membaca File', err instanceof Error ? err.message : 'Pastikan format .xlsx/.csv sesuai template.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleCommitImport() {
    if (importRows.length === 0) return;
    setImporting(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ target: importTarget, mode: 'commit', rows: importRows }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Impor gagal.');
      pushToast(
        'success',
        'Impor Data Selesai',
        `${json.data.importedCount} baris berhasil masuk, ${json.data.invalidCount + json.data.skippedDuplicates.length} dilewati.`
      );
      setImportPreview(null);
      setImportRows([]);
    } catch (err) {
      pushToast('error', 'Impor Gagal', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setImporting(false);
    }
  }

  async function handleLayeredReset(e: React.FormEvent) {
    e.preventDefault();
    setResetting(true);
    try {
      const token = await getFreshToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantId)}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          confirmTenantId: resetTenantConfirm.trim(),
          confirmPhrase: resetPhrase.trim(),
          modules: resetModules,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.message || 'Reset data gagal.');
      pushToast(
        'success',
        'Reset Data Selesai',
        `${json.data.deletedDocuments} dokumen dibersihkan. Snapshot pengaman: ${json.data.safetyBackupId}.`
      );
      setResetModules([]);
      setResetTenantConfirm('');
      setResetPhrase('');
    } catch (err) {
      pushToast('error', 'Reset Ditolak', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setResetting(false);
    }
  }

  if (loading && !settings) return <SkeletonRows count={5} />;
  if (error) return <ErrorState title="Gagal Memuat Pengaturan" message={error} onRetry={loadSettings} />;
  if (!settings) return null;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-5">
        <h1 className="text-2xl font-bold tracking-tight">Pengaturan Workspace, Impor Data & Reset</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Identitas usaha untuk header invoice PNG/PDF, jadwal backup otomatis, impor massal Excel/CSV
          tervalidasi, serta reset data operasional berlapis konfirmasi.
        </p>
      </div>

      {/* Workspace Identity Form */}
      <form
        onSubmit={handleSaveSettings}
        className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
      >
        <h2 className="text-sm font-bold">Profil Usaha & Format Dokumen</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold">Nama Usaha</label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={settings.businessName}
              onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Email Usaha</label>
            <input
              type="email"
              required
              disabled={!canEdit}
              value={settings.email}
              onChange={(e) => setSettings({ ...settings, email: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Telepon / WhatsApp</label>
            <input
              type="text"
              disabled={!canEdit}
              value={settings.phone}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Alamat Usaha</label>
            <input
              type="text"
              disabled={!canEdit}
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Prefix Nomor Invoice</label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={settings.invoicePrefix}
              onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Jadwal Backup Terjadwal</label>
            <select
              disabled={!canEdit}
              value={settings.backupSchedule || 'manual'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  backupSchedule: e.target.value as WorkspaceSettingsExtended['backupSchedule'],
                })
              }
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            >
              <option value="manual">Manual Saja</option>
              <option value="daily">Harian (via Cron Eksternal)</option>
              <option value="weekly">Mingguan (Setiap Minggu)</option>
              <option value="monthly">Bulanan (Tanggal 1)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Informasi Rekening Bank (Ditampilkan di Invoice)</label>
            <input
              type="text"
              disabled={!canEdit}
              placeholder="Contoh: Bank BCA 1234567890 a.n. Tiramo Farm"
              value={settings.bankAccountInfo || ''}
              onChange={(e) => setSettings({ ...settings, bankAccountInfo: e.target.value })}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
            />
          </div>
        </div>
        {canEdit && (
          <div className="flex justify-end">
            <Button variant="primary" size="sm" type="submit" isLoading={saving}>
              <Save className="h-3.5 w-3.5" />
              Simpan Pengaturan
            </Button>
          </div>
        )}
      </form>

      {/* Validated Data Import */}
      <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-[#6D9773]" />
          <h2 className="text-sm font-bold">Impor Data Massal Tervalidasi (.xlsx / .csv)</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={importTarget}
            onChange={(e) => {
              setImportTarget(e.target.value as typeof importTarget);
              setImportPreview(null);
              setImportRows([]);
            }}
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
          >
            <option value="inventoryItems">Master Item Inventaris</option>
            <option value="customers">Master Pelanggan</option>
            <option value="suppliers">Master Supplier</option>
            <option value="employees">Master Pekerja (HR)</option>
          </select>

          <Button
            variant="outline"
            size="sm"
            type="button"
            onClick={() => {
              exportToExcel(`template-${importTarget}.xlsx`, [
                { name: 'Template', rows: [...IMPORT_TEMPLATES[importTarget]] },
              ]);
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Template Excel
          </Button>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#0C3B2E] px-3.5 py-2 text-xs font-semibold text-white dark:bg-[#6D9773] dark:text-[#081F19]">
            <Upload className="h-3.5 w-3.5" />
            Unggah & Validasi File
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleSelectImportFile} />
          </label>
        </div>

        {importPreview && (
          <div className="space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 text-xs">
            <p className="font-semibold">
              Hasil Validasi: {importPreview.validCount} baris valid · {importPreview.invalidCount} baris ditolak
              (dari {importPreview.totalRows} baris).
            </p>
            {importPreview.invalidRows.length > 0 && (
              <ul className="list-disc pl-5 text-[#B42318]">
                {importPreview.invalidRows.map((r) => (
                  <li key={r.index}>
                    Baris #{r.index}: {r.error}
                  </li>
                ))}
              </ul>
            )}
            {importPreview.validCount > 0 && (
              <Button variant="primary" size="sm" isLoading={importing} onClick={handleCommitImport}>
                Impor {importPreview.validCount} Baris Valid ke Database
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Layered Operational Data Reset */}
      {isSuperAdmin && (
        <form
          onSubmit={handleLayeredReset}
          className="space-y-4 rounded-xl border border-[#B42318]/35 bg-[var(--bg-surface)] p-6"
        >
          <div className="flex items-center gap-2 text-[#B42318]">
            <AlertTriangle className="h-4 w-4" />
            <h2 className="text-sm font-bold">Reset Data Operasional Workspace (Berlapis Konfirmasi)</h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Hanya menghapus modul operasional yang dipilih. Sistem secara otomatis membuat snapshot
            backup penuh sebelum menghapus, dan tidak pernah menghapus akun pengguna, role, atau audit log.
          </p>
          <div className="flex flex-wrap gap-3 text-xs">
            {['finance', 'investors', 'production', 'inventory', 'purchases', 'sales', 'hr'].map((m) => (
              <label key={m} className="flex items-center gap-1.5 font-mono">
                <input
                  type="checkbox"
                  checked={resetModules.includes(m)}
                  onChange={(e) =>
                    setResetModules((prev) =>
                      e.target.checked ? [...prev, m] : prev.filter((x) => x !== m)
                    )
                  }
                />
                {m}
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder={`Ketik persis tenantId: ${tenantId}`}
              value={resetTenantConfirm}
              onChange={(e) => setResetTenantConfirm(e.target.value)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
            />
            <input
              type="text"
              placeholder="Ketik persis: RESET DATA OPERASIONAL"
              value={resetPhrase}
              onChange={(e) => setResetPhrase(e.target.value)}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
            />
          </div>
          <Button
            variant="danger"
            size="sm"
            type="submit"
            isLoading={resetting}
            disabled={
              resetModules.length === 0 ||
              resetTenantConfirm.trim() !== tenantId ||
              resetPhrase.trim() !== 'RESET DATA OPERASIONAL'
            }
          >
            Jalankan Reset Modul Terpilih
          </Button>
        </form>
      )}
    </div>
  );
}
