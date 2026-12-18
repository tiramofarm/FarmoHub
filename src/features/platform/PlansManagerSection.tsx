'use client';

import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import type { SubscriptionPlan } from '@/types/domain';
import { formatIDR, formatNumberID } from '@/utils/format';

interface PlansManagerSectionProps {
  plans: SubscriptionPlan[];
  onRefresh: () => Promise<void>;
}

export function PlansManagerSection({ plans, onRefresh }: PlansManagerSectionProps) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();

  const [planId, setPlanId] = useState('');
  const [name, setName] = useState('');
  const [audience, setAudience] = useState('');
  const [priceIdr, setPriceIdr] = useState('0');
  const [durationDays, setDurationDays] = useState('365');
  const [maxUsers, setMaxUsers] = useState('10');
  const [featuresSummary, setFeaturesSummary] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleLoadForEdit = (plan: SubscriptionPlan) => {
    setPlanId(plan.planId);
    setName(plan.name);
    setAudience(plan.audience);
    setPriceIdr(String(plan.priceIdr));
    setDurationDays(String(plan.durationDays));
    setMaxUsers(String(plan.maxUsers));
    setFeaturesSummary(plan.featuresSummary);
    setIsActive(plan.isActive);
  };

  const handleReset = () => {
    setPlanId('');
    setName('');
    setAudience('');
    setPriceIdr('0');
    setDurationDays('365');
    setMaxUsers('10');
    setFeaturesSummary('');
    setIsActive(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');

      const res = await fetch('/api/platform/plans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: planId.trim().toLowerCase(),
          name: name.trim(),
          audience: audience.trim(),
          priceIdr: Number(priceIdr) || 0,
          durationDays: Number(durationDays) || 365,
          maxUsers: Number(maxUsers) || 5,
          featuresSummary: featuresSummary.trim(),
          isActive,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal menyimpan paket berlangganan.');
      }

      pushToast({
        title: 'Paket tersimpan',
        description: json.message,
        tone: 'success',
      });
      handleReset();
      await onRefresh();
    } catch (err) {
      pushToast({
        title: 'Gagal menyimpan paket',
        description: err instanceof Error ? err.message : 'Periksa kembali input paket.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Plans List */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 lg:col-span-7">
        <h2 className="text-base font-bold">Daftar Paket Berlangganan</h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Paket aktif otomatis tampil pada halaman registrasi tenant eksternal (/register).
        </p>

        <div className="mt-4 divide-y divide-[var(--border-hairline)]">
          {plans.map((plan) => (
            <div
              key={plan.planId}
              className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{plan.name}</p>
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    · {plan.planId} · {plan.isActive ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{plan.audience}</p>
                <p className="mt-1 font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {plan.priceIdr === 0 ? 'Gratis' : `${formatIDR(plan.priceIdr)}/bln`} ·{' '}
                  {formatNumberID(plan.durationDays)} hari · Maks {formatNumberID(plan.maxUsers)}{' '}
                  pengguna
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleLoadForEdit(plan)}
              >
                Edit
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Create / Edit Plan Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 space-y-4 lg:col-span-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">
            {planId ? `Edit Paket (${planId})` : 'Tambah Paket Baru'}
          </h3>
          {planId ? (
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Reset Form
            </button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="plan-id" className="block text-xs font-semibold">
              ID Paket (slug)
            </label>
            <input
              id="plan-id"
              type="text"
              required
              pattern="[a-z0-9-]+"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              placeholder="growth-farm"
              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs outline-none focus:border-[#6D9773]"
            />
          </div>
          <div>
            <label htmlFor="plan-name" className="block text-xs font-semibold">
              Nama Paket
            </label>
            <input
              id="plan-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Growth Farm"
              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[#6D9773]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="plan-audience" className="block text-xs font-semibold">
            Target Usaha
          </label>
          <input
            id="plan-audience"
            type="text"
            required
            maxLength={160}
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            placeholder="Untuk usaha budidaya jamur skala menengah"
            className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[#6D9773]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="plan-price" className="block text-xs font-semibold">
              Harga (IDR)
            </label>
            <input
              id="plan-price"
              type="number"
              min={0}
              required
              value={priceIdr}
              onChange={(e) => setPriceIdr(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs outline-none focus:border-[#6D9773]"
            />
          </div>
          <div>
            <label htmlFor="plan-days" className="block text-xs font-semibold">
              Durasi (Hari)
            </label>
            <input
              id="plan-days"
              type="number"
              min={7}
              max={3650}
              required
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs outline-none focus:border-[#6D9773]"
            />
          </div>
          <div>
            <label htmlFor="plan-users" className="block text-xs font-semibold">
              Maks Pengguna
            </label>
            <input
              id="plan-users"
              type="number"
              min={1}
              max={1000}
              required
              value={maxUsers}
              onChange={(e) => setMaxUsers(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 font-mono text-xs outline-none focus:border-[#6D9773]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="plan-features" className="block text-xs font-semibold">
            Ringkasan Fitur
          </label>
          <textarea
            id="plan-features"
            rows={2}
            required
            maxLength={300}
            value={featuresSummary}
            onChange={(e) => setFeaturesSummary(e.target.value)}
            placeholder="Custom role · Google Drive sendiri · Backup & Restore"
            className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm outline-none focus:border-[#6D9773]"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded accent-[#0C3B2E]"
          />
          Tampilkan paket ini pada formulir pendaftaran tenant baru
        </label>

        <Button type="submit" className="w-full" isLoading={saving}>
          <Plus className="h-4 w-4" />
          Simpan Paket Langganan
        </Button>
      </form>
    </div>
  );
}
