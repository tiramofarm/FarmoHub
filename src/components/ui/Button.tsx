'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils/format';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#BB8A52] text-white hover:bg-[#a67844] active:scale-[0.99] focus-visible:ring-[#BB8A52]',
  secondary:
    'bg-[#0C3B2E] text-white hover:bg-[#135342] dark:bg-[#6D9773] dark:text-[#071913] dark:hover:bg-[#7fa885] active:scale-[0.99] focus-visible:ring-[#6D9773]',
  outline:
    'border border-[#0C3B2E]/20 dark:border-[#C7D9CB]/20 bg-white dark:bg-[#0C261E] text-[#0C2920] dark:text-[#F0F5F1] hover:bg-[#EDF2EE] dark:hover:bg-[#113328] focus-visible:ring-[#6D9773]',
  ghost:
    'text-[#3F584E] dark:text-[#B9CCC0] hover:bg-[#0C3B2E]/8 dark:hover:bg-white/8 hover:text-[#0C2920] dark:hover:text-white focus-visible:ring-[#6D9773]',
  danger:
    'bg-red-700 text-white hover:bg-red-800 active:scale-[0.99] focus-visible:ring-red-600',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 transition-[background-color,color,transform,opacity] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:cursor-not-allowed disabled:opacity-55',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {isLoading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}
