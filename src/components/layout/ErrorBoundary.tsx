'use client';

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan antarmuka yang tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[FARMO HUB ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] p-6">
          <div className="w-full max-w-lg rounded-2xl border border-[#0C3B2E]/15 bg-white p-6 dark:border-[#C7D9CB]/15 dark:bg-[#0C261E]">
            <div className="flex items-center gap-3 text-red-700 dark:text-red-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="text-base font-semibold">Terjadi Kendala Aplikasi</h2>
            </div>
            <p className="mt-3 text-sm text-[#3F584E] dark:text-[#B9CCC0]">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 h-10 rounded-lg bg-[#BB8A52] px-4 text-sm font-medium text-white hover:bg-[#a67844]"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
