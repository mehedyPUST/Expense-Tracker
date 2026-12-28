'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  HandCoins,
  Home,
  ListOrdered,
  LogOut,
  PieChart,
  Repeat,
  Settings,
  Shield,
  ShoppingBag,
  Target,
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
import { COPY, translateAccount } from './lib/i18n';
import {
  formatMoney,
  getCurrentMonth,
  getRecentMonthOptions,
  getTodayDate,
} from './lib/format';
import {
  BALANCE_ADJUSTMENT_CATEGORY,
  isBalanceAdjustmentTx,
  OPENING_BALANCE_CATEGORY,
  TRANSFER_CHARGE_CATEGORY,
} from './lib/wallets';
import { saveCategoryRule } from './lib/categoryRules';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { AnalyticsView } from './components/AnalyticsView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { RecurringView } from './components/RecurringView';
import { DebtsView } from './components/DebtsView';
import { DebtDirectionView } from './components/DebtDirectionView';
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
import { AppHeader } from './components/layout/AppHeader';
import { MonthFilterBar } from './components/MonthFilterBar';
import { DesktopBrandTile, DesktopSidebar } from './components/layout/DesktopSidebar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { MobileSidebarContent } from './components/layout/MobileSidebarContent';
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

  const handleManualRefresh = useCallback(async (silent = false) => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await loadAll();
      if (!silent) {
        showToast(settings.language === 'bn' ? 'ডেটা রিফ্রেশ হয়েছে।' : 'Data refreshed.');
      }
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

  const handleOpenIncome = () => {
    setEditingTx(null);
    setModalPrefill(null);
    setModalInitialType('income');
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
    if (
      data.type !== 'transfer' &&
      !isBalanceAdjustmentTx(data) &&
      data.category !== TRANSFER_CHARGE_CATEGORY
    ) {
      saveCategoryRule({ keyword: data.title, category: data.category, type: data.type });
    }
  };

  const handleQuickCreate = async (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    await api.createTransaction(data);
    if (
      data.type !== 'transfer' &&
      !isBalanceAdjustmentTx(data) &&
      data.category !== TRANSFER_CHARGE_CATEGORY
    ) {
      saveCategoryRule({ keyword: data.title, category: data.category, type: data.type });
    }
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
    if (
      data.title &&
      data.category &&
      (data.type === 'expense' || data.type === 'income') &&
      !isBalanceAdjustmentTx({ category: data.category }) &&
      data.category !== TRANSFER_CHARGE_CATEGORY
    ) {
      saveCategoryRule({ keyword: data.title, category: data.category, type: data.type });
    }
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
    data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>,
    walletAccount?: string
  ) => {
    await api.createDebt(data);
    const bn = settings.language === 'bn';
    const wallet = walletAccount?.trim();
    if (wallet) {
      const isLent = data.direction === 'lent';
      const title = isLent
        ? bn
          ? `ধার দেওয়া — ${data.person}`
          : `Lent to ${data.person}`
        : bn
          ? `ঋণ নেওয়া — ${data.person}`
          : `Borrowed from ${data.person}`;
      const note = (data.note?.trim() || (isLent ? 'Qard Hasan / Receivable' : 'Qard Hasan / Loan')).slice(0, 500);
      try {
        await api.createTransaction({
          title: title.slice(0, 140),
          amount: Math.round(data.amount * 100) / 100,
          type: isLent ? 'expense' : 'income',
          category: BALANCE_ADJUSTMENT_CATEGORY,
          account: wallet,
          date: data.date || getTodayDate(),
          note,
        });
        await Promise.all([refreshCore(), refreshDebts()]);
        const accLabel = translateAccount(wallet, settings.language);
        showToast(
          bn
            ? `${isLent ? 'পাওনা' : 'ঋণ'} যুক্ত হয়েছে ও ${accLabel} ব্যালেন্স আপডেট হয়েছে`
            : `${isLent ? 'Receivable' : 'Loan'} saved & ${accLabel} balance updated`
        );
        return;
      } catch {
        await refreshDebts();
        showToast(
          bn
            ? 'খাতায় সেভ হয়েছে, কিন্তু ওয়ালেট ব্যালেন্স আপডেট হয়নি'
            : 'Saved to ledger, but wallet balance update failed'
        );
        return;
      }
    }
    await refreshDebts();
    showToast(
      bn
        ? `${data.direction === 'lent' ? 'পাওনা' : 'ঋণ'} খাতায় সেভ হয়েছে`
        : `${data.direction === 'lent' ? 'Receivable' : 'Loan'} saved to ledger`
    );
  };

  const handlePayDebt = async (
    id: string,
    amount: number,
    walletAccount?: string
  ) => {
    const debt = debts.find((d) => d.id === id);
    const remaining = debt ? Math.max(0, debt.amount - debt.paidAmount) : amount;
    const actualPaid = Math.round(Math.min(remaining, Math.max(0, amount)) * 100) / 100;
    if (actualPaid <= 0) return;

    await api.payDebt(id, actualPaid);
    const bn = settings.language === 'bn';
    const wallet = walletAccount?.trim();
    if (debt && wallet) {
      const isLent = debt.direction === 'lent';
      const title = isLent
        ? bn
          ? `পাওনা আদায় — ${debt.person}`
          : `Received from ${debt.person}`
        : bn
          ? `ঋণ পরিশোধ — ${debt.person}`
          : `Repaid to ${debt.person}`;
      const note = (debt.note?.trim() || (isLent ? 'Receivable repayment' : 'Loan repayment')).slice(0, 500);
      try {
        await api.createTransaction({
          title: title.slice(0, 140),
          amount: actualPaid,
          type: isLent ? 'income' : 'expense',
          category: BALANCE_ADJUSTMENT_CATEGORY,
          account: wallet,
          date: getTodayDate(),
          note,
        });
        await Promise.all([refreshCore(), refreshDebts()]);
        const accLabel = translateAccount(wallet, settings.language);
        showToast(
          bn
            ? `${isLent ? 'আদায়' : 'পরিশোধ'} যুক্ত হয়েছে ও ${accLabel} ব্যালেন্স আপডেট হয়েছে`
            : `${isLent ? 'Collection' : 'Repayment'} saved & ${accLabel} balance updated`
        );
        return;
      } catch {
        await refreshDebts();
        showToast(
          bn
            ? 'খাতায় সেভ হয়েছে, কিন্তু ওয়ালেট ব্যালেন্স আপডেট হয়নি'
            : 'Saved to ledger, but wallet balance update failed'
        );
        return;
      }
    }
    await refreshDebts();
    showToast(
      bn
        ? `${debt?.direction === 'borrowed' ? 'পরিশোধ' : 'আদায়'} খাতায় সেভ হয়েছে`
        : 'Repayment saved to ledger'
    );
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
    { key: 'receivables', label: t.navReceivables, icon: ArrowDownLeft },
    { key: 'loans', label: t.navLoans, icon: ArrowUpRight },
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
        { key: 'receivables', label: t.navReceivables, icon: ArrowDownLeft },
        { key: 'loans', label: t.navLoans, icon: ArrowUpRight },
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
    activeTab !== 'receivables' &&
    activeTab !== 'loans' &&
    activeTab !== 'shopping' &&
    activeTab !== 'settings' &&
    activeTab !== 'admin';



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
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#ebf3f0] dark:bg-[#001118] text-slate-900 dark:text-slate-100">
        <div className="w-full max-w-md rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-rose-200/80 dark:border-rose-900/70 p-6 text-center space-y-4">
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
      className={`min-h-dvh lg:h-dvh lg:overflow-hidden app-canvas bg-[#ebf3f0] dark:bg-[#001118] classic:bg-[#eff0f5] text-slate-900 dark:text-[#e8f1f2] classic:text-[#212121] p-0 lg:p-3 lg:grid lg:grid-rows-[60px_minmax(0,1fr)] lg:gap-3 lg:transition-[grid-template-columns] lg:duration-[260ms] lg:ease-[cubic-bezier(0.22,1,0.36,1)] ${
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
        onRefresh={() => handleManualRefresh(true)}
      />

      {/* Desktop Floating Brand Tile (col 1, row 1) */}
      <DesktopBrandTile brand={t.brand} brandTag={t.brandTag} collapsed={sidebarCollapsed} />

      {/* Header Bar (col 2, row 1 on desktop, sticky on mobile) */}
      <AppHeader
        language={settings.language}
        pageTitle={pageTitle}
        mobileNavOpen={mobileNavOpen}
        privacyMode={privacyMode}
        isRefreshing={isRefreshing}
        themeMode={themeMode}
        onOpenMobileNav={() => setMobileNavOpen(true)}
        onOpenCommand={() => setCommandOpen(true)}
        onTogglePrivacy={togglePrivacy}
        onManualRefresh={() => void handleManualRefresh()}
        onSelectThemeMode={(next) => void handleSelectThemeMode(next)}
        onAddEntry={handleOpenAdd}
      />

      {/* Desktop Floating Rounded Sidebar with Seam Collapse Handle (col 1, row 2) */}
      <DesktopSidebar
        settings={settings}
        activeTab={activeTab}
        navGroups={navGroups}
        collapsed={sidebarCollapsed}
        themeMode={themeMode}
        privacyMode={privacyMode}
        isRefreshing={isRefreshing}
        googleUser={googleUser}
        profileAvatar={PROFILE_AVATAR}
        avatarFailed={avatarFailed}
        onAvatarError={() => setAvatarFailed(true)}
        onToggleCollapse={toggleSidebarCollapse}
        onOpenCommand={() => setCommandOpen(true)}
        onOpenWalletManager={() => setWalletManagerOpen(true)}
        onSelectThemeMode={(next) => void handleSelectThemeMode(next)}
        onToggleLanguage={() =>
          void handleUpdateSettings({
            language: settings.language === 'bn' ? 'en' : 'bn',
          })
        }
        onTogglePrivacy={togglePrivacy}
        onManualRefresh={() => void handleManualRefresh()}
        onSignOut={() => void handleGoogleSignOut()}
      />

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
        <MobileSidebarContent
          settings={settings}
          activeTab={activeTab}
          navGroups={navGroups}
          themeMode={themeMode}
          privacyMode={privacyMode}
          isRefreshing={isRefreshing}
          googleUser={googleUser}
          profileAvatar={PROFILE_AVATAR}
          avatarFailed={avatarFailed}
          onAvatarError={() => setAvatarFailed(true)}
          onClose={() => setMobileNavOpen(false)}
          onOpenWalletManager={() => setWalletManagerOpen(true)}
          onSelectThemeMode={(next) => void handleSelectThemeMode(next)}
          onToggleLanguage={() =>
            void handleUpdateSettings({
              language: settings.language === 'bn' ? 'en' : 'bn',
            })
          }
          onTogglePrivacy={togglePrivacy}
          onManualRefresh={() => void handleManualRefresh()}
          onSignOut={() => void handleGoogleSignOut()}
        />
      </MobileNavDrawer>

      {/* Main Content Pane (col 2, row 2) — uses all remaining space next to sidebar */}
      <main className="lg:overflow-y-auto lg:rounded-2xl lg:border lg:border-slate-200/90 lg:dark:border-[#163948] classic:lg:border-[#e5e7eb] lg:bg-white/80 lg:dark:bg-[#001e2b]/75 classic:lg:bg-[#eff0f5]/82 scrollbar-subtle min-w-0 min-h-0 w-full">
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

          {showMonthSelector && (
            <MonthFilterBar
              language={settings.language}
              selectedMonth={selectedMonth}
              monthOptions={monthOptions}
              onChangeMonth={setSelectedMonth}
              onStepMonth={stepMonth}
            />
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
              themeMode={themeMode}
              onAddEntry={handleOpenAdd}
              onOpenIncome={handleOpenIncome}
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
              themeMode={themeMode}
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

          {activeTab === 'receivables' && (
            <DebtDirectionView
              direction="lent"
              settings={settings}
              debts={debts}
              walletBalances={analytics?.walletBalances ?? []}
              privacyMode={privacyMode}
              onCreateDebt={handleCreateDebt}
              onPayDebt={handlePayDebt}
              onDeleteDebt={handleDeleteDebt}
              onNavigate={(tab) => navigateToTab(tab)}
            />
          )}

          {activeTab === 'loans' && (
            <DebtDirectionView
              direction="borrowed"
              settings={settings}
              debts={debts}
              walletBalances={analytics?.walletBalances ?? []}
              privacyMode={privacyMode}
              onCreateDebt={handleCreateDebt}
              onPayDebt={handlePayDebt}
              onDeleteDebt={handleDeleteDebt}
              onNavigate={(tab) => navigateToTab(tab)}
            />
          )}

          {activeTab === 'debts' && (
            <DebtsView
              settings={settings}
              debts={debts}
              walletBalances={analytics?.walletBalances ?? []}
              totals={debtTotals}
              totalLiquidBalance={analytics?.insights.totalLiquidBalance ?? 0}
              privacyMode={privacyMode}
              onCreateDebt={handleCreateDebt}
              onPayDebt={handlePayDebt}
              onDeleteDebt={handleDeleteDebt}
              onNavigate={(tab) => navigateToTab(tab)}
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
      <MobileBottomNav
        language={settings.language}
        activeTab={activeTab}
        onAddEntry={handleOpenAdd}
      />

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
