'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  HandCoins,
  Home,
  ListOrdered,
  LogOut,
  Menu,
  Moon,
  Palette,
  PieChart,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AnalyticsResponse,
  AppSettings,
  Budget,
  DebtEntry,
  HealthStatus,
  RecurringRule,
  SavingsGoal,
  ShoppingItem,
  Transaction,
  TransactionType,
} from './types';
import { api, clearAllClientCaches } from './lib/api';
import { downloadTransactionsCsv, getPreviousMonth } from './lib/analytics';
import { COPY } from './lib/i18n';
import {
  formatMoney,
  formatMonthLabel,
  getCurrentMonth,
  getRecentMonthOptions,
  getTodayDate,
} from './lib/format';
import {
  BALANCE_ADJUSTMENT_CATEGORY,
  OPENING_BALANCE_CATEGORY,
} from './lib/wallets';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { AnalyticsView } from './components/AnalyticsView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { RecurringView } from './components/RecurringView';
import { DebtsView } from './components/DebtsView';
import { ShoppingView } from './components/ShoppingView';
import { SettingsView } from './components/SettingsView';
import { AdminView } from './components/AdminView';
import { TransactionModal } from './components/TransactionModal';
import {
  RecurringRecordModal,
  type RecurringRecordOverrides,
} from './components/RecurringRecordModal';
import {
  WalletManagerModal,
  type WalletAdjustment,
} from './components/WalletManagerModal';
import {
  OnboardingWizard,
  type OnboardingCompletePayload,
} from './components/OnboardingWizard';
import {
  readLocalOnboardingDone,
  writeLocalOnboardingDone,
} from './lib/onboarding';
import { CommandPalette } from './components/CommandPalette';
import { UndoToast } from './components/UndoToast';
import { AuthGate } from './components/AuthGate';
import { PullToRefresh } from './components/PullToRefresh';
import { MobileNavDrawer } from './components/MobileNavDrawer';
import { PWAManager } from './components/PWAManager';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import {
  applyThemeModeToDom,
  getTabFromPathname,
  isTabKey,
  readStoredThemeMode,
  saveThemeMode,
  TAB_PATHS,
  type AppThemeMode,
  type TabKey,
} from './lib/routes';
import {
  countsFromSnapshot,
  getDriveAutoBackupPref,
  syncMyDirectoryEntry,
  type DirectoryRole,
} from './lib/adminDirectory';
import {
  getCachedDriveAccessToken,
  initGoogleAuth,
  isVerifiedAdmin,
  signInWithGoogle,
  signOutGoogle,
  type GoogleUser,
} from './lib/googleAuth';

const PROFILE_AVATAR = '/images/user_profile_avatar.jpg';

const FALLBACK_SETTINGS: AppSettings = {
  language: 'bn',
  currency: 'BDT',
  theme: 'light',
  profileName: 'Wafir User',
  monthlyIncomeGoal: 95000,
  accounts: ['Cash', 'bKash', 'Nagad', 'Bank', 'Card'],
  expenseCategories: [
    'Food',
    'Groceries',
    'Rent',
    'Transport',
    'Utilities',
    'Health',
    'Shopping',
    'Education',
    'Charity',
    'Family',
  ],
  incomeCategories: ['Salary', 'Freelance', 'Business', 'Gift', 'Bonus', 'Other'],
};

