'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { cn } from '@/utils/format';

type ToastTone = 'success' | 'warning' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

type ToastInput = Omit<ToastItem, 'id'>;

interface PushToastFn {
  (toast: ToastInput): void;
  (tone: ToastTone, title: string, description?: string): void;
}

interface ToastContextValue {
  pushToast: PushToastFn;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (first: ToastInput | ToastTone, title?: string, description?: string) => {
      const toast: ToastInput =
        typeof first === 'string'
          ? { tone: first, title: title ?? '', description }
          : first;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => removeToast(id), 5000);
    },
    [removeToast]
  ) as PushToastFn;

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5"
      >
        {toasts.map((item) => {
          const Icon =
            item.tone === 'success'
              ? CheckCircle2
              : item.tone === 'warning'
                ? AlertTriangle
                : item.tone === 'error'
                  ? XCircle
                  : Info;

          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-3.5 text-sm shadow-lg dark:bg-[#0C261E]',
                item.tone === 'success' && 'border-[#6D9773]/40 text-[#0C2920] dark:text-[#F0F5F1]',
                item.tone === 'warning' && 'border-[#BB8A52]/50 text-[#0C2920] dark:text-[#F0F5F1]',
                item.tone === 'error' && 'border-red-500/40 text-[#0C2920] dark:text-[#F0F5F1]',
                item.tone === 'info' && 'border-[#0C3B2E]/20 text-[#0C2920] dark:border-[#C7D9CB]/20 dark:text-[#F0F5F1]'
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  item.tone === 'success' && 'text-[#426448] dark:text-[#9FC0A7]',
                  item.tone === 'warning' && 'text-[#9F713E] dark:text-[#D8B588]',
                  item.tone === 'error' && 'text-red-600 dark:text-red-400',
                  item.tone === 'info' && 'text-[#0C3B2E] dark:text-[#6D9773]'
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs text-[#3F584E] dark:text-[#B9CCC0]">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => removeToast(item.id)}
                className="rounded-md p-1 text-[#5D746B] hover:bg-[#0C3B2E]/8 dark:text-[#88A394] dark:hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast harus digunakan di dalam ToastProvider');
  }
  return ctx;
}
