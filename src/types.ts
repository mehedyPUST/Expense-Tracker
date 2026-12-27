export type TransactionType = 'expense' | 'income' | 'transfer';

export type DebtDirection = 'lent' | 'borrowed';

export type Language = 'bn' | 'en';

export type CurrencyCode = 'BDT' | 'USD' | 'EUR' | 'GBP' | 'INR';

export type ThemeMode = 'light' | 'dark';

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  account: string;
  toAccount?: string;
  date: string; // YYYY-MM-DD
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  category: string;
  limit: number;
  month: string; // YYYY-MM
  spent?: number;
  percent?: number;
  remaining?: number;
  dailyAllowance?: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  savedAmount: number;
  deadline: string; // YYYY-MM-DD
  category: string;
  note: string;
  createdAt: string;
}

export interface RecurringRule {
  id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  account: string;
  frequency: RecurringFrequency;
  nextDueDate: string; // YYYY-MM-DD
  active: boolean;
  lastRecordedAt?: string;
}

export interface DebtEntry {
  id: string;
  person: string;
  direction: DebtDirection; // 'lent' = Receivable (পাওনা), 'borrowed' = Payable (দেনা)
  amount: number;
  paidAmount: number;
  date: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  note: string;
  settled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  estimatedPrice: number;
  checked: boolean;
  createdAt: string;
}

export interface AppSettings {
  language: Language;
  currency: CurrencyCode;
  theme: ThemeMode;
  profileName: string;
  monthlyIncomeGoal: number;
  accounts: string[];
  expenseCategories: string[];
  incomeCategories: string[];
  basicAddress?: string;
  onboardingCompleted?: boolean;
}

export interface StoreSnapshot {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  recurring: RecurringRule[];
  debts: DebtEntry[];
  shoppingList: ShoppingItem[];
  settings: AppSettings;
}

export interface HealthStatus {
  status: 'ok';
  storage: 'firestore' | 'mongodb' | 'local-json';
  mongoConfigured: boolean;
  counts: {
    transactions: number;
    budgets: number;
    goals: number;
    recurring: number;
    debts: number;
    shoppingList: number;
  };
}

export interface WalletBalance {
  account: string;
  balance: number;
  income: number;
  expense: number;
  transferIn: number;
  transferOut: number;
  count: number;
}

export interface SpendingInsights {
  projectedMonthExpense: number;
  daysElapsed: number;
  daysInMonth: number;
  topExpenseTitle: string;
  topExpenseAmount: number;
  topExpenseCategory: string;
  fastestGrowingCategory: {
    category: string;
    current: number;
    previous: number;
    deltaAmount: number;
  } | null;
  totalLiquidBalance: number;
}

export interface AnalyticsResponse {
  period: string;
  rangeMonths: number;
  summary: {
    totalIncome: number;
    totalExpense: number;
    netBalance: number;
    savingsRate: number;
    prevIncome: number;
    prevExpense: number;
    incomeDeltaPct: number;
    expenseDeltaPct: number;
    transactionCount: number;
    avgDailyExpense: number;
  };
  insights: SpendingInsights;
  walletBalances: WalletBalance[];
  monthlySeries: Array<{
    month: string;
    label: string;
    income: number;
    expense: number;
    savings: number;
  }>;
  dailySeries: Array<{
    date: string;
    day: string;
    income: number;
    expense: number;
    cumulativeExpense: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    amount: number;
    percent: number;
    count: number;
    avg: number;
  }>;
  accountBreakdown: Array<{
    account: string;
    income: number;
    expense: number;
    balance: number;
    count: number;
  }>;
}
