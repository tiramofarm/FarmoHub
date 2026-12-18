'use client';

import type { ReactNode } from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { cn } from '@/utils/format';

export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[#0C3B2E]/20 bg-white/70 px-6 py-12 text-center dark:border-[#C7D9CB]/20 dark:bg-[#0C261E]/60',
        className
      )}
    >
      <Inbox className="h-8 w-8 text-[#6D9773]" aria-hidden="true" />
      <h3 className="mt-3 text-base font-semibold text-[#0C2920] dark:text-[#F0F5F1]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-sm text-[#3F584E] dark:text-[#B9CCC0]">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Gagal memuat data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-4 rounded-xl border border-red-500/30 bg-red-50/70 p-5 sm:flex-row sm:items-center dark:bg-red-950/25"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
        <div>
          <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">{title}</h3>
          <p className="mt-1 text-sm text-red-800/90 dark:text-red-300/90">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="h-9 shrink-0 rounded-lg border border-red-700/30 bg-white px-4 text-xs font-semibold text-red-800 hover:bg-red-50 dark:border-red-400/30 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-950/40"
        >
          Coba Lagi
        </button>
      ) : null}
    </div>
  );
}

export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-2.5" aria-label="Memuat data">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="h-11 w-full animate-pulse rounded-lg bg-[#0C3B2E]/8 dark:bg-white/8"
        />
      ))}
    </div>
  );
}