export default function App() {
  const pathname = usePathname();
  const router = useRouter();
  const activeTab: TabKey = getTabFromPathname(pathname);
  const navigateToTab = useCallback(
    (tab: TabKey) => {
      const target = TAB_PATHS[tab];
      if (pathname !== target) {
        router.push(target);
      }
    },
    [pathname, router]
  );

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [themeMode, setThemeMode] = useState<AppThemeMode>('light');
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [analyticsRange, setAnalyticsRange] = useState<6 | 12>(6);

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
  const [allTx, setAllTx] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [budgetDaysRemaining, setBudgetDaysRemaining] = useState(1);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [recurring, setRecurring] = useState<RecurringRule[]>([]);
  const [debts, setDebts] = useState<DebtEntry[]>([]);
  const [debtTotals, setDebtTotals] = useState({ totalLent: 0, totalBorrowed: 0, net: 0 });
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [toastState, setToastState] = useState<{
    id: number;
    message: string;
    undo?: () => void;
  } | null>(null);
  const toastIdRef = useRef(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Google Auth state (persisted across reloads via Firebase Auth)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [accountSuspended, setAccountSuspended] = useState(false);
  const [accountRole, setAccountRole] = useState<DirectoryRole>('user');

  const [modalOpen, setModalOpen] = useState(false);
  const [walletManagerOpen, setWalletManagerOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingMode, setOnboardingMode] = useState<'first-run' | 'edit'>('first-run');
  const onboardingCheckedRef = useRef(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalPrefill, setModalPrefill] = useState<
    Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>> | null
  >(null);
  const [overviewRecordingRule, setOverviewRecordingRule] =
    useState<RecurringRule | null>(null);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [commandOpen, setCommandOpen] = useState(false);
  const [txDrill, setTxDrill] = useState<{ category: string; account: string }>({
    category: 'all',
    account: 'all',
  });
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem('artho_privacy') === 'true') {
        setPrivacyMode(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const togglePrivacy = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('artho_privacy', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const t = COPY[settings.language];
  const monthOptions = getRecentMonthOptions(12);
  const effectiveBudgetMonth =
    selectedMonth === 'all' ? getCurrentMonth() : selectedMonth;

  const showToast = useCallback((message: string, undo?: () => void) => {
    toastIdRef.current += 1;
    setToastState({ id: toastIdRef.current, message, undo });
  }, []);

  const dismissToast = useCallback(() => {
    setToastState(null);
  }, []);

  // Restore stored 3-way theme mode and sidebar collapse preference
  useEffect(() => {
    const stored = readStoredThemeMode('light');
    setThemeMode(stored);
    applyThemeModeToDom(stored);
    try {
      if (window.localStorage.getItem('wafir_sidebar_collapsed') === 'true') {
        setSidebarCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Apply Tailwind v4 `.dark` / `.classic` classes, theme-color meta, and <html lang>
  useEffect(() => {
    applyThemeModeToDom(themeMode);
    document.documentElement.lang = settings.language;
  }, [themeMode, settings.language]);

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('wafir_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Handle legacy ?tab= and PWA shortcut ?action=add query params once on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const actionParam = params.get('action');
    if (tabParam && isTabKey(tabParam)) {
      params.delete('tab');
      const nextSearch = params.toString();
      const target = TAB_PATHS[tabParam] + (nextSearch ? `?${nextSearch}` : '');
      router.replace(target);
    }
    if (actionParam === 'add') {
      setEditingTx(null);
      setModalInitialType('expense');
      setModalOpen(true);
      params.delete('action');
      const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
      window.history.replaceState({}, '', cleanUrl);
    }
  }, [router]);

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [
        loadedSettings,
        loadedHealth,
        loadedAnalytics,
        loadedTx,
        loadedAllTx,
        loadedBudgets,
        loadedGoals,
        loadedRecurring,
        loadedDebts,
        loadedShopping,
      ] = await Promise.all([
        api.getSettings(),
        api.health(),
        api.getAnalytics(selectedMonth, analyticsRange),
        api.listTransactions({ month: selectedMonth, sort: 'date_desc' }),
        api.listTransactions({ month: 'all', sort: 'date_desc' }),
        api.listBudgets(effectiveBudgetMonth),
        api.listGoals(),
        api.listRecurring(),
        api.listDebts(),
        api.listShopping(),
      ]);
      setSettings(loadedSettings);
      const storedTheme = readStoredThemeMode(loadedSettings.theme);
      setThemeMode(storedTheme);
      applyThemeModeToDom(storedTheme);
      setHealth(loadedHealth);
      setAnalytics(loadedAnalytics);
      setRecentTx(loadedTx.items);
      setAllTx(loadedAllTx.items);
      setBudgets(loadedBudgets.items);
      setBudgetDaysRemaining(loadedBudgets.daysRemaining);
      setGoals(loadedGoals.items);
      setRecurring(loadedRecurring.items);
      setDebts(loadedDebts.items);
      setDebtTotals(loadedDebts.totals);
      setShoppingItems(loadedShopping.items);
      setRefreshToken((n) => n + 1);

      if (!onboardingCheckedRef.current) {
        onboardingCheckedRef.current = true;
        const hasAnyData =
          loadedAllTx.items.length > 0 ||
          loadedBudgets.items.length > 0 ||
          loadedGoals.items.length > 0 ||
          loadedRecurring.items.length > 0 ||
          loadedDebts.items.length > 0 ||
          loadedShopping.items.length > 0;
        const uid = googleUser?.uid;
        if (hasAnyData) {
          if (uid) writeLocalOnboardingDone(uid);
        } else if (
          uid &&
          !loadedSettings.onboardingCompleted &&
          !readLocalOnboardingDone(uid)
        ) {
          setOnboardingMode('first-run');
          setOnboardingOpen(true);
        }
      }

      // Non-blocking sync of basic non-personal metadata & aggregate record counts
      void api
        .exportSnapshot()
        .then((snapshot) =>
          syncMyDirectoryEntry(
            countsFromSnapshot(snapshot),
            getDriveAutoBackupPref() && Boolean(getCachedDriveAccessToken())
          )
        )
        .then(({ status, role }) => {
          setAccountRole(role);
          setAccountSuspended(status === 'disabled' && !isVerifiedAdmin(googleUser));
        })
        .catch(() => {
          // ignore background metadata sync failure
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the server');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, analyticsRange, effectiveBudgetMonth, googleUser]);

  const handleManualRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await loadAll();
      showToast(settings.language === 'bn' ? 'ডেটা রিফ্রেশ হয়েছে।' : 'Data refreshed.');
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, loadAll, settings.language, showToast]);

  const refreshCore = useCallback(async () => {
    const [loadedAnalytics, loadedTx, loadedAllTx, loadedBudgets] = await Promise.all([
      api.getAnalytics(selectedMonth, analyticsRange),
      api.listTransactions({ month: selectedMonth, sort: 'date_desc' }),
      api.listTransactions({ month: 'all', sort: 'date_desc' }),
      api.listBudgets(effectiveBudgetMonth),
    ]);
    setAnalytics(loadedAnalytics);
    setRecentTx(loadedTx.items);
    setAllTx(loadedAllTx.items);
    setBudgets(loadedBudgets.items);
    setBudgetDaysRemaining(loadedBudgets.daysRemaining);
    setRefreshToken((n) => n + 1);
  }, [selectedMonth, analyticsRange, effectiveBudgetMonth]);

  const refreshGoals = useCallback(async () => {
    const res = await api.listGoals();
    setGoals(res.items);
  }, []);

  const refreshRecurring = useCallback(async () => {
    const res = await api.listRecurring();
    setRecurring(res.items);
  }, []);

  const refreshDebts = useCallback(async () => {
    const res = await api.listDebts();
    setDebts(res.items);
    setDebtTotals(res.totals);
  }, []);

  const refreshShopping = useCallback(async () => {
    const res = await api.listShopping();
    setShoppingItems(res.items);
  }, []);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser) => {
        setGoogleUser(signedInUser);
        setAvatarFailed(false);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        clearAllClientCaches();
        setAccountSuspended(false);
        setAccountRole('user');
        setGoogleUser(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (needsAuth) {
      hasLoadedRef.current = false;
      onboardingCheckedRef.current = false;
      return;
    }
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      void loadAll();
    } else {
      void refreshCore().catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to reach the server');
      });
    }
  }, [needsAuth, loadAll, refreshCore]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogle();
      setGoogleUser(result.user);
      setAvatarFailed(false);
      setNeedsAuth(false);
      setIsCheckingAuth(false);
      showToast(
        settings.language === 'bn'
          ? 'Google অ্যাকাউন্টে সাইন ইন সম্পন্ন হয়েছে।'
          : 'Signed in with Google.'
      );
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice(
          settings.language === 'bn'
            ? 'সাইন-ইন পপ-আপটি বন্ধ হয়ে গেছে। সম্পন্ন করতে আবার সাইন-ইন বোতামে ক্লিক করুন।'
            : 'Sign-in pop-up was closed before finishing. Click sign in to try again.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthNotice(
          settings.language === 'bn'
            ? 'ব্রাউজার পপ-আপটি ব্লক করেছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
            : 'Your browser blocked the sign-in pop-up. Please allow pop-ups and try again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        console.error('Google sign-in failed:', err);
        const host = window.location.hostname;
        setAuthNotice(
          settings.language === 'bn'
            ? `এই ডোমেইন (${host}) এখনো Firebase Authorized Domains-এ যুক্ত নেই। Firebase সেটআপ সম্পন্ন করুন বা কনসোলে ডোমেইনটি যোগ করুন।`
            : `This domain (${host}) is not authorized for Firebase sign-in yet. Complete Firebase setup or add it under Authorized Domains in Firebase Console.`
        );
      } else {
        console.error('Google sign-in failed:', err);
        setAuthNotice(
          settings.language === 'bn'
            ? 'সাইন-ইন করা যায়নি। দয়া করে আবার চেষ্টা করুন।'
            : 'Could not complete sign-in. Please try again.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [settings.language, showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    clearAllClientCaches();
    await signOutGoogle();
    hasLoadedRef.current = false;
    onboardingCheckedRef.current = false;
    setAccountSuspended(false);
    setAccountRole('user');
    setGoogleUser(null);
    setNeedsAuth(true);
    navigateToTab('overview');
    setMobileNavOpen(false);
    setModalOpen(false);
    setWalletManagerOpen(false);
    setOnboardingOpen(false);
    setEditingTx(null);
    setModalPrefill(null);
    setOverviewRecordingRule(null);
    setCommandOpen(false);
  }, [navigateToTab]);

  // Keyboard shortcuts: Ctrl/Cmd+K for Command Palette, N to quickly log an expense
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCheckingAuth || needsAuth || accountSuspended) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput || modalOpen || walletManagerOpen || onboardingOpen || overviewRecordingRule || commandOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingTx(null);
        setModalPrefill(null);
        setModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCheckingAuth, needsAuth, accountSuspended, modalOpen, walletManagerOpen, onboardingOpen, overviewRecordingRule, commandOpen]);

  // Prevent background page scrolling while overlays are open
  useEffect(() => {
    if (!modalOpen && !commandOpen && !mobileNavOpen && !onboardingOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen, commandOpen, mobileNavOpen, onboardingOpen]);

  const handleOpenAdd = () => {
    setEditingTx(null);
    setModalPrefill(null);
    setModalInitialType('expense');
    setModalOpen(true);
  };

  const handleOpenTransfer = () => {
    setEditingTx(null);
    setModalPrefill(null);
    setModalInitialType('transfer');
    setModalOpen(true);
  };

  const handleOpenEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setModalPrefill(null);
    setModalOpen(true);
  };

  const stepMonth = (delta: -1 | 1) => {
    if (selectedMonth === 'all') {
      setSelectedMonth(getCurrentMonth());
      return;
    }
    const idx = monthOptions.indexOf(selectedMonth);
    if (idx === -1) return;
    // monthOptions is newest-first: -1 goes older (idx + 1), +1 goes newer (idx - 1)
    const nextIdx = delta === -1 ? idx + 1 : idx - 1;
    if (nextIdx >= 0 && nextIdx < monthOptions.length) {
      setSelectedMonth(monthOptions[nextIdx]);
    }
  };

  const handleCreateTx = async (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    await api.createTransaction(data);
  };

  const handleQuickCreate = async (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    await api.createTransaction(data);
    await refreshCore();
    showToast(t.quickLogSaved);
  };

  const handleDrillDown = (filter: { category?: string; account?: string }) => {
    setTxDrill({
      category: filter.category ?? 'all',
      account: filter.account ?? 'all',
    });
    navigateToTab('transactions');
  };

  const handleUpdateTx = async (
    id: string,
    data: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>
  ) => {
    await api.updateTransaction(id, data);
  };

  const handleDeleteTx = async (id: string) => {
    const snapshot =
      recentTx.find((item) => item.id === id) ??
      (editingTx?.id === id ? editingTx : undefined);
    await api.deleteTransaction(id);
    await refreshCore();

    if (snapshot) {
      const undoLabel = settings.language === 'bn' ? 'লেনদেন মুছে ফেলা হয়েছে' : 'Entry deleted';
      const restoredLabel = settings.language === 'bn' ? 'লেনদেন ফিরিয়ে আনা হয়েছে' : 'Entry restored';
      showToast(undoLabel, () => {
        setToastState(null);
        void api
          .createTransaction({
            title: snapshot.title,
            amount: snapshot.amount,
            type: snapshot.type,
            category: snapshot.category,
            account: snapshot.account,
            toAccount: snapshot.toAccount,
            date: snapshot.date,
            note: snapshot.note,
          })
          .then(() => refreshCore())
          .then(() => showToast(restoredLabel))
          .catch((err) => {
            const msg = err instanceof Error ? err.message : 'Unable to restore entry';
            setError(msg);
            showToast(msg);
          });
      });
    } else {
      showToast(settings.language === 'bn' ? 'লেনদেন মুছে ফেলা হয়েছে' : 'Entry deleted');
    }
  };

  const handleBulkDeleteTx = async (ids: string[]) => {
    await Promise.all(ids.map((id) => api.deleteTransaction(id)));
    await refreshCore();
    showToast(
      settings.language === 'bn'
        ? `${ids.length}টি লেনদেন মুছে ফেলা হয়েছে`
        : `${ids.length} entries deleted`
    );
  };

  const handleDuplicateTx = async (tx: Transaction) => {
    await api.createTransaction({
      title: tx.title,
      amount: tx.amount,
      type: tx.type,
      category: tx.category,
      account: tx.account,
      ...(tx.toAccount ? { toAccount: tx.toAccount } : {}),
      date: getTodayDate(),
      note: tx.note,
    });
    await refreshCore();
    showToast(
      settings.language === 'bn'
        ? 'আজকের তারিখে অনুলিপি তৈরি হয়েছে'
        : 'Duplicated for today'
    );
  };

  const handleBulkRecategorizeTx = async (ids: string[], category: string) => {
    const editableIds = ids.filter((id) => {
      const tx = recentTx.find((item) => item.id === id);
      return !tx || tx.type !== 'transfer';
    });
    if (editableIds.length === 0) {
      showToast(
        settings.language === 'bn'
          ? 'ট্রান্সফারের ক্যাটাগরি পরিবর্তন করা যায় না'
          : 'Transfers keep the Transfer category'
      );
      return;
    }
    await Promise.all(
      editableIds.map((id) => api.updateTransaction(id, { category }))
    );
    await refreshCore();
    showToast(
      settings.language === 'bn'
        ? `${editableIds.length}টি লেনদেনের ক্যাটাগরি আপডেট হয়েছে`
        : `${editableIds.length} entries recategorized`
    );
  };

  const handleSaveBudget = async (data: {
    category: string;
    limit: number;
    month: string;
  }) => {
    await api.upsertBudget(data);
    await refreshCore();
  };

  const handleDeleteBudget = async (id: string) => {
    await api.deleteBudget(id);
    await refreshCore();
  };

  const handleCopyPrevMonthBudgets = async (): Promise<number> => {
    const prevMonth = getPreviousMonth(effectiveBudgetMonth);
    const prevRes = await api.listBudgets(prevMonth);
    const existingCats = new Set(budgets.map((b) => b.category));
    const toCopy = prevRes.items.filter((b) => !existingCats.has(b.category));
    if (toCopy.length === 0) {
      showToast(
        settings.language === 'bn'
          ? 'কপি করার মতো নতুন বাজেট পাওয়া যায়নি'
          : 'No new budgets to copy from last month'
      );
      return 0;
    }
    await Promise.all(
      toCopy.map((b) =>
        api.upsertBudget({
          category: b.category,
          limit: b.limit,
          month: effectiveBudgetMonth,
        })
      )
    );
    await refreshCore();
    showToast(
      settings.language === 'bn'
        ? `গত মাস থেকে ${toCopy.length}টি বাজেট কপি হয়েছে`
        : `Copied ${toCopy.length} budget${toCopy.length === 1 ? '' : 's'} from last month`
    );
    return toCopy.length;
  };

  const handleCreateGoal = async (data: Omit<SavingsGoal, 'id' | 'createdAt'>) => {
    await api.createGoal(data);
    await refreshGoals();
  };

  const handleContributeGoal = async (id: string, amount: number) => {
    await api.updateGoal(id, { contributeAmount: amount });
    await refreshGoals();
  };

  const handleDeleteGoal = async (id: string) => {
    await api.deleteGoal(id);
    await refreshGoals();
  };

  const handleCreateRecurring = async (
    data: Omit<RecurringRule, 'id' | 'lastRecordedAt'>
  ) => {
    await api.createRecurring(data);
    await refreshRecurring();
  };

  const handleUpdateRecurring = async (
    id: string,
    patch: Partial<Omit<RecurringRule, 'id'>>
  ) => {
    await api.updateRecurring(id, patch);
    await refreshRecurring();
    showToast(settings.language === 'bn' ? 'নিয়মিত লেনদেন আপডেট হয়েছে' : 'Recurring rule updated');
  };

  const handleRecordRecurring = async (
    id: string,
    overrides?: RecurringRecordOverrides
  ) => {
    await api.recordRecurring(id, overrides);
    await Promise.all([refreshCore(), refreshRecurring()]);
    showToast(t.recordedToast);
  };

  const handleDeleteRecurring = async (id: string) => {
    await api.deleteRecurring(id);
    await refreshRecurring();
  };

  const handleCreateDebt = async (
    data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>
  ) => {
    await api.createDebt(data);
    await refreshDebts();
  };

  const handlePayDebt = async (id: string, amount: number) => {
    await api.payDebt(id, amount);
    await refreshDebts();
  };

  const handleDeleteDebt = async (id: string) => {
    await api.deleteDebt(id);
    await refreshDebts();
  };

  const handleAddShopping = async (data: {
    name: string;
    quantity?: string;
    estimatedPrice?: number;
  }) => {
    await api.createShoppingItem(data);
    await refreshShopping();
  };

  const handleToggleShopping = async (id: string, checked: boolean) => {
    await api.updateShoppingItem(id, { checked });
    await refreshShopping();
  };

  const handleUpdateShopping = async (
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ) => {
    await api.updateShoppingItem(id, patch);
    await refreshShopping();
    showToast(settings.language === 'bn' ? 'পণ্য আপডেট হয়েছে' : 'Item updated');
  };

  const handleDeleteShopping = async (id: string) => {
    await api.deleteShoppingItem(id);
    await refreshShopping();
  };

  const handleCheckoutShopping = async (data: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }) => {
    await api.checkoutShopping(data);
    await Promise.all([refreshCore(), refreshShopping()]);
    showToast(t.shoppingLoggedToast);
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = await api.updateSettings(patch);
    setSettings(next);
  };

  const createWalletAdjustmentTx = async (adj: WalletAdjustment, lang: AppSettings['language']) => {
    const isIncrease = adj.delta > 0;
    const amount = Math.round(Math.abs(adj.delta) * 100) / 100;
    if (amount < 0.01) return;
    await api.createTransaction({
      title: isIncrease
        ? lang === 'bn'
          ? `প্রাথমিক ব্যালেন্স (${adj.account})`
          : `Opening Balance (${adj.account})`
        : lang === 'bn'
          ? `ব্যালেন্স সমন্বয় (${adj.account})`
          : `Balance Adjustment (${adj.account})`,
      amount,
      type: isIncrease ? 'income' : 'expense',
      category: isIncrease
        ? OPENING_BALANCE_CATEGORY
        : BALANCE_ADJUSTMENT_CATEGORY,
      account: adj.account,
      date: getTodayDate(),
      note: `Adjusted ${adj.currentBalance} → ${adj.targetBalance}`,
    });
  };

  const handleSaveWallets = async ({
    accounts,
    adjustments,
  }: {
    accounts: string[];
    adjustments: WalletAdjustment[];
  }) => {
    const accountsChanged =
      accounts.length !== settings.accounts.length ||
      accounts.some((acc, idx) => acc !== settings.accounts[idx]);

    if (accountsChanged) {
      const next = await api.updateSettings({ accounts });
      setSettings(next);
    }

    for (const adj of adjustments) {
      await createWalletAdjustmentTx(adj, settings.language);
    }

    await refreshCore();
    showToast(
      settings.language === 'bn'
        ? adjustments.length > 0
          ? 'টাকার সোর্স ও ব্যালেন্স আপডেট হয়েছে'
          : 'টাকার সোর্স সংরক্ষিত হয়েছে'
        : adjustments.length > 0
          ? 'Money sources and live balances updated'
          : 'Money sources saved'
    );
  };

  const handleOnboardingComplete = async (payload: OnboardingCompletePayload) => {
    const nextSettings = await api.updateSettings(payload.settingsPatch);
    setSettings(nextSettings);
    if (googleUser?.uid) writeLocalOnboardingDone(googleUser.uid);

    const lang = nextSettings.language;
    for (const adj of payload.walletAdjustments) {
      await createWalletAdjustmentTx(adj, lang);
    }
    for (const rule of payload.newRecurring) {
      await api.createRecurring(rule);
    }

    await Promise.all([refreshCore(), refreshRecurring()]);
    setOnboardingOpen(false);
    showToast(
      lang === 'bn'
        ? onboardingMode === 'edit'
          ? 'আপনার সেটআপ আপডেট হয়েছে। সব কিছু সেটিংস ও ওয়ালেট থেকেও বদলাতে পারবেন।'
          : 'স্বাগতম! আপনার ওয়াফির অ্যাকাউন্ট সাজানো হয়েছে।'
        : onboardingMode === 'edit'
          ? 'Setup updated. You can edit any detail anytime from Settings, Wallets, or Recurring.'
          : 'Welcome! Your Wafir account is ready to go.'
    );
  };

  const handleOnboardingSkipAll = async () => {
    const nextSettings = await api.updateSettings({ onboardingCompleted: true });
    setSettings(nextSettings);
    if (googleUser?.uid) writeLocalOnboardingDone(googleUser.uid);
    setOnboardingOpen(false);
    showToast(
      nextSettings.language === 'bn'
        ? 'যেকোনো সময় সেটিংস → সেটআপ গাইড থেকে এগুলো সাজিয়ে নিতে পারবেন।'
        : 'You can complete these anytime from Settings → Setup Guide.'
    );
  };

  const handleSelectThemeMode = useCallback(
    async (nextMode: AppThemeMode) => {
      setThemeMode(nextMode);
      saveThemeMode(nextMode);
      applyThemeModeToDom(nextMode);
      // Persist only 'light' or 'dark' to Firestore to stay strictly valid with firestore.rules
      const firestoreTheme: 'light' | 'dark' = nextMode === 'dark' ? 'dark' : 'light';
      if (!needsAuth && settings.theme !== firestoreTheme) {
        try {
          const next = await api.updateSettings({ theme: firestoreTheme });
          setSettings(next);
        } catch {
          // keep local theme applied even if remote sync waits for reconnect
        }
      } else {
        setSettings((prev) => ({ ...prev, theme: firestoreTheme }));
      }
    },
    [needsAuth, settings.theme]
  );

  const isSuper = isVerifiedAdmin(googleUser);
  const isAdmin = isSuper || accountRole === 'admin';
  const adminLabel = settings.language === 'bn' ? 'অ্যাডমিন প্যানেল' : 'Admin Panel';

  const navItems: Array<{ key: TabKey; label: string; icon: typeof Home }> = [
    { key: 'overview', label: t.navOverview, icon: Home },
    { key: 'transactions', label: t.navTransactions, icon: ListOrdered },
    { key: 'analytics', label: t.navAnalytics, icon: BarChart3 },
    { key: 'budgets', label: t.navBudgets, icon: PieChart },
    { key: 'goals', label: t.navGoals, icon: Target },
    { key: 'debts', label: t.navDebts, icon: HandCoins },
    { key: 'shopping', label: t.navShopping, icon: ShoppingBag },
    { key: 'recurring', label: t.navRecurring, icon: Repeat },
    { key: 'settings', label: t.navSettings, icon: Settings },
    ...(isAdmin ? [{ key: 'admin' as TabKey, label: adminLabel, icon: Shield }] : []),
  ];

  const navGroups: Array<{
    label: string;
    items: Array<{ key: TabKey; label: string; icon: typeof Home }>;
  }> = [
    {
      label: settings.language === 'bn' ? 'প্রধান' : 'Core',
      items: [
        { key: 'overview', label: t.navOverview, icon: Home },
        { key: 'transactions', label: t.navTransactions, icon: ListOrdered },
        { key: 'analytics', label: t.navAnalytics, icon: BarChart3 },
      ],
    },
    {
      label: settings.language === 'bn' ? 'পরিকল্পনা' : 'Planning',
      items: [
        { key: 'budgets', label: t.navBudgets, icon: PieChart },
        { key: 'goals', label: t.navGoals, icon: Target },
        { key: 'recurring', label: t.navRecurring, icon: Repeat },
      ],
    },
    {
      label: settings.language === 'bn' ? 'দৈনন্দিন' : 'Everyday',
      items: [
        { key: 'debts', label: t.navDebts, icon: HandCoins },
        { key: 'shopping', label: t.navShopping, icon: ShoppingBag },
        { key: 'settings', label: t.navSettings, icon: Settings },
      ],
    },
    ...(isAdmin
      ? [
          {
            label: settings.language === 'bn' ? 'ব্যবস্থাপনা' : 'Administration',
            items: [{ key: 'admin' as TabKey, label: adminLabel, icon: Shield }],
          },
        ]
      : []),
  ];

  const pageTitle = navItems.find((i) => i.key === activeTab)?.label ?? t.navOverview;
  const showMonthSelector =
    activeTab !== 'goals' &&
    activeTab !== 'recurring' &&
    activeTab !== 'debts' &&
    activeTab !== 'shopping' &&
    activeTab !== 'settings' &&
    activeTab !== 'admin';

  const renderSidebarNav = (collapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      {isMobile && (
        <div className="flex items-center justify-between px-4 h-16 shrink-0 border-b border-slate-200/70 dark:border-[#163948]">
          <Link
            href="/"
            onClick={() => setMobileNavOpen(false)}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-600 classic:from-[#f85606] classic:to-[#c43c00] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none whitespace-nowrap">
                {t.brand}
              </span>
              <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                {t.brandTag}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Command Trigger */}
      <div className={`px-3 pt-3 pb-2 shrink-0 ${collapsed ? 'flex justify-center' : ''}`}>
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setCommandOpen(true);
          }}
          title={settings.language === 'bn' ? 'দ্রুত খুঁজুন (Ctrl+K)' : 'Quick jump (Ctrl+K)'}
          className={`flex items-center rounded-xl bg-slate-100/90 dark:bg-[#082b39]/80 classic:bg-[#f5f5f5] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-emerald-500/40 dark:hover:border-emerald-400/40 transition-colors cursor-pointer ${
            collapsed ? 'w-10 h-10 justify-center p-0' : 'w-full justify-between gap-2 px-3 py-2'
          }`}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && (
              <span className="truncate">
                {settings.language === 'bn' ? 'দ্রুত খুঁজুন...' : 'Quick jump...'}
              </span>
            )}
          </span>
          {!collapsed && (
            <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] text-slate-500 dark:text-slate-400 shrink-0">
              ⌘K
            </kbd>
          )}
        </button>
      </div>

      {/* Grouped Navigation with unique URL Links */}
      <nav
        className="flex-1 px-2.5 py-1.5 space-y-4 overflow-y-auto scrollbar-subtle"
        aria-label="Primary"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {!collapsed && (
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
            )}
            {group.items.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <Link
                  key={key}
                  href={TAB_PATHS[key]}
                  onClick={() => setMobileNavOpen(false)}
                  title={collapsed ? label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full flex items-center rounded-xl text-[13.5px] transition-colors whitespace-nowrap ${
                    collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
                  } ${
                    active
                      ? 'bg-emerald-600/12 dark:bg-emerald-400/14 classic:bg-[#fff5ef] text-emerald-800 dark:text-emerald-300 classic:text-[#c43c00] font-bold ring-1 ring-emerald-600/15 dark:ring-emerald-400/20 classic:ring-[#f85606]/25'
                      : 'text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-[#082b39]/75 classic:hover:bg-[#f5f5f5]'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active
                        ? 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
        <div className="pt-1 border-t border-slate-100 dark:border-[#163948]/80 classic:border-[#e5e7eb]/80">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setWalletManagerOpen(true);
            }}
            title={settings.language === 'bn' ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
            className={`w-full flex items-center rounded-xl text-[13.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-[#082b39]/75 classic:hover:bg-[#f5f5f5] transition-colors whitespace-nowrap cursor-pointer ${
              collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
            }`}
          >
            <Wallet className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
            {!collapsed && (
              <span className="truncate">
                {settings.language === 'bn' ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Bottom PWA Install, Theme Cycle, Profile & Quick Controls */}
      <div className="p-3 border-t border-slate-200/70 dark:border-[#163948] classic:border-[#e5e7eb] space-y-2 shrink-0">
        <PWAInstallButton
          language={settings.language}
          variant="sidebar"
          collapsed={collapsed}
          uid={googleUser?.uid}
        />

        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5">
            <ThemeSwitcher
              mode={themeMode}
              language={settings.language}
              variant="icon"
              onChange={(next) => void handleSelectThemeMode(next)}
            />
          </div>
        ) : (
          <>
            <ThemeSwitcher
              mode={themeMode}
              language={settings.language}
              variant="labeled"
              fullWidth
              showDots
              onChange={(next) => void handleSelectThemeMode(next)}
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void handleUpdateSettings({
                    language: settings.language === 'bn' ? 'en' : 'bn',
                  })
                }
                className="flex-1 min-w-0 py-1.5 px-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors whitespace-nowrap truncate cursor-pointer"
              >
                {settings.language === 'bn' ? 'English' : 'বাংলা'}
              </button>
              <button
                type="button"
                onClick={togglePrivacy}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors shrink-0 cursor-pointer"
                aria-label={privacyMode ? t.privacyShow : t.privacyHide}
                title={privacyMode ? t.privacyShow : t.privacyHide}
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={isRefreshing}
                className="p-1.5 rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                aria-label={settings.language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh'}
                title={settings.language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh'}
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </>
        )}

        <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'gap-1.5'}`}>
          <Link
            href={TAB_PATHS.settings}
            onClick={() => setMobileNavOpen(false)}
            title={googleUser?.displayName || settings.profileName}
            className={`min-w-0 flex items-center rounded-xl hover:bg-slate-100 dark:hover:bg-[#082b39]/80 transition-colors ${
              collapsed ? 'p-1 justify-center' : 'flex-1 gap-2.5 p-1.5'
            }`}
          >
            {(googleUser?.photoURL || PROFILE_AVATAR) && !avatarFailed ? (
              <img
                src={googleUser?.photoURL || PROFILE_AVATAR}
                alt={googleUser?.displayName || settings.profileName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-[#163948] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-emerald-700 dark:bg-emerald-500 classic:bg-[#f85606] text-white dark:text-[#001118] text-xs font-bold flex items-center justify-center shrink-0">
                {(googleUser?.displayName || settings.profileName).slice(0, 1).toUpperCase()}
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {googleUser?.displayName || settings.profileName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {googleUser?.email || t.brandTag}
                </p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => void handleGoogleSignOut()}
            aria-label={settings.language === 'bn' ? 'সাইন আউট' : 'Sign out'}
            title={settings.language === 'bn' ? 'সাইন আউট' : 'Sign out'}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderMobileSidebar = () => {
    const bn = settings.language === 'bn';
    const userName = googleUser?.displayName || settings.profileName;
    const userSub = googleUser?.email || t.brandTag;
    const themeOptions: Array<{ key: AppThemeMode; label: string; icon: typeof Sun }> = [
      { key: 'light', label: bn ? 'হালকা' : 'Light', icon: Sun },
      { key: 'dark', label: bn ? 'ডার্ক' : 'Dark', icon: Moon },
      { key: 'classic', label: bn ? 'ক্লাসিক' : 'Classic', icon: Palette },
    ];

    return (
      <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#001a24] classic:bg-white">
        {/* Atmospheric Brand & Profile Header */}
        <div className="relative px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 shrink-0 surface-hero border-b border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb]">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-600 classic:from-[#f85606] classic:to-[#c43c00] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Wallet className="w-[18px] h-[18px]" />
              </div>
              <div className="min-w-0">
                <span className="block text-[16px] font-bold tracking-tight text-slate-900 dark:text-white leading-none whitespace-nowrap">
                  {t.brand}
                </span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {t.brandTag}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-white/80 dark:bg-[#082b39]/90 classic:bg-[#f5f5f5] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer shrink-0"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <Link
            href={TAB_PATHS.settings}
            onClick={() => setMobileNavOpen(false)}
            className="mt-4 flex items-center gap-3 p-2.5 -mx-1 rounded-2xl bg-white/85 dark:bg-[#002330]/90 classic:bg-[#fafafa] border border-slate-200/70 dark:border-[#163948]/90 classic:border-[#e5e7eb] shadow-[0_1px_2px_rgba(15,23,42,0.03)] active:scale-[0.99] transition-transform"
          >
            {(googleUser?.photoURL || PROFILE_AVATAR) && !avatarFailed ? (
              <img
                src={googleUser?.photoURL || PROFILE_AVATAR}
                alt={userName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-500/20 dark:ring-emerald-400/25 classic:ring-[#f85606]/25 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-emerald-700 dark:bg-emerald-500 classic:bg-[#f85606] text-white dark:text-[#001118] text-sm font-bold flex items-center justify-center shrink-0">
                {userName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                {userName}
              </p>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {userSub}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          </Link>
        </div>

        {/* Quick Search Trigger */}
        <div className="px-3.5 pt-3 pb-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setCommandOpen(true);
            }}
            className="w-full min-h-[40px] flex items-center gap-2.5 px-3.5 rounded-xl bg-slate-100/85 dark:bg-[#06222e] classic:bg-[#f4f5f7] border border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb] text-[13px] text-slate-500 dark:text-slate-400 active:scale-[0.99] transition-transform cursor-pointer"
          >
            <Search className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
            <span className="truncate">{bn ? 'দ্রুত খুঁজুন...' : 'Quick jump...'}</span>
          </button>
        </div>

        {/* Touch-Friendly Grouped Navigation */}
        <nav
          className="flex-1 px-3 py-2 space-y-4 overflow-y-auto scrollbar-subtle"
          aria-label="Mobile drawer navigation"
        >
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-slate-400 dark:text-slate-500">
                {group.label}
              </p>
              {group.items.map(({ key, label, icon: Icon }) => {
                const active = activeTab === key;
                return (
                  <Link
                    key={key}
                    href={TAB_PATHS[key]}
                    onClick={() => setMobileNavOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative w-full min-h-[44px] flex items-center gap-3 px-2.5 py-2 rounded-2xl text-[14px] active:scale-[0.985] transition-all whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600/12 dark:bg-[#00ed64]/12 classic:bg-[#fff5ef] text-emerald-900 dark:text-[#71f6a8] classic:text-[#c43c00] font-semibold'
                        : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-[#082b39]/65 classic:hover:bg-[#f5f5f5]'
                    }`}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606]"
                      />
                    )}
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-emerald-600 text-white dark:bg-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:text-white shadow-xs'
                          : 'bg-slate-100/90 dark:bg-[#082b39] classic:bg-[#f3f4f6] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="truncate flex-1">{label}</span>
                    {active && (
                      <ChevronRight className="w-4 h-4 text-emerald-600/70 dark:text-[#00ed64]/70 classic:text-[#f85606]/70 shrink-0" />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}

          <div className="pt-2 border-t border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb]/80">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setWalletManagerOpen(true);
              }}
              className="w-full min-h-[44px] flex items-center gap-3 px-2.5 py-2 rounded-2xl text-[14px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-[#082b39]/65 classic:hover:bg-[#f5f5f5] active:scale-[0.985] transition-all cursor-pointer"
            >
              <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 dark:bg-emerald-950/50 classic:bg-[#fff5ef] text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]">
                <Wallet className="w-4 h-4" />
              </span>
              <span className="truncate flex-1 text-left">
                {bn ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
            </button>
          </div>
        </nav>

        {/* Clean Safe-Area Footer Utility Dock */}
        <div className="px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb] bg-slate-50/75 dark:bg-[#00141c]/90 classic:bg-[#fafafa] space-y-2.5 shrink-0">
          <PWAInstallButton
            language={settings.language}
            variant="sidebar"
            collapsed={false}
            uid={googleUser?.uid}
          />

          {/* One-Tap 3-Theme Segmented Switcher */}
          <div
            role="group"
            aria-label={bn ? 'থিম নির্বাচন' : 'Theme selector'}
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/65 dark:bg-[#082b39]/80 classic:bg-[#eceef2]"
          >
            {themeOptions.map(({ key, label, icon: ThemeIcon }) => {
              const active = themeMode === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void handleSelectThemeMode(key)}
                  aria-pressed={active}
                  className={`min-h-[34px] flex items-center justify-center gap-1.5 px-2 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#001a24] classic:bg-white text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ThemeIcon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      active
                        ? key === 'dark'
                          ? 'text-[#00ed64]'
                          : key === 'classic'
                            ? 'text-[#f85606]'
                            : 'text-emerald-600'
                        : ''
                    }`}
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Action Controls Row */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                void handleUpdateSettings({
                  language: bn ? 'en' : 'bn',
                })
              }
              className="flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
            >
              {bn ? 'English' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={togglePrivacy}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
              aria-label={privacyMode ? t.privacyShow : t.privacyHide}
              title={privacyMode ? t.privacyShow : t.privacyHide}
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={isRefreshing}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 disabled:opacity-50 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
              aria-label={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
              title={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleGoogleSignOut()}
              aria-label={bn ? 'সাইন আউট' : 'Sign out'}
              title={bn ? 'সাইন আউট' : 'Sign out'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/75 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#ebf3f0] dark:bg-[#001118] classic:bg-[#eff0f5]">
        <div className="w-7 h-7 rounded-full border-2 border-emerald-700/20 border-t-emerald-700 dark:border-emerald-400/20 dark:border-t-emerald-400 animate-spin" />
      </div>
    );
  }

  if (needsAuth) {
    return (
      <>
        <PWAManager uid={null} />
        <AuthGate
          language={settings.language}
          theme={themeMode === 'dark' ? 'dark' : 'light'}
          isSigningIn={isSigningIn}
          notice={authNotice}
          onSignIn={() => void handleGoogleSignIn()}
          onToggleLanguage={() =>
            setSettings((prev) => ({
              ...prev,
              language: prev.language === 'bn' ? 'en' : 'bn',
            }))
          }
          onToggleTheme={() =>
            void handleSelectThemeMode(
              themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'classic' : 'light'
            )
          }
        />
      </>
    );
  }

  if (accountSuspended) {
    const bn = settings.language === 'bn';
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#F6F7F9] dark:bg-[#070A11] text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-rose-200/80 dark:border-rose-900/70 p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              {bn ? 'অ্যাকাউন্ট সাময়িকভাবে স্থগিত' : 'Account Suspended'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {bn
                ? 'আপনার অ্যাকাউন্টটি অ্যাডমিন কর্তৃক সাময়িকভাবে স্থগিত করা হয়েছে। আপনার ব্যক্তিগত ডেটা নিরাপদ আছে। পুনরায় চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন।'
                : 'Your account has been temporarily suspended by an administrator. Your personal data remains safe. Please contact the admin to restore access.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleGoogleSignOut()}
            className="inline-flex items-center justify-center gap-2 w-full min-h-[42px] px-4 rounded-xl text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{bn ? 'সাইন আউট করুন' : 'Sign Out'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-dvh lg:h-dvh lg:overflow-hidden bg-[#ebf3f0] dark:bg-[#001118] classic:bg-[#eff0f5] text-slate-900 dark:text-[#e8f1f2] classic:text-[#212121] p-0 lg:p-3 lg:grid lg:grid-rows-[60px_minmax(0,1fr)] lg:gap-3 lg:transition-[grid-template-columns] lg:duration-[260ms] lg:ease-[cubic-bezier(0.22,1,0.36,1)] ${
        sidebarCollapsed ? 'lg:grid-cols-[76px_minmax(0,1fr)]' : 'lg:grid-cols-[252px_minmax(0,1fr)]'
      }`}
    >
      <PWAManager
        uid={googleUser?.uid}
        onOnlineSync={(cleared) => {
          void loadAll();
          if (cleared > 0) {
            showToast(
              settings.language === 'bn'
                ? `${cleared}টি অফলাইন পরিবর্তন সিঙ্ক হয়েছে।`
                : `Synced ${cleared} offline change${cleared === 1 ? '' : 's'}.`
            );
          }
        }}
      />

      <PullToRefresh
        language={settings.language}
        disabled={modalOpen || walletManagerOpen || onboardingOpen || Boolean(overviewRecordingRule) || commandOpen || mobileNavOpen}
        onRefresh={handleManualRefresh}
      />

      {/* Desktop Floating Brand Tile (col 1, row 1) */}
      <div className="hidden lg:flex items-center justify-center rounded-2xl bg-white/98 dark:bg-[#001e2b]/96 classic:bg-white border border-slate-300/80 dark:border-[#163948] classic:border-[#e5e7eb] px-4 h-[60px] surface-card overflow-hidden z-30">
        <Link
          href="/"
          className={`flex items-center min-w-0 ${sidebarCollapsed ? 'justify-center' : 'gap-2.5 w-full'}`}
          title={sidebarCollapsed ? t.brand : undefined}
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-600 classic:from-[#f85606] classic:to-[#c43c00] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="w-4 h-4" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none whitespace-nowrap">
                {t.brand}
              </span>
              <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
                {t.brandTag}
              </span>
            </div>
          )}
        </Link>
      </div>

      {/* Header Bar (col 2, row 1 on desktop, sticky on mobile) */}
      <header className="sticky top-0 lg:static z-20 h-14 lg:h-[60px] px-3.5 sm:px-5 flex items-center justify-between gap-3 bg-white/95 dark:bg-[#001e2b]/95 classic:bg-white/95 border-b lg:border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] lg:rounded-2xl surface-card">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label={settings.language === 'bn' ? 'মেনু খুলুন' : 'Open menu'}
            aria-expanded={mobileNavOpen}
            className="lg:hidden min-h-[38px] min-w-[38px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors shrink-0 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="hidden lg:inline text-xs font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap">
            {t.brand} /
          </span>
          <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {pageTitle}
          </h1>
          {showMonthSelector && (
            <span className="hidden xl:inline-flex items-center text-xs text-slate-400 dark:text-slate-500 font-medium pl-1 whitespace-nowrap">
              <span aria-hidden="true" className="mr-2">·</span>
              {selectedMonth === 'all' ? t.allTime : formatMonthLabel(selectedMonth, settings.language)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label={t.commandPlaceholder}
            title="Ctrl+K"
            className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={togglePrivacy}
            aria-label={privacyMode ? t.privacyShow : t.privacyHide}
            title={privacyMode ? t.privacyShow : t.privacyHide}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={isRefreshing}
            aria-label={settings.language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
            title={settings.language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          {showMonthSelector && (
            <div className="hidden sm:flex items-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                disabled={monthOptions.indexOf(selectedMonth) >= monthOptions.length - 1}
                aria-label="Previous month"
                className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#163948]/60 disabled:opacity-30 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                aria-label={t.monthLabel}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-2 py-2 text-xs font-semibold bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m} className="bg-white dark:bg-[#001e2b]">
                    {formatMonthLabel(m, settings.language)}
                  </option>
                ))}
                <option value="all" className="bg-white dark:bg-[#001e2b]">
                  {t.allTime}
                </option>
              </select>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                disabled={selectedMonth === 'all' || monthOptions.indexOf(selectedMonth) <= 0}
                aria-label="Next month"
                className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#163948]/60 disabled:opacity-30 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleOpenAdd}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-4 text-[13px] font-bold text-white dark:text-[#001118] bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 classic:bg-[#f85606] classic:hover:bg-[#e04800] classic:text-white rounded-xl shadow-xs active:scale-[0.98] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addEntry}</span>
          </button>
          {showMonthSelector && (
            <select
              aria-label={t.monthLabel}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="sm:hidden min-h-[38px] max-w-[118px] px-2 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-700 dark:text-slate-200 truncate"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m, settings.language)}
                </option>
              ))}
              <option value="all">{t.allTime}</option>
            </select>
          )}
        </div>
      </header>

      {/* Desktop Floating Rounded Sidebar with Amanah-style Seam Collapse Handle (col 1, row 2) */}
      <div className="hidden lg:block lg:col-start-1 lg:row-start-2 relative min-h-0 group/sidebar">
        <aside
          id="dashboard-desktop-sidebar"
          className="flex flex-col h-full rounded-3xl bg-white/98 dark:bg-[#001e2b]/96 classic:bg-white border border-slate-300/80 dark:border-[#163948] classic:border-[#e5e7eb] overflow-hidden min-h-0 surface-card"
        >
          {renderSidebarNav(sidebarCollapsed, false)}
        </aside>

        {/* Sidebar Scrollbar-Edge Seam Guide & Collapse/Expand Handle */}
        <div className="group/seam absolute -right-3.5 inset-y-4 w-7 z-30 flex items-center justify-center pointer-events-none">
          <div
            aria-hidden="true"
            className="w-[1.5px] h-20 rounded-full bg-gradient-to-b from-transparent via-emerald-500/45 to-transparent dark:via-emerald-400/40 classic:via-[#f85606]/45 opacity-0 group-hover/seam:opacity-100 group-hover/sidebar:opacity-100 transition-opacity duration-200"
          />
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            aria-expanded={!sidebarCollapsed}
            aria-controls="dashboard-desktop-sidebar"
            aria-label={
              sidebarCollapsed
                ? settings.language === 'bn'
                  ? 'সাইডবার প্রসারিত করুন'
                  : 'Expand sidebar'
                : settings.language === 'bn'
                  ? 'সাইডবার সংকুচিত করুন (শুধু আইকন)'
                  : 'Collapse sidebar (icons only)'
            }
            className="peer pointer-events-auto opacity-85 group-hover/sidebar:opacity-100 focus-visible:opacity-100 absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full border border-slate-200/95 dark:border-[#1c4657] classic:border-[#e5e7eb] bg-white dark:bg-[#02232d] classic:bg-white ring-1 ring-inset ring-white/80 dark:ring-white/5 text-slate-500 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-[#00ed64] classic:hover:text-[#f85606] hover:border-emerald-400/75 dark:hover:border-emerald-400/50 classic:hover:border-[#f85606]/60 hover:bg-emerald-50/95 dark:hover:bg-[#03323e] classic:hover:bg-[#fff5ef] hover:scale-105 active:scale-95 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center justify-center cursor-pointer shadow-[0_2px_8px_-2px_rgba(15,23,42,0.14),0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_12px_-2px_rgba(0,0,0,0.65)]"
          >
            <ChevronLeft
              strokeWidth={2.1}
              className={`w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                sidebarCollapsed ? 'rotate-180' : 'rotate-0'
              }`}
              aria-hidden="true"
            />
          </button>
          <span
            role="tooltip"
            className="pointer-events-none invisible opacity-0 peer-hover:visible peer-hover:opacity-100 -translate-x-1.5 peer-hover:translate-x-0 absolute left-full ml-1.5 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-slate-900/95 dark:bg-[#041f2a]/95 classic:bg-[#212121]/95 text-white text-xs font-medium tracking-tight whitespace-nowrap shadow-lg shadow-slate-950/25 border border-slate-700/80 dark:border-[#1b4658] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
          >
            {sidebarCollapsed
              ? settings.language === 'bn'
                ? 'সাইডবার প্রসারিত করুন'
                : 'Expand sidebar'
              : settings.language === 'bn'
                ? 'সাইডবার সংকুচিত করুন'
                : 'Collapse sidebar'}
          </span>
        </div>
      </div>

      {/* Mobile Drawer with left-to-right swipe open & right-to-left swipe close */}
      <MobileNavDrawer
        open={mobileNavOpen}
        disabled={
          modalOpen ||
          walletManagerOpen ||
          onboardingOpen ||
          Boolean(overviewRecordingRule) ||
          commandOpen
        }
        onOpen={() => setMobileNavOpen(true)}
        onClose={() => setMobileNavOpen(false)}
      >
        {renderMobileSidebar()}
      </MobileNavDrawer>

      {/* Main Content Pane (col 2, row 2) — uses all remaining space next to sidebar */}
      <main className="lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-slate-300/70 lg:dark:border-[#163948] classic:lg:border-[#e5e7eb] lg:bg-[#eaf0f6]/68 lg:dark:bg-[#001e2b]/62 classic:lg:bg-[#eff0f5]/68 scrollbar-subtle min-w-0 min-h-0 w-full">
        <div className="px-3.5 sm:px-5 lg:px-6 pt-4 sm:pt-5 pb-24 lg:pb-8 w-full min-w-0">

          {error && (
            <div className="mb-5 rounded-lg px-4 py-3 text-sm bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="text-xs font-medium underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          <div key={activeTab} className="animate-panel-in">
          {activeTab === 'overview' && (
            <OverviewView
              settings={settings}
              analytics={analytics}
              budgets={budgets}
              recurring={recurring}
              recentTransactions={recentTx}
              allTransactions={allTx}
              debtTotals={debtTotals}
              loading={loading}
              privacyMode={privacyMode}
              onAddEntry={handleOpenAdd}
              onOpenTransfer={handleOpenTransfer}
              onManageWallets={() => setWalletManagerOpen(true)}
              onRecordRecurring={handleRecordRecurring}
              onOpenRecordRecurring={(rule) => setOverviewRecordingRule(rule)}
              onQuickCreate={handleQuickCreate}
              onModifyQuickEntry={(draft) => {
                setEditingTx(null);
                setModalPrefill(draft);
                setModalInitialType(draft.type);
                setModalOpen(true);
              }}
              onEditEntry={handleOpenEdit}
              onDeleteEntry={handleDeleteTx}
              onNavigate={(tab) => {
                if (tab === 'transactions') {
                  setTxDrill({ category: 'all', account: 'all' });
                }
                navigateToTab(tab);
              }}
              onDrillDown={handleDrillDown}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              settings={settings}
              walletBalances={analytics?.walletBalances ?? []}
              selectedMonth={selectedMonth}
              refreshToken={refreshToken}
              initialCategory={txDrill.category}
              initialAccount={txDrill.account}
              privacyMode={privacyMode}
              onAddEntry={handleOpenAdd}
              onEditEntry={handleOpenEdit}
              onDuplicateEntry={handleDuplicateTx}
              onDeleteEntry={handleDeleteTx}
              onBulkDelete={handleBulkDeleteTx}
              onBulkRecategorize={handleBulkRecategorizeTx}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              settings={settings}
              analytics={analytics}
              rangeMonths={analyticsRange}
              onChangeRange={(m) => setAnalyticsRange(m)}
              transactions={recentTx}
              selectedMonth={selectedMonth}
              privacyMode={privacyMode}
              onEditEntry={handleOpenEdit}
              onSelectCategory={(cat) => handleDrillDown({ category: cat })}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView
              settings={settings}
              month={effectiveBudgetMonth}
              budgets={budgets}
              daysRemaining={budgetDaysRemaining}
              privacyMode={privacyMode}
              onSaveBudget={handleSaveBudget}
              onDeleteBudget={handleDeleteBudget}
              onCopyPreviousMonth={handleCopyPrevMonthBudgets}
            />
          )}

          {activeTab === 'goals' && (
            <GoalsView
              settings={settings}
              goals={goals}
              privacyMode={privacyMode}
              onCreateGoal={handleCreateGoal}
              onContribute={handleContributeGoal}
              onDeleteGoal={handleDeleteGoal}
            />
          )}

          {activeTab === 'recurring' && (
            <RecurringView
              settings={settings}
              items={recurring}
              walletBalances={analytics?.walletBalances ?? []}
              allTransactions={allTx}
              privacyMode={privacyMode}
              onCreate={handleCreateRecurring}
              onUpdate={handleUpdateRecurring}
              onRecord={handleRecordRecurring}
              onDelete={handleDeleteRecurring}
            />
          )}

          {activeTab === 'debts' && (
            <DebtsView
              settings={settings}
              debts={debts}
              totals={debtTotals}
              totalLiquidBalance={analytics?.insights.totalLiquidBalance ?? 0}
              privacyMode={privacyMode}
              onCreateDebt={handleCreateDebt}
              onPayDebt={handlePayDebt}
              onDeleteDebt={handleDeleteDebt}
              onToast={showToast}
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingView
              settings={settings}
              items={shoppingItems}
              walletBalances={analytics?.walletBalances ?? []}
              allTransactions={allTx}
              privacyMode={privacyMode}
              onAdd={handleAddShopping}
              onUpdate={handleUpdateShopping}
              onToggle={handleToggleShopping}
              onDelete={handleDeleteShopping}
              onCheckout={handleCheckoutShopping}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              walletBalances={analytics?.walletBalances ?? []}
              privacyMode={privacyMode}
              themeMode={themeMode}
              onChangeThemeMode={(next) => void handleSelectThemeMode(next)}
              health={health}
              googleUser={googleUser}
              onRequireReauth={() => void handleGoogleSignIn()}
              onSignOut={() => void handleGoogleSignOut()}
              onUpdateSettings={handleUpdateSettings}
              onManageWallets={() => setWalletManagerOpen(true)}
              onOpenOnboarding={() => {
                setOnboardingMode('edit');
                setOnboardingOpen(true);
              }}
              onDataChanged={async (msg) => {
                await loadAll();
                showToast(msg);
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'admin' && isAdmin && googleUser && (
            <AdminView
              language={settings.language}
              currentUser={googleUser}
              isSuperAdmin={isSuper}
              onFeedback={(msg) => showToast(msg)}
            />
          )}
          </div>
        </div>
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/96 dark:bg-[#001e2b]/96 classic:bg-white/96 border-t border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14 px-1">
          <Link
            href={TAB_PATHS.overview}
            aria-current={activeTab === 'overview' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'overview'
                ? 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
              {t.navHomeShort}
            </span>
          </Link>

          <Link
            href={TAB_PATHS.transactions}
            aria-current={activeTab === 'transactions' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'transactions'
                ? 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ListOrdered className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
              {t.navTransactions}
            </span>
          </Link>

          <button
            type="button"
            onClick={handleOpenAdd}
            aria-label={t.addEntry}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform">
              <Plus className="w-5 h-5" />
            </span>
          </button>

          <Link
            href={TAB_PATHS.budgets}
            aria-current={activeTab === 'budgets' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'budgets'
                ? 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <PieChart className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
              {t.navBudgets}
            </span>
          </Link>

          <Link
            href={TAB_PATHS.analytics}
            aria-current={activeTab === 'analytics' ? 'page' : undefined}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'analytics'
                ? 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
              {t.navAnalytics}
            </span>
          </Link>
        </div>
      </nav>

      <OfflineIndicator language={settings.language} uid={googleUser?.uid} />

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={commandOpen}
        settings={settings}
        privacyMode={privacyMode}
        transactions={recentTx}
        onClose={() => setCommandOpen(false)}
        onNavigate={(tab) => navigateToTab(tab)}
        onAddEntry={handleOpenAdd}
        onOpenTransfer={handleOpenTransfer}
        onQuickCreate={handleQuickCreate}
        onExportCsv={() =>
          downloadTransactionsCsv(
            recentTx,
            `wafir-expenses-${selectedMonth === 'all' ? 'all' : selectedMonth}.csv`
          )
        }
        onEditTx={handleOpenEdit}
        onTogglePrivacy={togglePrivacy}
        onToggleTheme={() =>
          void handleSelectThemeMode(
            themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'classic' : 'light'
          )
        }
        onToggleLanguage={() =>
          void handleUpdateSettings({
            language: settings.language === 'bn' ? 'en' : 'bn',
          })
        }
      />

      {/* Add / Edit Transaction Modal */}
      <TransactionModal
        open={modalOpen}
        editing={editingTx}
        prefill={modalPrefill}
        initialType={modalInitialType}
        settings={settings}
        walletBalances={analytics?.walletBalances ?? []}
        privacyMode={privacyMode}
        recentTransactions={recentTx}
        allTransactions={allTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
          setModalPrefill(null);
          setModalInitialType('expense');
        }}
        onSaved={refreshCore}
        onCreate={handleCreateTx}
        onUpdate={handleUpdateTx}
        onDelete={handleDeleteTx}
      />

      {/* Recurring Record Modal (for Overview Upcoming Bills) */}
      <RecurringRecordModal
        rule={overviewRecordingRule}
        settings={settings}
        walletBalances={analytics?.walletBalances ?? []}
        allTransactions={allTx}
        privacyMode={privacyMode}
        onClose={() => setOverviewRecordingRule(null)}
        onConfirm={handleRecordRecurring}
      />

      {/* Money Sources & Live Balances Modal */}
      <WalletManagerModal
        open={walletManagerOpen}
        settings={settings}
        walletBalances={analytics?.walletBalances ?? []}
        debtTotals={debtTotals}
        privacyMode={privacyMode}
        onClose={() => setWalletManagerOpen(false)}
        onSave={handleSaveWallets}
      />

      {/* First-Time & Re-runnable Onboarding Setup Wizard */}
      <OnboardingWizard
        open={onboardingOpen}
        mode={onboardingMode}
        settings={settings}
        walletBalances={analytics?.walletBalances ?? []}
        existingRecurring={recurring}
        onChangeLanguage={(lang) => {
          void handleUpdateSettings({ language: lang });
        }}
        onComplete={handleOnboardingComplete}
        onSkipAll={handleOnboardingSkipAll}
        onClose={() => setOnboardingOpen(false)}
      />

      {/* Toast with live progress & Undo support */}
      {toastState && (
        <UndoToast
          key={toastState.id}
          message={toastState.message}
          undoLabel={settings.language === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo'}
          durationMs={toastState.undo ? 5500 : 3000}
          onUndo={toastState.undo}
          onDismiss={dismissToast}
        />
      )}
    </div>
  );
}
