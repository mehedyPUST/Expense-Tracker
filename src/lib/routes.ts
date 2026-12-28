export type TabKey =
  | 'overview'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'debts'
  | 'receivables'
  | 'loans'
  | 'shopping'
  | 'settings'
  | 'admin';

export const TAB_PATHS: Record<TabKey, string> = {
  overview: '/',
  transactions: '/transactions',
  analytics: '/analytics',
  budgets: '/budgets',
  goals: '/goals',
  recurring: '/recurring',
  debts: '/debts',
  receivables: '/receivables',
  loans: '/loans',
  shopping: '/shopping',
  settings: '/settings',
  admin: '/admin',
};

const PATH_TO_TAB: Record<string, TabKey> = {
  '/': 'overview',
  '/overview': 'overview',
  '/transactions': 'transactions',
  '/analytics': 'analytics',
  '/budgets': 'budgets',
  '/goals': 'goals',
  '/recurring': 'recurring',
  '/debts': 'debts',
  '/receivables': 'receivables',
  '/loans': 'loans',
  '/shopping': 'shopping',
  '/settings': 'settings',
  '/admin': 'admin',
};

export function getTabFromPathname(pathname: string | null | undefined): TabKey {
  if (!pathname) return 'overview';
  const normalized = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return PATH_TO_TAB[normalized] ?? 'overview';
}

export function isTabKey(value: string | null | undefined): value is TabKey {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(TAB_PATHS, value);
}

export type AppThemeMode = 'light' | 'dark' | 'classic';

export const THEME_STORAGE_KEY = 'wafir_theme_mode';

export function readStoredThemeMode(fallback: AppThemeMode = 'light'): AppThemeMode {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'classic') return saved;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveThemeMode(mode: AppThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function applyThemeModeToDom(mode: AppThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.classList.toggle('classic', mode === 'classic');

  const metaColor = mode === 'dark' ? '#001118' : mode === 'classic' ? '#eff0f5' : '#ebf3f0';
  let meta = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = metaColor;
}
