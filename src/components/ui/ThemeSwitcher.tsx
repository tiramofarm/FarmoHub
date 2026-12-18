'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/features/auth/ThemeProvider';
import { cn } from '@/utils/format';
import type { ThemePreference } from '@/types/domain';

const OPTIONS: Array<{ value: ThemePreference; label: string; icon: typeof Sun }> = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Perangkat', icon: Monitor },
];

export function ThemeSwitcher({ authToken }: { authToken?: string | null }) {
  const { preference, setPreference } = useTheme();

  return (
    <div
      role="group"
      aria-label="Pilih mode tampilan"
      className="inline-flex items-center gap-0.5 rounded-lg border border-[#0C3B2E]/15 bg-[#EDF2EE] p-0.5 dark:border-[#C7D9CB]/15 dark:bg-[#071913]"
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = preference === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setPreference(opt.value, authToken)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
              active
                ? 'bg-white text-[#0C3B2E] shadow-xs dark:bg-[#0C3B2E] dark:text-[#F0F5F1]'
                : 'text-[#3F584E] hover:text-[#0C2920] dark:text-[#88A394] dark:hover:text-[#F0F5F1]'
            )}
            aria-pressed={active}
            title={`Tema ${opt.label}`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
