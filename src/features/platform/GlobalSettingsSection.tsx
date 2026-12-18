'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import type { PlatformSettings } from '@/types/domain';

interface GlobalSettingsSectionProps {
  settings: PlatformSettings | null;
  onRefresh: () => Promise<void>;
}

export function GlobalSettingsSection({
  settings,
  onRefresh,
}: GlobalSettingsSectionProps) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [allowExternalRegistrations, setAllowExternalRegistrations] = useState(true);
  const [defaultTrialDays, setDefaultTrialDays] = useState('365');
  const [supportContact, setSupportContact] = useState('');
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setAllowExternalRegistrations(settings.allowExternalRegistrations ?? true);
    setDefaultTrialDays(String(settings.defaultTrialDays ?? 365));
    setSupportContact(settings.supportContact ?? settings.platformOwnerEmail);
    setMaintenanceNotice(settings.maintenanceNotice ?? '');
  }, [settings]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');

      const res = await fetch('/api/platform/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          allowExternalRegistrations,
          defaultTrialDays: Number(defaultTrialDays) || 365,
          supportContact: supportContact.trim(),
          maintenanceNotice: maintenanceNotice.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal menyimpan pengaturan global.');
      }

      pushToast({
        title: 'Pengaturan global tersimpan',
        description: json.message,
        tone: 'success',
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        title: 'Gagal menyimpan',
        description: err instanceof Error ? err.message : 'Gagal memperbarui pengaturan global.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-5"
    >
      <div>
        <h2 className="text-base font-bold">Pengaturan Global Aplikasi FARMO HUB</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Berlaku lintas platform tanpa mengubah ketentuan permanen Firebase Spark Only dan isolasi
          tenant.
        </p>
      </div>

      <div className="rounded-lg border border-[var(--border-hairline)] p-4">
        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={allowExternalRegistrations}
            onChange={(e) => setAllowExternalRegistrations(e.target.checked)}
            className="mt-1 h-4 w-4 rounded accent-[#0C3B2E]"
          />
          <div>
            <p className="font-semibold">Buka Pendaftaran Tenant Eksternal</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Jika dinonaktifkan, formulir /register tidak akan menerima pengajuan baru sampai
              dibuka kembali oleh Platform Owner.
            </p>
          </div>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="global-trial" className="block text-xs font-semibold">
            Durasi Aktivasi Default (Hari)
          </label>
          <input
            id="global-trial"
            type="number"
            min={7}
            max={3650}
            required
            value={defaultTrialDays}
            onChange={(e) => setDefaultTrialDays(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-sm outline-none focus:border-[#6D9773]"
          />
        </div>
        <div>
          <label htmlFor="global-support" className="block text-xs font-semibold">
            Kontak Dukungan / Perpanjangan
          </label>
          <input
            id="global-support"
            type="text"
            maxLength={120}
            value={supportContact}
            onChange={(e) => setSupportContact(e.target.value)}
            placeholder="Email atau WhatsApp admin platform"
            className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[#6D9773]"
          />
        </div>
      </div>

      <div>
        <label htmlFor="global-notice" className="block text-xs font-semibold">
          Pengumuman / Pesan Pemeliharaan Platform (Opsional)
        </label>
        <textarea
          id="global-notice"
          rows={3}
          maxLength={300}
          value={maintenanceNotice}
          onChange={(e) => setMaintenanceNotice(e.target.value)}
          placeholder="Kosongkan jika tidak ada pengumuman aktif."
          className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm outline-none focus:border-[#6D9773]"
        />
      </div>

      <div className="grid gap-3 rounded-lg bg-[var(--bg-subtle)] p-3.5 text-xs sm:grid-cols-3">
        <div>
          <p className="text-[var(--text-muted)]">Platform Owner</p>
          <p className="mt-0.5 truncate font-mono font-semibold">
            {settings?.platformOwnerEmail || 'tiramofarm@gmail.com'}
          </p>
        </div>
        <div>
          <p className="text-[var(--text-muted)]">Workspace Utama</p>
          <p className="mt-0.5 font-mono font-semibold">
            {settings?.primaryTenantId || 'tiramo-farm'}
          </p>
        </div>
        <div>
          <p className="text-[var(--text-muted)]">Versi & Kebijakan</p>
          <p className="mt-0.5 font-mono font-semibold">
            v{settings?.appVersion || '0.2.0'} · Spark Only
          </p>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" isLoading={saving}>
          <Save className="h-4 w-4" />
          Simpan Pengaturan Global
        </Button>
      </div>
    </form>
  );
}
