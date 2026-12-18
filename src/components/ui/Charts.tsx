'use client';

import { formatIDR, formatNumberID } from '@/utils/format';

export function RevenueExpenseBarChart({
  data,
}: {
  data: Array<{ month: string; revenue: number; expense: number }>;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-[var(--text-muted)]">
        Belum ada transaksi jurnal untuk membentuk grafik tren bulanan.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [Math.max(0, d.revenue), Math.max(0, d.expense)])
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-[11px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#6D9773]" />
          Pendapatan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#BB8A52]" />
          Beban (COGS + OPEX)
        </span>
      </div>
      <div className="grid h-48 grid-cols-6 items-end gap-3 border-b border-[var(--border-hairline)] pb-2 pt-4">
        {data.map((row) => {
          const revH = Math.max(4, Math.round((Math.max(0, row.revenue) / maxVal) * 140));
          const expH = Math.max(4, Math.round((Math.max(0, row.expense) / maxVal) * 140));
          return (
            <div key={row.month} className="flex flex-col items-center gap-1.5">
              <div className="flex h-36 items-end gap-1.5">
                <div
                  title={`Pendapatan ${row.month}: ${formatIDR(row.revenue)}`}
                  className="w-4 rounded-t bg-[#6D9773] transition-all sm:w-5"
                  style={{ height: `${revH}px` }}
                />
                <div
                  title={`Beban ${row.month}: ${formatIDR(row.expense)}`}
                  className="w-4 rounded-t bg-[#BB8A52] transition-all sm:w-5"
                  style={{ height: `${expH}px` }}
                />
              </div>
              <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                {row.month}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function KumbungHarvestChart({
  data,
}: {
  data: Array<{
    kumbungId: string;
    name: string;
    totalHarvestKg: number;
    avgSuccess: number;
    activeBaglogs: number;
    baglogCapacity: number;
  }>;
}) {
  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
        Tambahkan Kumbung & catat panen untuk melihat perbandingan produktivitas kumbung.
      </div>
    );
  }

  const maxKg = Math.max(1, ...data.map((d) => d.totalHarvestKg));

  return (
    <div className="space-y-3">
      {data.map((row) => {
        const pct = Math.min(100, Math.max(4, Math.round((row.totalHarvestKg / maxKg) * 100)));
        return (
          <div key={row.kumbungId} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--text-primary)]">{row.name}</span>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {formatNumberID(row.totalHarvestKg)} kg · Sukses {row.avgSuccess}% ·{' '}
                {formatNumberID(row.activeBaglogs)}/{formatNumberID(row.baglogCapacity)} baglog
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[#0C3B2E] transition-all dark:bg-[#6D9773]"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
