'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { ThemePreference } from '@/types/domain';

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setPreference: (next: ThemePreference, persistToken?: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = 'farmo-hub-theme-preference';

function applyThemeClass(pref: ThemePreference): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved: 'light' | 'dark' =
    pref === 'system' ? (prefersDark ? 'dark' : 'light') : pref;

  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  return resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) as ThemePreference | null;
    const initial: ThemePreference =
      saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
    setPreferenceState(initial);
    setResolvedTheme(applyThemeClass(initial));

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      const current = (window.localStorage.getItem(STORAGE_KEY) as ThemePreference | null) || 'system';
      if (current === 'system') {
        setResolvedTheme(applyThemeClass('system'));
      }
    };
    media.addEventListener('change', handleMediaChange);
    return () => media.removeEventListener('change', handleMediaChange);
  }, []);

  const setPreference = useCallback(
    (next: ThemePreference, persistToken?: string | null) => {
      setPreferenceState(next);
      window.localStorage.setItem(STORAGE_KEY, next);
      setResolvedTheme(applyThemeClass(next));

      if (persistToken) {
        fetch('/api/users/theme', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${persistToken}`,
          },
          body: JSON.stringify({ themePreference: next }),
        }).catch(() => {
          // Non-blocking account preference sync
        });
      }
    },
    []
  );

  return (
    <ThemeContext.Provider value={{ preference, resolvedTheme, setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme harus digunakan di dalam ThemeProvider');
  }
  return ctx;
}
