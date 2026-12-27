import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import Script from 'next/script';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DisableNumberInputWheel } from '../components/DisableNumberInputWheel';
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

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('wafir_theme_mode');var r=document.documentElement;if(t==='dark'){r.classList.add('dark');r.classList.remove('classic');}else if(t==='classic'){r.classList.add('classic');r.classList.remove('dark');}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" suppressHydrationWarning>
      <head>
        <Script id="wafir-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Manrope:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#ebf3f0] text-slate-900 dark:bg-[#001118] dark:text-[#e8f1f2] classic:bg-[#eff0f5] classic:text-[#212121] antialiased">
        <DisableNumberInputWheel />
        <ErrorBoundary>{children}</ErrorBoundary>
      </body>
    </html>
  );
}
