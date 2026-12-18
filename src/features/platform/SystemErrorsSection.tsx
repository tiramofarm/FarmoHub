'use client';

import { useState } from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/AuthProvider';
import type { SystemErrorLog } from '@/types/domain';
import { formatDateJakarta } from '@/utils/format';

interface SystemErrorsSectionProps {
  errors: SystemErrorLog[];
  onRefresh: () => Promise<void>;
}

export function SystemErrorsSection({ errors, onRefresh }: SystemErrorsSectionProps) {
  const { getFreshToken } = useAuth();
  const { pushToast } = useToast();
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = errors.filter((item) =>
    filter === 'all' ? true : item.status === filter
  );

  const handleToggleStatus = async (errorId: string, nextStatus: 'open' | 'resolved') => {
    setBusyId(errorId);
    try {
      const token = await getFreshToken();
      if (!token) throw new Error('Sesi berakhir.');

      const res = await fetch('/api/platform/errors', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ errorId, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || 'Gagal memperbarui status error.');
      }
      pushToast({ title: 'Status error diperbarui', description: json.message, tone: 'success' });
      await onRefresh();
    } catch (err) {
      pushToast({
        title: 'Aksi gagal',
        description: err instanceof Error ? err.message : 'Gagal memperbarui log error.',
        tone: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold">Monitoring Error Sistem</h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Pencatatan error backend secara aman (token & kredensial otomatis disamarkan).
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1 text-xs">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'open', label: 'Terbuka' },
              { id: 'resolved', label: 'Selesai' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                filter === tab.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        {visible.length === 0 ? (
          <EmptyState
            title="Tidak ada error sistem tercatat"
            description="Layanan API dan isolasi database berjalan normal tanpa gangguan pada filter ini."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <th className="py-2.5 pr-4 font-semibold">Waktu (WIB)</th>
                  <th className="py-2.5 pr-4 font-semibold">Modul & Kode</th>
                  <th className="py-2.5 pr-4 font-semibold">Tenant</th>
                  <th className="py-2.5 pr-4 font-semibold">Ringkasan Aman</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 text-right font-semibold">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {visible.map((err) => (
                  <tr key={err.id} className="hover:bg-[var(--bg-subtle)]/50">
                    <td className="py-3 pr-4 font-mono whitespace-nowrap text-[var(--text-muted)]">
                      {formatDateJakarta(err.createdAt)}
                    </td>
                    <td className="py-3 pr-4 font-mono">
                      {err.module} · {err.code}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[var(--text-muted)]">
                      {err.tenantId || 'global'}
                    </td>
                    <td className="py-3 pr-4 max-w-md text-[var(--text-secondary)]">
                      {err.safeMessage}
                    </td>
                    <td className="py-3 pr-4 font-mono uppercase">
                      {err.status === 'open' ? 'Terbuka' : 'Selesai'}
                    </td>
                    <td className="py-3 text-right">
                      {err.status === 'open' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          isLoading={busyId === err.id}
                          onClick={() => handleToggleStatus(err.id, 'resolved')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tandai Selesai
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={busyId === err.id}
                          onClick={() => handleToggleStatus(err.id, 'open')}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Buka Ulang
                        </Button>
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
  );
}
