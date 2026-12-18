'use client';

import { cn } from '@/utils/format';

interface GoogleSignInButtonProps {
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
}

export function GoogleSignInButton({
  onClick,
  isLoading = false,
  disabled = false,
  label = 'Masuk dengan Google',
  className,
}: GoogleSignInButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex h-11 w-full items-center justify-center gap-3 rounded-lg border border-[#0C3B2E]/20 bg-white px-5 text-sm font-semibold text-[#1F1F1F] transition-[background-color,border-color,transform] duration-150 hover:border-[#0C3B2E]/40 hover:bg-[#F7FAF7] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BB8A52] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#C7D9CB]/25 dark:bg-[#0C261E] dark:text-[#F0F5F1] dark:hover:bg-[#113328]',
        className
      )}
    >
      {isLoading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#0C3B2E] border-t-transparent dark:border-[#9FC0A7]"
        />
      ) : (
        <svg
          width="18"
          height="18"
          viewBox="0 0 48 48"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </svg>
      )}
      <span className="whitespace-nowrap">{isLoading ? 'Memverifikasi akun...' : label}</span>
    </button>
  );
}
