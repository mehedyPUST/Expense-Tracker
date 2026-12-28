import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Wafir — Expense Tracker',
    short_name: 'Wafir',
    description:
      'Bilingual Bengali & English personal expense tracker with budgets, savings goals, debts, recurring bills, and full offline support.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#f4f6f5',
    theme_color: '#17634a',
    categories: ['finance', 'productivity', 'utilities'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Add Expense',
        short_name: 'Add',
        description: 'Quickly log a new expense or income',
        url: '/?action=add',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Transactions',
        short_name: 'Ledger',
        description: 'View and search all transactions',
        url: '/transactions',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Budgets',
        short_name: 'Budgets',
        description: 'Check monthly budget progress',
        url: '/budgets',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
      },
      {
        name: 'Analytics',
        short_name: 'Analytics',
        description: 'Inspect cash flow and spending trends',
        url: '/analytics',
        icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
      },
    ],
  };
}
