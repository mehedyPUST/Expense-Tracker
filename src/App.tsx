import { useCallback, useEffect, useRef, useState } from 'react';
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
  Moon,
  MoreHorizontal,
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
  formatMonthLabel,
  getCurrentMonth,
  getRecentMonthOptions,
  getTodayDate,
} from './lib/format';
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
import { CommandPalette } from './components/CommandPalette';
import { UndoToast } from './components/UndoToast';
import { AuthGate } from './components/AuthGate';
import { PullToRefresh } from './components/PullToRefresh';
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

type TabKey =
  | 'overview'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'goals'
  | 'recurring'
  | 'debts'
  | 'shopping'
  | 'settings'
  | 'admin';

import defaultProfileAvatar from './assets/images/user_profile_avatar_1798308188760.jpg';

const PROFILE_AVATAR = defaultProfileAvatar;

const FALLBACK_SETTINGS: AppSettings = {
  language: 'bn',
  currency: 'BDT',
  theme: 'light',
  profileName: 'তানভীর আহমেদ',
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
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [analyticsRange, setAnalyticsRange] = useState<6 | 12>(6);

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [recentTx, setRecentTx] = useState<Transaction[]>([]);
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
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalInitialType, setModalInitialType] = useState<TransactionType>('expense');
  const [commandOpen, setCommandOpen] = useState(false);
  const [txDrill, setTxDrill] = useState<{ category: string; account: string }>({
    category: 'all',
    account: 'all',
  });
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('artho_privacy') === 'true';
    } catch {
      return false;
    }
  });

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
    setToastState({ id: Date.now(), message, undo });
  }, []);

  const dismissToast = useCallback(() => {
    setToastState(null);
  }, []);

  // Apply Tailwind v4 `.dark` class and <html lang>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = settings.language;
  }, [settings.theme, settings.language]);

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [
        loadedSettings,
        loadedHealth,
        loadedAnalytics,
        loadedTx,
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
        api.listBudgets(effectiveBudgetMonth),
        api.listGoals(),
        api.listRecurring(),
        api.listDebts(),
        api.listShopping(),
      ]);
      setSettings(loadedSettings);
      setHealth(loadedHealth);
      setAnalytics(loadedAnalytics);
      setRecentTx(loadedTx.items);
      setBudgets(loadedBudgets.items);
      setBudgetDaysRemaining(loadedBudgets.daysRemaining);
      setGoals(loadedGoals.items);
      setRecurring(loadedRecurring.items);
      setDebts(loadedDebts.items);
      setDebtTotals(loadedDebts.totals);
      setShoppingItems(loadedShopping.items);
      setRefreshToken((n) => n + 1);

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
    const [loadedAnalytics, loadedTx, loadedBudgets] = await Promise.all([
      api.getAnalytics(selectedMonth, analyticsRange),
      api.listTransactions({ month: selectedMonth, sort: 'date_desc' }),
      api.listBudgets(effectiveBudgetMonth),
    ]);
    setAnalytics(loadedAnalytics);
    setRecentTx(loadedTx.items);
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
    setAccountSuspended(false);
    setAccountRole('user');
    setGoogleUser(null);
    setNeedsAuth(true);
    setActiveTab('overview');
    setMobileNavOpen(false);
    setModalOpen(false);
    setEditingTx(null);
    setCommandOpen(false);
  }, []);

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
      if (isInput || modalOpen || commandOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingTx(null);
        setModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCheckingAuth, needsAuth, accountSuspended, modalOpen, commandOpen]);

  // Prevent background page scrolling while overlays are open
  useEffect(() => {
    if (!modalOpen && !commandOpen && !mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [modalOpen, commandOpen, mobileNavOpen]);

  const handleOpenAdd = () => {
    setEditingTx(null);
    setModalInitialType('expense');
    setModalOpen(true);
  };

  const handleOpenTransfer = () => {
    setEditingTx(null);
    setModalInitialType('transfer');
    setModalOpen(true);
  };

  const handleOpenEdit = (tx: Transaction) => {
    setEditingTx(tx);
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
    setActiveTab('transactions');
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
            setError(err instanceof Error ? err.message : 'Unable to restore entry');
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

  const handleRecordRecurring = async (id: string) => {
    await api.recordRecurring(id);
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

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 dark:from-teal-500 dark:to-teal-700 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-none whitespace-nowrap">
              {t.brand}
            </span>
            <span className="block text-[10px] font-medium text-slate-400 dark:text-slate-500 mt-1 truncate">
              {settings.language === 'bn' ? 'ব্যক্তিগত হিসাব' : 'Personal Ledger'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label={t.close}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Compact Command Trigger */}
      <div className="px-3.5 pb-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            setCommandOpen(true);
          }}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {settings.language === 'bn' ? 'দ্রুত খুঁজুন...' : 'Quick jump...'}
            </span>
          </span>
          <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-500 dark:text-slate-400 shrink-0">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 px-3 py-2 space-y-5 overflow-y-auto" aria-label="Primary">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            {group.items.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveTab(key);
                    setMobileNavOpen(false);
                  }}
                  className={`relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-teal-600/[0.09] dark:bg-teal-400/[0.11] text-teal-800 dark:text-teal-200 font-semibold'
                      : 'text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/55'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Profile + Quick controls */}
      <div className="p-3.5 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              void handleUpdateSettings({
                language: settings.language === 'bn' ? 'en' : 'bn',
              })
            }
            className="flex-1 min-w-0 py-1.5 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap truncate cursor-pointer"
          >
            {settings.language === 'bn' ? 'English' : 'বাংলা'}
          </button>
          <button
            type="button"
            onClick={togglePrivacy}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            aria-label={privacyMode ? t.privacyShow : t.privacyHide}
            title={privacyMode ? t.privacyShow : t.privacyHide}
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={isRefreshing}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            aria-label={settings.language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh'}
            title={settings.language === 'bn' ? 'রিফ্রেশ করুন' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() =>
              void handleUpdateSettings({
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            aria-label={settings.theme === 'dark' ? t.lightMode : t.darkMode}
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setMobileNavOpen(false);
            }}
            className="flex-1 min-w-0 flex items-center gap-3 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left cursor-pointer"
          >
            {(googleUser?.photoURL || PROFILE_AVATAR) && !avatarFailed ? (
              <img
                src={googleUser?.photoURL || PROFILE_AVATAR}
                alt={googleUser?.displayName || settings.profileName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(googleUser?.displayName || settings.profileName).slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {googleUser?.displayName || settings.profileName}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {googleUser?.email || t.brandTag}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => void handleGoogleSignOut()}
            aria-label={settings.language === 'bn' ? 'সাইন আউট' : 'Sign out'}
            title={settings.language === 'bn' ? 'সাইন আউট' : 'Sign out'}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F7F9] dark:bg-[#070A11]">
        <div className="w-7 h-7 rounded-full border-2 border-teal-700/20 border-t-teal-700 dark:border-teal-400/20 dark:border-t-teal-400 animate-spin" />
      </div>
    );
  }

  if (needsAuth) {
    return (
      <AuthGate
        language={settings.language}
        theme={settings.theme}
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
          setSettings((prev) => ({
            ...prev,
            theme: prev.theme === 'dark' ? 'light' : 'dark',
          }))
        }
      />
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
    <div className="min-h-screen flex bg-[#F6F7F9] dark:bg-[#070A11] text-slate-900 dark:text-slate-100">
      <PullToRefresh
        language={settings.language}
        disabled={modalOpen || commandOpen || mobileNavOpen}
        onRefresh={handleManualRefresh}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-[#0B0F1A] border-r border-slate-200/75 dark:border-slate-800/80 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/55 animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="w-[264px] max-w-[82vw] h-full bg-white dark:bg-[#0B0F1A] border-r border-slate-200/80 dark:border-slate-800/80 surface-elevated">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 lg:h-16 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 bg-[#F6F7F9]/98 dark:bg-[#070A11]/98 border-b border-slate-200/70 dark:border-slate-800/70">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-gradient-to-br from-teal-600 to-teal-800 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </div>
            <h1 className="text-[15px] sm:text-[18px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 truncate">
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
              className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={privacyMode ? t.privacyShow : t.privacyHide}
              title={privacyMode ? t.privacyShow : t.privacyHide}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            {showMonthSelector && (
              <div className="hidden sm:flex items-center rounded-xl bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  disabled={monthOptions.indexOf(selectedMonth) >= monthOptions.length - 1}
                  aria-label="Previous month"
                  className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  aria-label={t.monthLabel}
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2 py-2 text-xs font-medium bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  {monthOptions.map((m) => (
                    <option key={m} value={m} className="bg-white dark:bg-slate-900">
                      {formatMonthLabel(m, settings.language)}
                    </option>
                  ))}
                  <option value="all" className="bg-white dark:bg-slate-900">
                    {t.allTime}
                  </option>
                </select>
                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  disabled={selectedMonth === 'all' || monthOptions.indexOf(selectedMonth) <= 0}
                  aria-label="Next month"
                  className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-30 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-4 text-[13px] font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-xl shadow-xs active:scale-[0.98] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addEntry}</span>
            </button>
            {showMonthSelector && (
              <select
                aria-label={t.monthLabel}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="sm:hidden min-h-[38px] max-w-[122px] px-2 py-1.5 text-xs font-medium rounded-xl bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 truncate"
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

        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-24 lg:pb-10 max-w-[1380px] w-full mx-auto min-w-0">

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
              loading={loading}
              privacyMode={privacyMode}
              onAddEntry={handleOpenAdd}
              onOpenTransfer={handleOpenTransfer}
              onRecordRecurring={handleRecordRecurring}
              onQuickCreate={handleQuickCreate}
              onEditEntry={handleOpenEdit}
              onDeleteEntry={handleDeleteTx}
              onNavigate={(tab) => {
                if (tab === 'transactions') {
                  setTxDrill({ category: 'all', account: 'all' });
                }
                setActiveTab(tab);
              }}
              onDrillDown={handleDrillDown}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              settings={settings}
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
              privacyMode={privacyMode}
              onCreate={handleCreateRecurring}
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
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingView
              settings={settings}
              items={shoppingItems}
              privacyMode={privacyMode}
              onAdd={handleAddShopping}
              onToggle={handleToggleShopping}
              onDelete={handleDeleteShopping}
              onCheckout={handleCheckoutShopping}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              health={health}
              googleUser={googleUser}
              onRequireReauth={() => void handleGoogleSignIn()}
              onSignOut={() => void handleGoogleSignOut()}
              onUpdateSettings={handleUpdateSettings}
              onDataChanged={async (msg) => {
                await loadAll();
                showToast(msg);
              }}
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
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-[#0B0F1A] border-t border-slate-200/80 dark:border-slate-800/80 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14 px-1">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none truncate max-w-full px-0.5">
              {t.navHomeShort}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'transactions'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ListOrdered className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none truncate max-w-full px-0.5">
              {t.navTransactions}
            </span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            aria-label={t.addEntry}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform">
              <Plus className="w-5 h-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('budgets')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'budgets'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <PieChart className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none truncate max-w-full px-0.5">
              {t.navBudgets}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label={t.navMore}
            aria-expanded={mobileNavOpen}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'analytics' ||
              activeTab === 'goals' ||
              activeTab === 'recurring' ||
              activeTab === 'debts' ||
              activeTab === 'shopping' ||
              activeTab === 'settings' ||
              activeTab === 'admin'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none truncate max-w-full px-0.5">
              {t.navMore}
            </span>
          </button>
        </div>
      </nav>

      {/* Command Palette (Ctrl+K / Cmd+K) */}
      <CommandPalette
        open={commandOpen}
        settings={settings}
        privacyMode={privacyMode}
        transactions={recentTx}
        onClose={() => setCommandOpen(false)}
        onNavigate={(tab) => setActiveTab(tab)}
        onAddEntry={handleOpenAdd}
        onOpenTransfer={handleOpenTransfer}
        onQuickCreate={handleQuickCreate}
        onExportCsv={() =>
          downloadTransactionsCsv(
            recentTx,
            `artho-expenses-${selectedMonth === 'all' ? 'all' : selectedMonth}.csv`
          )
        }
        onEditTx={handleOpenEdit}
        onTogglePrivacy={togglePrivacy}
        onToggleTheme={() =>
          void handleUpdateSettings({
            theme: settings.theme === 'dark' ? 'light' : 'dark',
          })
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
        initialType={modalInitialType}
        settings={settings}
        recentTransactions={recentTx}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
          setModalInitialType('expense');
        }}
        onSaved={refreshCore}
        onCreate={handleCreateTx}
        onUpdate={handleUpdateTx}
        onDelete={handleDeleteTx}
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
