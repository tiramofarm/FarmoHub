import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { ToastProvider } from '@/components/ui/Toast';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ThemeProvider } from '@/features/auth/ThemeProvider';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FARMO HUB — Integrated Mushroom Management System',
  description:
    'Integrated Mushroom Management System — Platform manajemen usaha budidaya jamur multi-tenant berbasis Firebase Spark Only dengan isolasi tenant, RBAC granular, akuntansi terintegrasi, Google Drive per tenant, serta Backup & Restore.',
  openGraph: {
    title: 'FARMO HUB — Integrated Mushroom Management System',
    description:
      'Platform manajemen usaha budidaya jamur multi-tenant berbasis Firebase Spark Only dengan isolasi tenant, RBAC granular, dan Google Drive per tenant.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FARMO HUB — Integrated Mushroom Management System',
    description:
      'Platform manajemen budidaya jamur terintegrasi untuk Tiramo Farm dan workspace eksternal.',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <body className="antialiased">
        <ErrorBoundary>
          <ThemeProvider>
            <ToastProvider>
              <AuthProvider>{children}</AuthProvider>
            </ToastProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
