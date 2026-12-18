'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Database,
  FolderLock,
  ShieldCheck,
  Sprout,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import { ErrorState, SkeletonRows } from '@/components/ui/States';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatDateJakarta } from '@/utils/format';

export function LoginPortal() {
  const {
    authReady,
    firebaseUser,
    session,
    sessionError,
    health,
    isSigningIn,
    signInWithGoogle,
    signOut,
    refreshSession,
    getFreshToken,
  } = useAuth();
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const { pushToast } = useToast();
  const router = useRouter();

  const handleGoogleLogin = async () => {
    try {
      await signInWithGoogle();
      pushToast({
        title: 'Berhasil masuk',
        description: 'Identitas Google Anda telah diverifikasi.',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Autentikasi gagal',
        description:
          err instanceof Error
            ? err.message
            : 'Pastikan pop-up login Google diizinkan dan konfigurasi Firebase aktif.',
        tone: 'error',
      });
    }
  };

  const handleBootstrapClaim = async () => {
    setIsBootstrapping(true);
    try {
      const token = await getFreshToken();
      if (!token) {
        throw new Error('Token sesi tidak tersedia. Silakan masuk ulang.');
      }

      const res = await fetch('/api/bootstrap', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();

      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Bootstrap Platform Owner gagal.');
      }

      pushToast({
        title: 'Platform Owner Aktif',
        description: 'Workspace Tiramo Farm dan 7 role RBAC bawaan berhasil dibentuk secara atomik.',
        tone: 'success',
      });
      await refreshSession();
      router.push('/platform');
    } catch (err) {
      pushToast({
        title: 'Bootstrap ditolak',
        description: err instanceof Error ? err.message : 'Gagal menjalankan bootstrap.',
        tone: 'error',
      });
    } finally {
      setIsBootstrapping(false);
    }
  };

  const firebaseNotConfigured =
    health !== null && (!health.clientConfigured || !health.adminConfigured);

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0C3B2E] whitespace-nowrap shrink-0 dark:text-[#F0F5F1]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0C3B2E] text-[#9FC0A7] dark:bg-[#6D9773]/25">
              <Sprout className="h-4 w-4" />
            </span>
            FARMO HUB
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
            <a href="#arsitektur" className="hover:text-[var(--text-primary)] whitespace-nowrap shrink-0">
              Arsitektur
            </a>
            <a href="#keamanan" className="hover:text-[var(--text-primary)] whitespace-nowrap shrink-0">
              Keamanan
            </a>
            <Link href="/register" className="hover:text-[var(--text-primary)] whitespace-nowrap shrink-0">
              Daftar Tenant
            </Link>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitcher />
            {firebaseUser ? (
              <Button variant="outline" size="sm" onClick={signOut}>
                Keluar
              </Button>
            ) : (
              <Link
                href="/register"
                className="inline-flex h-9 items-center rounded-lg bg-[#BB8A52] px-4 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#a67844]"
              >
                Ajukan Workspace
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          {/* Left Hero Column */}
          <section className="flex flex-col justify-between rounded-2xl bg-[#0C3B2E] p-8 text-white sm:p-10 lg:col-span-7">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#9FC0A7]">
                Integrated Mushroom Management System · Asia/Jakarta · IDR
              </p>
              <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-balance sm:text-4xl">
                Kendali penuh budidaya jamur, akuntansi, dan multi-tenant dalam satu platform.
              </h1>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
                FARMO HUB dirancang khusus untuk operasional Tiramo Farm dan workspace eksternal
                dengan isolasi data ketat per tenant, RBAC granular, integrasi Google Drive
                individual, serta arsitektur permanen Firebase Spark Only.
              </p>
            </div>

            <div id="arsitektur" className="mt-10 grid gap-4 border-t border-white/15 pt-8 sm:grid-cols-3">
              <div>
                <Database className="h-5 w-5 text-[#D8B588]" />
                <h2 className="mt-2.5 text-sm font-semibold text-white">Firebase Spark Only</h2>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  Satu database Firestore terisolasi dengan monitoring kuota bertahap 60%–95%.
                </p>
              </div>
              <div>
                <ShieldCheck className="h-5 w-5 text-[#D8B588]" />
                <h2 className="mt-2.5 text-sm font-semibold text-white">RBAC & Isolasi 3 Lapis</h2>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  7 role bawaan, custom role, verifikasi token server, dan audit log tidak dapat diubah.
                </p>
              </div>
              <div>
                <FolderLock className="h-5 w-5 text-[#D8B588]" />
                <h2 className="mt-2.5 text-sm font-semibold text-white">Drive Individual Tenant</h2>
                <p className="mt-1 text-xs leading-relaxed text-white/70">
                  Setiap workspace menghubungkan akun Google Drive sendiri untuk dokumen dan backup.
                </p>
              </div>
            </div>
          </section>

          {/* Right Auth / Workspace Portal Column */}
          <section className="flex flex-col justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:col-span-5">
            {!authReady ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">Memeriksa sesi autentikasi</h2>
                <SkeletonRows count={4} />
              </div>
            ) : !firebaseUser ? (
              <div className="flex h-full flex-col justify-between">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                    Masuk ke FARMO HUB
                  </h2>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    Gunakan akun Google terverifikasi untuk membuka workspace Tiramo Farm,
                    Command Center, atau workspace tenant Anda.
                  </p>

                  {firebaseNotConfigured ? (
                    <div className="mt-5 rounded-xl border border-[#BB8A52]/40 bg-[#BB8A52]/10 p-4 text-xs leading-relaxed text-[var(--text-primary)]">
                      <p className="font-semibold text-[#7F582E] dark:text-[#D8B588]">
                        {health.clientConfigured
                          ? 'Firebase Web (farmohub) Aktif — Lengkapi Kunci Admin SDK Server'
                          : 'Konfigurasi Proyek Firebase Pribadi Belum Terisi'}
                      </p>
                      <p className="mt-1 text-[var(--text-secondary)]">
                        {health.clientConfigured
                          ? 'Login Google di browser sudah terhubung ke proyek farmohub. Untuk memverifikasi sesi dan menyimpan data Firestore di server, tambahkan kredensial Service Account berikut di panel Secrets AI Studio (atau .env.local / Vercel / Netlify):'
                          : 'Login Google membutuhkan kredensial proyek Firebase Spark pribadi Anda. Tambahkan variabel berikut di panel Secrets AI Studio (atau .env.local / Vercel / Netlify):'}
                      </p>
                      {health.missingClientKeys.length > 0 ? (
                        <p className="mt-2 font-mono text-[11px] text-[#7F582E] dark:text-[#D8B588]">
                          Client: {health.missingClientKeys.join(', ')}
                        </p>
                      ) : null}
                      {health.missingAdminKeys.length > 0 ? (
                        <p className="mt-1 font-mono text-[11px] text-[#7F582E] dark:text-[#D8B588]">
                          Server Admin: {health.missingAdminKeys.join(', ')}
                        </p>
                      ) : null}
                      {typeof window !== 'undefined' ? (
                        <p className="mt-2 text-[var(--text-secondary)]">
                          Pastikan juga domain{' '}
                          <code className="font-mono font-semibold text-[var(--text-primary)]">
                            {window.location.hostname}
                          </code>{' '}
                          sudah ditambahkan ke{' '}
                          <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {sessionError ? (
                    <div className="mt-4">
                      <ErrorState title="Kendala Autentikasi" message={sessionError} />
                    </div>
                  ) : null}

                  <div className="mt-6">
                    <GoogleSignInButton
                      onClick={handleGoogleLogin}
                      isLoading={isSigningIn}
                      disabled={health !== null && !health.clientConfigured}
                    />
                  </div>
                </div>

                <div id="keamanan" className="mt-8 border-t border-[var(--border-hairline)] pt-6">
                  <p className="text-xs font-medium text-[var(--text-muted)]">
                    Pengusaha budidaya jamur eksternal?
                  </p>
                  <Link
                    href="/register"
                    className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-[#0C3B2E] hover:underline dark:text-[#9FC0A7]"
                  >
                    <UserPlus className="h-4 w-4" />
                    Daftar workspace tenant baru
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between space-y-6">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-[var(--text-muted)]">Masuk sebagai</p>
                      <h2 className="mt-0.5 truncate text-lg font-bold">
                        {session?.user.displayName || firebaseUser.displayName || 'Pengguna'}
                      </h2>
                      <p className="truncate font-mono text-xs text-[var(--text-secondary)]">
                        {firebaseUser.email}
                      </p>
                    </div>
                  </div>

                  {sessionError ? (
                    <div className="mt-4">
                      <ErrorState
                        title="Verifikasi Server Tertunda"
                        message={sessionError}
                        onRetry={refreshSession}
                      />
                    </div>
                  ) : null}

                  {/* Atomic First Admin Bootstrap Panel */}
                  {session && !session.platform.bootstrapCompleted ? (
                    <div className="mt-5 rounded-xl border border-[#6D9773]/40 bg-[#6D9773]/10 p-5">
                      <h3 className="text-sm font-bold text-[#0C3B2E] dark:text-[#F0F5F1]">
                        Inisialisasi Pertama — First Admin Bootstrap
                      </h3>
                      {session.platform.canBootstrap ? (
                        <>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            Akun Anda cocok dengan pemilik resmi yang ditetapkan (
                            <span className="font-mono">{session.platform.bootstrapEmailHint}</span>
                            ). Klik tombol di bawah untuk membentuk <strong>Platform Owner</strong>,
                            workspace privat <strong>Tiramo Farm</strong>, dan 7 role bawaan dalam
                            satu transaksi atomik.
                          </p>
                          <Button
                            className="mt-4 w-full"
                            onClick={handleBootstrapClaim}
                            isLoading={isBootstrapping}
                          >
                            Aktifkan Platform Owner & Tiramo Farm
                          </Button>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                          Instalasi platform belum diinisialisasi oleh Platform Owner (
                          <span className="font-mono">{session.platform.bootstrapEmailHint}</span>).
                          Bootstrap dikunci secara atomik untuk mencegah pengambilalihan akses.
                        </p>
                      )}
                    </div>
                  ) : null}

                  {/* Verified Workspaces & Platform Owner Access */}
                  {session && session.platform.bootstrapCompleted ? (
                    <div className="mt-5 space-y-3">
                      {session.user.isPlatformOwner ? (
                        <Link
                          href="/platform"
                          className="flex items-center justify-between rounded-xl border border-[#BB8A52]/40 bg-[#BB8A52]/10 p-4 transition-colors hover:bg-[#BB8A52]/15"
                        >
                          <div className="flex items-center gap-3">
                            <ShieldCheck className="h-5 w-5 text-[#9F713E] dark:text-[#D8B588]" />
                            <div>
                              <p className="text-sm font-bold">Platform Owner Command Center</p>
                              <p className="text-xs text-[var(--text-secondary)]">
                                Kelola seluruh tenant, persetujuan, langganan, dan kuota Spark
                              </p>
                            </div>
                          </div>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#9F713E] dark:text-[#D8B588]" />
                        </Link>
                      ) : null}

                      <div className="pt-2">
                        <p className="text-xs font-semibold text-[var(--text-muted)]">
                          Workspace Anda ({session.tenants.length})
                        </p>
                        {session.tenants.length === 0 ? (
                          <div className="mt-2 rounded-xl border border-[var(--border-hairline)] p-4 text-xs text-[var(--text-secondary)]">
                            Anda belum tergabung dalam workspace aktif. Ajukan pendaftaran tenant
                            baru atau tunggu undangan dari Tenant Super Admin.
                          </div>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {session.tenants.map((tenant) => {
                              const membership = session.memberships.find(
                                (m) => m.tenantId === tenant.tenantId
                              );
                              return (
                                <Link
                                  key={tenant.tenantId}
                                  href={`/workspace?tenant=${encodeURIComponent(tenant.tenantId)}`}
                                  className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] p-3.5 transition-colors hover:bg-[var(--bg-subtle)]"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <Building2 className="h-4 w-4 shrink-0 text-[#6D9773]" />
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold">
                                        {tenant.businessName}
                                      </p>
                                      <p className="truncate text-xs text-[var(--text-muted)]">
                                        {membership?.roleName || 'Anggota'} ·{' '}
                                        <span className="font-mono">{tenant.tenantId}</span>
                                      </p>
                                    </div>
                                  </div>
                                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {session.registrations.length > 0 ? (
                        <div className="pt-2">
                          <p className="text-xs font-semibold text-[var(--text-muted)]">
                            Status Pengajuan Tenant Anda
                          </p>
                          <div className="mt-2 space-y-2">
                            {session.registrations.slice(0, 3).map((reg) => (
                              <div
                                key={reg.id}
                                className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">{reg.businessName}</p>
                                  <p className="text-[var(--text-muted)]">
                                    Diajukan {formatDateJakarta(reg.createdAt, false)}
                                  </p>
                                </div>
                                <span className="font-mono font-medium capitalize text-[var(--text-secondary)]">
                                  {reg.status === 'pending'
                                    ? 'Menunggu'
                                    : reg.status === 'approved'
                                      ? 'Disetujui'
                                      : 'Ditolak'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-muted)]">
                  <Link href="/register" className="font-medium text-[#0C3B2E] hover:underline dark:text-[#9FC0A7]">
                    Ajukan workspace eksternal
                  </Link>
                  <button
                    type="button"
                    onClick={refreshSession}
                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Segarkan sesi
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Phase 1 Readiness Summary Strip */}
        <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <p className="text-xs text-[var(--text-muted)]">Versi Rilis</p>
            <p className="mt-1.5 font-mono text-xl font-semibold tabular-nums">
              v{health?.version ?? '1.0.0'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">Rilis Produksi Penuh</p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <p className="text-xs text-[var(--text-muted)]">Kebijakan Database</p>
            <p className="mt-1.5 text-lg font-semibold">Firebase Spark Only</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Tanpa Cloud Functions · Isolasi <span className="font-mono">tenantId</span>
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <p className="text-xs text-[var(--text-muted)]">Status Koneksi Firebase</p>
            <p className="mt-1.5 text-lg font-semibold">
              {health === null
                ? 'Memeriksa...'
                : health.clientConfigured && health.adminConfigured
                  ? 'Terhubung'
                  : health.clientConfigured
                    ? 'Web Aktif · Butuh Admin Key'
                    : 'Belum Dikonfigurasi'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Proyek: <span className="font-mono">farmohub</span> · DB:{' '}
              <span className="font-mono">{health?.databaseId ?? '(default)'}</span>
            </p>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
            <p className="text-xs text-[var(--text-muted)]">Standar Regional</p>
            <p className="mt-1.5 font-mono text-lg font-semibold tabular-nums">IDR · WIB</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Bahasa Indonesia · Asia/Jakarta
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
