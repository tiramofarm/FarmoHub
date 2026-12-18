import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type {
  SparkQuotaAlertLevel,
  SparkQuotaDailyCounter,
  SparkQuotaEvaluation,
} from '@/types/rbac';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatIDR(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumberID(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

export function formatDateJakarta(isoString: string, withTime = true): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(date);
}

export function getJakartaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function slugifyTenantName(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
}

// Firebase Spark Plan daily free-tier limits (Standard/Enterprise baseline conservative caps)
export const SPARK_LIMITS = {
  DAILY_READS: 50_000,
  DAILY_WRITES: 20_000,
  DAILY_DELETES: 20_000,
  STORAGE_BYTES: 1_073_741_824, // 1 GiB
} as const;

export function classifySparkThreshold(percent: number): SparkQuotaAlertLevel {
  if (percent >= 95) return 'danger_95';
  if (percent >= 85) return 'critical_85';
  if (percent >= 75) return 'warn_75';
  if (percent >= 60) return 'warn_60';
  return 'normal';
}

const LEVEL_RANK: Record<SparkQuotaAlertLevel, number> = {
  normal: 0,
  warn_60: 1,
  warn_75: 2,
  critical_85: 3,
  danger_95: 4,
};

export function evaluateSparkQuota(counter: SparkQuotaDailyCounter): SparkQuotaEvaluation {
  const readPct = Math.min(100, Math.round((counter.estimatedReads / SPARK_LIMITS.DAILY_READS) * 1000) / 10);
  const writePct = Math.min(100, Math.round((counter.estimatedWrites / SPARK_LIMITS.DAILY_WRITES) * 1000) / 10);
  const deletePct = Math.min(100, Math.round((counter.estimatedDeletes / SPARK_LIMITS.DAILY_DELETES) * 1000) / 10);
  const storagePct = Math.min(
    100,
    Math.round((counter.estimatedStorageBytes / SPARK_LIMITS.STORAGE_BYTES) * 1000) / 10
  );

  const reads = {
    used: counter.estimatedReads,
    limit: SPARK_LIMITS.DAILY_READS,
    percent: readPct,
    level: classifySparkThreshold(readPct),
  };
  const writes = {
    used: counter.estimatedWrites,
    limit: SPARK_LIMITS.DAILY_WRITES,
    percent: writePct,
    level: classifySparkThreshold(writePct),
  };
  const deletes = {
    used: counter.estimatedDeletes,
    limit: SPARK_LIMITS.DAILY_DELETES,
    percent: deletePct,
    level: classifySparkThreshold(deletePct),
  };
  const storage = {
    usedBytes: counter.estimatedStorageBytes,
    limitBytes: SPARK_LIMITS.STORAGE_BYTES,
    percent: storagePct,
    level: classifySparkThreshold(storagePct),
  };

  const levels: SparkQuotaAlertLevel[] = [reads.level, writes.level, deletes.level, storage.level];
  const highestLevel = levels.reduce<SparkQuotaAlertLevel>(
    (acc, cur) => (LEVEL_RANK[cur] > LEVEL_RANK[acc] ? cur : acc),
    'normal'
  );

  let recommendation =
    'Penggunaan kuota Firebase Spark dalam batas aman. Tetap gunakan pagination dan hindari pembacaan berulang.';
  if (highestLevel === 'warn_60') {
    recommendation =
      'Peringatan 60%: Pemakaian harian mulai meningkat. Pantau tenant dengan aktivitas tinggi dan optimalkan filter tanggal.';
  } else if (highestLevel === 'warn_75') {
    recommendation =
      'Peringatan 75%: Kurangi operasi ekspor massal yang tidak mendesak dan jadwalkan backup di luar jam operasional puncak.';
  } else if (highestLevel === 'critical_85') {
    recommendation =
      'Kritis 85%: Mendekati batas harian Spark. Prioritaskan transaksi inti dan lakukan backup ke Google Drive tenant. Data keuangan tidak pernah dihapus otomatis.';
  } else if (highestLevel === 'danger_95') {
    recommendation =
      'Batas 95%+: Kuota harian Firebase Spark hampir habis. Operasi tulis dapat dihentikan oleh Firestore hingga reset harian (00:00 Pasifik / 14:00 WIB).';
  }

  const topTenants = Object.entries(counter.byTenant ?? {})
    .map(([tenantId, stats]) => ({
      tenantId,
      operations: stats.reads + stats.writes + stats.deletes,
    }))
    .sort((a, b) => b.operations - a.operations)
    .slice(0, 5);

  return {
    date: counter.date,
    reads,
    writes,
    deletes,
    storage,
    highestLevel,
    recommendation,
    topTenants,
  };
}
