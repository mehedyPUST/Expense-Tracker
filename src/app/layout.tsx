import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DisableNumberInputWheel } from '../components/DisableNumberInputWheel';
import { ThemeInitializer } from '../components/ThemeInitializer';
import './globals.css';

export const metadata: Metadata = {
  title: 'Wafir — Expense Tracker',
  description:
    'A personal expense tracker with bilingual Bengali & English support, cash flow analytics, budgets, savings goals, recurring bills, debts, and full offline PWA support.',
  applicationName: 'Wafir',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Wafir',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Wafir — Expense Tracker',
    description:
      'Track daily expenses, manage monthly budgets, grow savings goals, and monitor cash flow in Bengali and English — even offline.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ebf3f0' },
    { media: '(prefers-color-scheme: dark)', color: '#001118' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Anek+Bangla:wght@400;500;600;700;800&family=Baloo+Da+2:wght@400;500;600;700;800&family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#ebf3f0] text-slate-900 dark:bg-[#001118] dark:text-[#e8f1f2] classic:bg-[#eff0f5] classic:text-[#212121] antialiased">
        <ThemeInitializer />
        <DisableNumberInputWheel />
        <ErrorBoundary>{children}</ErrorBoundary>
      </body>
    </html>
  );
}
