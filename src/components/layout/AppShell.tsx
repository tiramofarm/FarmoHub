'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Info,
  LogOut,
  Menu,
  ShieldCheck,
  Sprout,
  X,
} from 'lucide-react';
import { ThemeSwitcher } from '@/components/ui/ThemeSwitcher';
import { useAuth } from '@/features/auth/AuthProvider';
import { cn } from '@/utils/format';

export interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  active?: boolean;
  disabled?: boolean;
  phaseHint?: string;
  onClick?: () => void;
}

interface AppShellProps {
  breadcrumb: string[];
  workspaceName: string;
  workspaceSubtitle: string;
  navItems: NavItem[];
  primaryAction?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  breadcrumb,
  workspaceName,
  workspaceSubtitle,
  navItems,
  primaryAction,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const { session, idToken, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut();
    router.push('/');
  };

  const availableTenants = session?.tenants ?? [];
  const hasMultipleWorkspaces = availableTenants.length > 1;
  const maintenanceNotice = session?.platform.maintenanceNotice?.trim() || '';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0C3B2E] text-[#F0F5F1]">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6D9773]/25 text-[#9FC0A7]">
            <Sprout className="h-4 w-4" />
          </span>
          <span className="text-base font-bold tracking-tight text-white">FARMO HUB</span>
        </Link>
        <button
          type="button"
          aria-label="Tutup navigasi"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Active Workspace Context + Multi-Workspace Switcher */}
      <div className="relative border-b border-white/10 px-5 py-4">
        <p className="text-xs font-medium text-[#9FC0A7]">Workspace Aktif</p>
        {hasMultipleWorkspaces ? (
          <>
            <button
              type="button"
              onClick={() => setSwitcherOpen((prev) => !prev)}
              className="mt-1 flex w-full items-center justify-between gap-2 rounded-lg bg-white/6 px-2.5 py-2 text-left transition-colors hover:bg-white/10"
              aria-expanded={switcherOpen}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{workspaceName}</p>
                <p className="truncate text-xs text-white/65">{workspaceSubtitle}</p>
              </div>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-white/70 transition-transform',
                  switcherOpen && 'rotate-180'
                )}
              />
            </button>

            {switcherOpen ? (
              <div className="mt-2 rounded-lg border border-white/15 bg-[#07241C] p-1.5 shadow-lg">
                <p className="px-2 py-1 text-[11px] font-medium text-[#9FC0A7]">
                  Pindah Workspace Terisolasi
                </p>
                <div className="mt-0.5 space-y-0.5">
                  {availableTenants.map((tenant) => (
                    <Link
                      key={tenant.tenantId}
                      href={`/workspace?tenant=${encodeURIComponent(tenant.tenantId)}`}
                      onClick={() => {
                        setSwitcherOpen(false);
                        setMobileOpen(false);
                      }}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <span className="truncate font-medium">{tenant.businessName}</span>
                      <span className="font-mono text-[10px] text-white/50">
                        {tenant.tenantId}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <>
            <p className="mt-1 truncate text-sm font-semibold text-white">{workspaceName}</p>
            <p className="mt-0.5 truncate text-xs text-white/65">{workspaceSubtitle}</p>
          </>
        )}
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navigasi utama">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isCurrent = item.active ?? pathname === item.href;
            if (item.disabled) {
              return (
                <li key={item.label}>
                  <div
                    className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-white/40"
                    title={item.phaseHint || 'Akan hadir pada fase berikutnya'}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.phaseHint ? (
                      <span className="font-mono text-[11px] text-white/35">
                        {item.phaseHint}
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            }

            if (item.onClick) {
              return (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => {
                      item.onClick?.();
                      setMobileOpen(false);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors',
                      isCurrent
                        ? 'bg-[#6D9773]/25 text-white'
                        : 'text-white/75 hover:bg-white/8 hover:text-white'
                    )}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className={cn(isCurrent ? 'text-[#D8B588]' : 'text-[#9FC0A7]')}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                  </button>
                </li>
              );
            }

            return (
              <li key={item.label}>
                <Link
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    isCurrent
                      ? 'bg-[#6D9773]/25 text-white'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span className={cn(isCurrent ? 'text-[#D8B588]' : 'text-[#9FC0A7]')}>
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Quick Switcher & User Footer */}
      <div className="border-t border-white/10 p-4 space-y-3">
        {session?.user.isPlatformOwner ? (
          <Link
            href={pathname.startsWith('/platform') ? '/workspace?tenant=tiramo-farm' : '/platform'}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-between rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-[#D8B588] transition-colors hover:bg-white/10"
          >
            <span className="flex items-center gap-2 truncate">
              {pathname.startsWith('/platform') ? (
                <>
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Ke Workspace Tiramo Farm</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Platform Command Center</span>
                </>
              )}
            </span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {session?.user.displayName || 'Pengguna'}
            </p>
            <p className="truncate text-[11px] text-white/60">{session?.user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Keluar"
            aria-label="Keluar dari akun"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden w-[260px] shrink-0 lg:block">
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-[272px] max-w-[85vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar: Clean 3-Zone Contract */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              {breadcrumb.map((crumb, index) => (
                <span key={crumb} className="flex min-w-0 items-center gap-2">
                  {index > 0 ? (
                    <span aria-hidden="true" className="text-[var(--text-muted)]">
                      /
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      'truncate',
                      index === breadcrumb.length - 1
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                    )}
                  >
                    {crumb}
                  </span>
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitcher authToken={idToken} />
            {primaryAction}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {maintenanceNotice ? (
            <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-[#BB8A52]/40 bg-[#BB8A52]/10 p-3.5 text-xs text-[var(--text-primary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#9F713E] dark:text-[#D8B588]" />
              <p>{maintenanceNotice}</p>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  );
}
