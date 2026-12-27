import { useCallback, useEffect, useState } from 'react';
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
  Repeat,
  Search,
  Settings,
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
import { api } from './lib/api';
import { COPY } from './lib/i18n';
import {
  formatMonthLabel,
  getCurrentMonth,
  getRecentMonthOptions,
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
import { TransactionModal } from './components/TransactionModal';
import { CommandPalette } from './components/CommandPalette';
import { UndoToast } from './components/UndoToast';
import { AuthGate } from './components/AuthGate';
import {
  initGoogleAuth,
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
  | 'settings';

const PROFILE_AVATAR = '/src/assets/images/user_profile_avatar_1798308188760.jpg';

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
  const [error, setError] = useState('');
  const [toastState, setToastState] = useState<{
    id: number;
    message: string;
    undo?: () => void;
  } | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Google Auth & Drive access state (access token held strictly in memory)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the server');
    } finally {
      setLoading(false);
    }
  }, [selectedMonth, analyticsRange, effectiveBudgetMonth]);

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
      (signedInUser, accessToken) => {
        setGoogleUser(signedInUser);
        setGoogleAccessToken(accessToken);
        setAvatarFailed(false);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setGoogleUser(null);
        setGoogleAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!needsAuth) {
      void loadAll();
    }
  }, [needsAuth, loadAll]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogle();
      setGoogleUser(result.user);
      setGoogleAccessToken(result.accessToken);
      setAvatarFailed(false);
      setNeedsAuth(false);
      setIsCheckingAuth(false);
      showToast(
        settings.language === 'bn'
          ? 'Google অ্যাকাউন্টে সাইন ইন সম্পন্ন হয়েছে।'
          : 'Signed in with Google.'
      );
    } catch (err) {
      console.error('Google sign-in failed:', err);
      setAuthNotice(
        settings.language === 'bn'
          ? 'সাইন-ইন বাতিল হয়েছে বা পপ-আপ ব্লক হয়েছে। পপ-আপ চালু করে আবার চেষ্টা করুন।'
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.'
      );
    } finally {
      setIsSigningIn(false);
    }
  }, [settings.language, showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    await signOutGoogle();
    setGoogleUser(null);
    setGoogleAccessToken(null);
    setNeedsAuth(true);
    setMobileNavOpen(false);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+K for Command Palette, N to quickly log an expense
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
  }, [modalOpen, commandOpen]);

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
  ];

  const pageTitle = navItems.find((i) => i.key === activeTab)?.label ?? t.navOverview;
  const showMonthSelector =
    activeTab !== 'goals' &&
    activeTab !== 'recurring' &&
    activeTab !== 'debts' &&
    activeTab !== 'shopping' &&
    activeTab !== 'settings';

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {t.brand}
          </span>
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

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
        {navItems.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveTab(key);
                setMobileNavOpen(false);
              }}
              className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 ring-1 ring-inset ring-teal-200/70 dark:ring-teal-800/60'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Profile + Quick controls */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              void handleUpdateSettings({
                language: settings.language === 'bn' ? 'en' : 'bn',
              })
            }
            className="flex-1 py-1.5 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            {settings.language === 'bn' ? 'English' : 'বাংলা'}
          </button>
          <button
            type="button"
            onClick={togglePrivacy}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={privacyMode ? t.privacyShow : t.privacyHide}
            title={privacyMode ? t.privacyShow : t.privacyHide}
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() =>
              void handleUpdateSettings({
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#090D16]">
        <div className="w-8 h-8 rounded-full border-2 border-teal-700/20 border-t-teal-700 animate-spin" />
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

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800/80 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/45 backdrop-blur-[2px] animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="w-[264px] max-w-[82vw] h-full bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800/80 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 lg:h-16 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-3 bg-[#F8FAFC]/90 dark:bg-[#090D16]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </div>
            <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label={t.commandPlaceholder}
              title="Ctrl+K"
              className="min-h-[38px] min-w-[38px] sm:min-w-0 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span className="hidden md:inline text-[11px] font-mono">⌘K</span>
            </button>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={privacyMode ? t.privacyShow : t.privacyHide}
              title={privacyMode ? t.privacyShow : t.privacyHide}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            {showMonthSelector && (
              <div className="hidden sm:flex items-center rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden">
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  disabled={monthOptions.indexOf(selectedMonth) >= monthOptions.length - 1}
                  aria-label="Previous month"
                  className="px-1.5 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  aria-label={t.monthLabel}
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2 py-2 text-xs font-medium bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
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
                  className="px-1.5 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleOpenAdd}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addEntry}</span>
            </button>
            {showMonthSelector && (
              <select
                aria-label={t.monthLabel}
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="sm:hidden min-h-[38px] max-w-[122px] px-2 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 truncate"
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

        <main className="flex-1 px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-24 lg:pb-8 max-w-[1360px] w-full mx-auto min-w-0">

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
              onDeleteEntry={handleDeleteTx}
              onBulkDelete={handleBulkDeleteTx}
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
              googleAccessToken={googleAccessToken}
              onRequireReauth={() => void handleGoogleSignIn()}
              onSignOut={() => void handleGoogleSignOut()}
              onUpdateSettings={handleUpdateSettings}
              onDataChanged={async (msg) => {
                await loadAll();
                showToast(msg);
              }}
            />
          )}
          </div>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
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
              activeTab === 'settings'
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
