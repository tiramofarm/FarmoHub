'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Lock, Sprout } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import { SkeletonRows } from '@/components/ui/States';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { tenantRegistrationSchema } from '@/schemas/platform.schema';
import type { SubscriptionPlan } from '@/types/domain';
import { formatIDR, formatNumberID } from '@/utils/format';

export function TenantRegistrationForm() {
  const { firebaseUser, session, isSigningIn, signInWithGoogle, getFreshToken, refreshSession } =
    useAuth();
  const { pushToast } = useToast();

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [requestedPlanId, setRequestedPlanId] = useState('starter-spark');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/plans', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.ok && Array.isArray(json.data)) {
          const list = json.data as SubscriptionPlan[];
          setPlans(list);
          if (list.length > 0) {
            setRequestedPlanId(list[0].planId);
          }
        }
      })
      .catch(() => {
        // Fallback handled gracefully
      })
      .finally(() => setLoadingPlans(false));
  }, []);

  const registrationClosed = session?.platform.allowExternalRegistrations === false;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFieldError(null);

    if (!firebaseUser?.email) {
      setFieldError('Silakan masuk dengan akun Google terlebih dahulu sebelum mengirim permohonan.');
      return;
    }

    const parsed = tenantRegistrationSchema.safeParse({
      businessName,
      ownerName,
      email: firebaseUser.email,
      contactPhone,
      requestedPlanId,
      notes,
    });

    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message || 'Periksa kembali isian formulir Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Token sesi tidak tersedia.');

      const res = await fetch('/api/registrations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(parsed.data),
      });
      const json = await res.json();

      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal mengirim permohonan pendaftaran.');
      }

      setSubmittedId(json.data?.id || 'terkirim');
      await refreshSession();
      pushToast({
        title: 'Permohonan terkirim',
        description: 'Pendaftaran Anda telah masuk ke Platform Owner Command Center.',
        tone: 'success',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim data.';
      setFieldError(message);
      pushToast({ title: 'Gagal mengirim', description: message, tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 text-base font-bold text-[#0C3B2E] dark:text-[#F0F5F1]"
          >
            <Sprout className="h-5 w-5 text-[#6D9773]" />
            FARMO HUB
          </Link>
          <div className="flex items-center gap-3">
            <ThemeSwitcher />
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kembali
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[840px] px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight">
            Pendaftaran Workspace Tenant Eksternal
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Setiap tenant memperoleh workspace terisolasi, manajemen pengguna, custom role, serta
            koneksi Google Drive sendiri setelah disetujui oleh Platform Owner.
          </p>

          {registrationClosed ? (
            <div className="mt-8 rounded-xl border border-[#BB8A52]/40 bg-[#BB8A52]/10 p-6">
              <div className="flex items-center gap-2.5 text-[#7F582E] dark:text-[#D8B588]">
                <Lock className="h-5 w-5" />
                <h2 className="text-base font-bold">Pendaftaran Sementara Ditutup</h2>
              </div>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Platform Owner sedang menutup pendaftaran tenant eksternal untuk sementara waktu.
                Hubungi kontak dukungan ({session?.platform.supportContact}) untuk informasi lebih
                lanjut.
              </p>
            </div>
          ) : submittedId ? (
            <div className="mt-8 rounded-xl border border-[#6D9773]/40 bg-[#6D9773]/10 p-6">
              <div className="flex items-center gap-2.5 text-[#0C3B2E] dark:text-[#9FC0A7]">
                <CheckCircle2 className="h-5 w-5" />
                <h2 className="text-base font-bold">Permohonan Berhasil Dikirim</h2>
              </div>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Nomor referensi registrasi:{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {submittedId}
                </span>
                . Platform Owner akan memeriksa permohonan Anda dan mengaktifkan workspace beserta
                masa aktif paket yang dipilih.
              </p>
              <div className="mt-5">
                <Link href="/">
                  <Button variant="secondary">Kembali ke Halaman Utama</Button>
                </Link>
              </div>
            </div>
          ) : !firebaseUser ? (
            <div className="mt-8 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-6">
              <h2 className="text-sm font-semibold">Langkah 1 — Verifikasi Akun Google Pemilik</h2>
              <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                Masuk dengan akun Google yang akan menjadi Tenant Super Admin awal untuk workspace
                usaha Anda.
              </p>
              <div className="mt-4 max-w-xs">
                <GoogleSignInButton onClick={signInWithGoogle} isLoading={isSigningIn} />
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-8 space-y-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="businessName" className="block text-xs font-semibold">
                    Nama Usaha Budidaya
                  </label>
                  <input
                    id="businessName"
                    type="text"
                    required
                    maxLength={140}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Contoh: Jamur Nusantara Sejahtera"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm outline-none focus:border-[#6D9773] focus:ring-2 focus:ring-[#6D9773]/25"
                  />
                </div>
                <div>
                  <label htmlFor="ownerName" className="block text-xs font-semibold">
                    Nama Pemilik / Penanggung Jawab
                  </label>
                  <input
                    id="ownerName"
                    type="text"
                    required
                    maxLength={120}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Nama lengkap pemilik"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 text-sm outline-none focus:border-[#6D9773] focus:ring-2 focus:ring-[#6D9773]/25"
                  />
                </div>
                <div>
                  <label htmlFor="email" className="block text-xs font-semibold">
                    Email Terverifikasi (Akun Google)
                  </label>
                  <input
                    id="email"
                    type="email"
                    readOnly
                    value={firebaseUser.email || ''}
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 font-mono text-xs text-[var(--text-secondary)]"
                  />
                </div>
                <div>
                  <label htmlFor="contactPhone" className="block text-xs font-semibold">
                    Nomor Kontak / WhatsApp
                  </label>
                  <input
                    id="contactPhone"
                    type="tel"
                    required
                    maxLength={32}
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="mt-1.5 h-10 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 font-mono text-sm outline-none focus:border-[#6D9773] focus:ring-2 focus:ring-[#6D9773]/25"
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold">Pilih Paket Workspace</p>
                {loadingPlans ? (
                  <div className="mt-2.5">
                    <SkeletonRows count={2} />
                  </div>
                ) : (
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
                    {plans.map((plan) => {
                      const selected = requestedPlanId === plan.planId;
                      return (
                        <button
                          key={plan.planId}
                          type="button"
                          onClick={() => setRequestedPlanId(plan.planId)}
                          className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                            selected
                              ? 'border-[#BB8A52] bg-[#BB8A52]/10'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold">{plan.name}</p>
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">
                              {plan.audience}
                            </p>
                          </div>
                          <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                            <p className="font-mono text-sm font-semibold tabular-nums">
                              {plan.priceIdr === 0
                                ? 'Gratis / Uji Coba'
                                : `${formatIDR(plan.priceIdr)}/bln`}
                            </p>
                            <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                              Maks {formatNumberID(plan.maxUsers)} pengguna · {plan.durationDays} hr
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              {plan.featuresSummary}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="notes" className="block text-xs font-semibold">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  id="notes"
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Jumlah kumbung, kapasitas baglog, atau kebutuhan khusus usaha Anda"
                  className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-sm outline-none focus:border-[#6D9773] focus:ring-2 focus:ring-[#6D9773]/25"
                />
              </div>

              {fieldError ? (
                <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">
                  {fieldError}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-5">
                <Link href="/">
                  <Button variant="outline">Batal</Button>
                </Link>
                <Button type="submit" isLoading={submitting}>
                  Kirim Permohonan Workspace
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
