import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { db } from './server/db';
import { DEFAULT_SETTINGS } from './server/seed';
import { verifyFirebaseIdToken, type VerifiedFirebaseUser } from './server/auth';
import type {
  AnalyticsResponse,
  Budget,
  DebtEntry,
  RecurringFrequency,
  RecurringRule,
  SavingsGoal,
  ShoppingItem,
  StoreSnapshot,
  Transaction,
  WalletBalance,
} from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;

// ---- Zod Validation Schemas ----
const transactionCreateSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(140),
    amount: z.number().finite().positive('Amount must be greater than zero').max(1_000_000_000),
    type: z.enum(['expense', 'income', 'transfer']),
    category: z.string().trim().min(1).max(60),
    account: z.string().trim().min(1).max(60),
    toAccount: z.string().trim().min(1).max(60).optional(),
    date: z.string().regex(DATE_RE, 'Date must be YYYY-MM-DD'),
    note: z.string().trim().max(500).optional().default(''),
  })
  .refine((d) => d.type !== 'transfer' || (Boolean(d.toAccount) && d.toAccount !== d.account), {
    message: 'Transfer destination must differ from source account',
    path: ['toAccount'],
  });

const transactionUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  amount: z.number().finite().positive().max(1_000_000_000).optional(),
  type: z.enum(['expense', 'income', 'transfer']).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  account: z.string().trim().min(1).max(60).optional(),
  toAccount: z.string().trim().min(1).max(60).optional(),
  date: z.string().regex(DATE_RE).optional(),
  note: z.string().trim().max(500).optional(),
});

const debtCreateSchema = z.object({
  person: z.string().trim().min(1, 'Person name is required').max(100),
  direction: z.enum(['lent', 'borrowed']),
  amount: z.number().finite().positive().max(1_000_000_000),
  paidAmount: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
  date: z.string().regex(DATE_RE),
  dueDate: z.string().regex(DATE_RE).optional().or(z.literal('')),
  note: z.string().trim().max(300).optional().default(''),
});

const debtPaySchema = z.object({
  amount: z.number().finite().positive().max(1_000_000_000),
});

const shoppingCreateSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(120),
  quantity: z.string().trim().max(40).optional().default(''),
  estimatedPrice: z.number().finite().min(0).max(10_000_000).optional().default(0),
});

const shoppingUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  quantity: z.string().trim().max(40).optional(),
  estimatedPrice: z.number().finite().min(0).max(10_000_000).optional(),
  checked: z.boolean().optional(),
});

const shoppingCheckoutSchema = z.object({
  account: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(60).optional().default('Groceries'),
  totalAmount: z.number().finite().positive().max(100_000_000),
  title: z.string().trim().min(1).max(140),
  date: z.string().regex(DATE_RE),
});

const budgetUpsertSchema = z.object({
  category: z.string().trim().min(1).max(60),
  limit: z.number().finite().positive().max(1_000_000_000),
  month: z.string().regex(MONTH_RE),
});

const goalCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  targetAmount: z.number().finite().positive().max(1_000_000_000),
  savedAmount: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
  deadline: z.string().regex(DATE_RE),
  category: z.string().trim().min(1).max(40).optional().default('Savings'),
  note: z.string().trim().max(300).optional().default(''),
});

const goalUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  targetAmount: z.number().finite().positive().max(1_000_000_000).optional(),
  savedAmount: z.number().finite().min(0).max(1_000_000_000).optional(),
  contributeAmount: z.number().finite().positive().max(1_000_000_000).optional(),
  deadline: z.string().regex(DATE_RE).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  note: z.string().trim().max(300).optional(),
});

const recurringCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  amount: z.number().finite().positive().max(1_000_000_000),
  type: z.enum(['expense', 'income']),
  category: z.string().trim().min(1).max(60),
  account: z.string().trim().min(1).max(60),
  frequency: z.enum(['weekly', 'monthly', 'yearly']),
  nextDueDate: z.string().regex(DATE_RE),
  active: z.boolean().optional().default(true),
});

const recurringUpdateSchema = recurringCreateSchema.partial();

const settingsUpdateSchema = z.object({
  language: z.enum(['bn', 'en']).optional(),
  currency: z.enum(['BDT', 'USD', 'EUR', 'GBP', 'INR']).optional(),
  theme: z.enum(['light', 'dark']).optional(),
  profileName: z.string().trim().min(1).max(80).optional(),
  monthlyIncomeGoal: z.number().finite().min(0).max(1_000_000_000).optional(),
  accounts: z.array(z.string().trim().min(1).max(40)).min(1).max(20).optional(),
  expenseCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(30).optional(),
  incomeCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(30).optional(),
});

const importSnapshotSchema = z.object({
  transactions: z
    .array(
      z.object({
        id: z.string().regex(ID_RE).optional(),
        title: z.string().trim().min(1).max(140),
        amount: z.number().finite().positive().max(1_000_000_000),
        type: z.enum(['expense', 'income', 'transfer']),
        category: z.string().trim().min(1).max(60),
        account: z.string().trim().min(1).max(60),
        toAccount: z.string().trim().min(1).max(60).optional(),
        date: z.string().regex(DATE_RE),
        note: z.string().trim().max(500).optional().default(''),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(5000),
  budgets: z
    .array(
      budgetUpsertSchema.extend({
        id: z.string().regex(ID_RE).optional(),
      })
    )
    .max(200)
    .optional(),
  goals: z
    .array(
      goalCreateSchema.extend({
        id: z.string().regex(ID_RE).optional(),
        createdAt: z.string().optional(),
      })
    )
    .max(100)
    .optional(),
  recurring: z
    .array(
      recurringCreateSchema.extend({
        id: z.string().regex(ID_RE).optional(),
        lastRecordedAt: z.string().optional(),
      })
    )
    .max(200)
    .optional(),
  debts: z
    .array(
      debtCreateSchema.extend({
        id: z.string().regex(ID_RE).optional(),
        settled: z.boolean().optional(),
        createdAt: z.string().optional(),
        updatedAt: z.string().optional(),
      })
    )
    .max(500)
    .optional(),
  shoppingList: z
    .array(
      shoppingCreateSchema.extend({
        id: z.string().regex(ID_RE).optional(),
        checked: z.boolean().optional(),
        createdAt: z.string().optional(),
      })
    )
    .max(500)
    .optional(),
  settings: settingsUpdateSchema.optional(),
});

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getPreviousMonth(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function advanceDate(dateStr: string, frequency: RecurringFrequency): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (frequency === 'weekly') {
    dt.setDate(dt.getDate() + 7);
  } else if (frequency === 'monthly') {
    const nextMonth = new Date(y, m, 1);
    const maxDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
    dt.setFullYear(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(d, maxDay));
  } else {
    dt.setFullYear(dt.getFullYear() + 1);
  }
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function sanitizeCsvCell(value: string | number): string {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function isValidId(id: string): boolean {
  return ID_RE.test(id);
}

interface AuthedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in session' });
  }
}

type ParsedImportSnapshot = z.infer<typeof importSnapshotSchema>;

async function applyValidatedSnapshot(data: ParsedImportSnapshot): Promise<number> {
  const currentSettings = await db.getSettings();
  const nowIso = new Date().toISOString();
  await db.replaceAll({
    transactions: data.transactions.map((t) => ({
      id: t.id ?? makeId('tx'),
      title: t.title,
      amount: Math.round(t.amount * 100) / 100,
      type: t.type,
      category: t.type === 'transfer' ? 'Transfer' : t.category,
      account: t.account,
      ...(t.toAccount ? { toAccount: t.toAccount } : {}),
      date: t.date,
      note: t.note ?? '',
      createdAt: t.createdAt ?? nowIso,
      updatedAt: t.updatedAt ?? nowIso,
    })),
    budgets: (data.budgets ?? []).map((b) => ({
      id: b.id ?? makeId('bdg'),
      category: b.category,
      limit: Math.round(b.limit * 100) / 100,
      month: b.month,
    })),
    goals: (data.goals ?? []).map((g) => ({
      id: g.id ?? makeId('gol'),
      title: g.title,
      targetAmount: Math.round(g.targetAmount * 100) / 100,
      savedAmount: Math.round((g.savedAmount ?? 0) * 100) / 100,
      deadline: g.deadline,
      category: g.category ?? 'Savings',
      note: g.note ?? '',
      createdAt: g.createdAt ?? nowIso,
    })),
    recurring: (data.recurring ?? []).map((r) => ({
      id: r.id ?? makeId('rec'),
      title: r.title,
      amount: Math.round(r.amount * 100) / 100,
      type: r.type,
      category: r.category,
      account: r.account,
      frequency: r.frequency,
      nextDueDate: r.nextDueDate,
      active: r.active ?? true,
      lastRecordedAt: r.lastRecordedAt,
    })),
    debts: (data.debts ?? []).map((d) => {
      const paid = Math.min(d.amount, d.paidAmount ?? 0);
      return {
        id: d.id ?? makeId('dbt'),
        person: d.person,
        direction: d.direction,
        amount: Math.round(d.amount * 100) / 100,
        paidAmount: Math.round(paid * 100) / 100,
        date: d.date,
        dueDate: d.dueDate || undefined,
        note: d.note ?? '',
        settled: d.settled ?? paid >= d.amount,
        createdAt: d.createdAt ?? nowIso,
        updatedAt: d.updatedAt ?? nowIso,
      };
    }),
    shoppingList: (data.shoppingList ?? []).map((s) => ({
      id: s.id ?? makeId('shp'),
      name: s.name,
      quantity: s.quantity ?? '',
      estimatedPrice: Math.round((s.estimatedPrice ?? 0) * 100) / 100,
      checked: s.checked ?? false,
      createdAt: s.createdAt ?? nowIso,
    })),
    settings: {
      ...currentSettings,
      ...(data.settings ?? {}),
    },
  });
  return data.transactions.length;
}

function buildAnalytics(
  transactions: Transaction[],
  periodMonth: string,
  rangeMonths: number,
  knownAccounts: string[]
): AnalyticsResponse {
  const isAll = periodMonth === 'all';
  const targetMonth = isAll ? getCurrentMonth() : periodMonth;
  const prevMonth = getPreviousMonth(targetMonth);

  const inPeriod = isAll
    ? transactions
    : transactions.filter((t) => t.date.startsWith(targetMonth));
  const inPrev = isAll
    ? []
    : transactions.filter((t) => t.date.startsWith(prevMonth));

  const totalIncome = inPeriod
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = inPeriod
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevIncome = inPrev
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevExpense = inPrev
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const netBalance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;
  const incomeDeltaPct =
    prevIncome > 0 ? ((totalIncome - prevIncome) / prevIncome) * 100 : 0;
  const expenseDeltaPct =
    prevExpense > 0 ? ((totalExpense - prevExpense) / prevExpense) * 100 : 0;

  const [ty, tm] = targetMonth.split('-').map(Number);
  const daysInTargetMonth = new Date(ty, tm, 0).getDate();
  const now = new Date();
  const elapsedDays =
    isAll
      ? Math.max(1, new Set(inPeriod.map((t) => t.date)).size)
      : targetMonth === getCurrentMonth()
        ? Math.max(1, now.getDate())
        : daysInTargetMonth;
  const avgDailyExpense = totalExpense / elapsedDays;
  const projectedMonthExpense =
    targetMonth === getCurrentMonth() && !isAll
      ? avgDailyExpense * daysInTargetMonth
      : totalExpense;

  // All-time live wallet balances (income - expense + transferIn - transferOut)
  const walletMap = new Map<string, WalletBalance>();
  for (const name of knownAccounts) {
    walletMap.set(name, {
      account: name,
      balance: 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      count: 0,
    });
  }
  const ensureWallet = (name: string): WalletBalance => {
    let w = walletMap.get(name);
    if (!w) {
      w = { account: name, balance: 0, income: 0, expense: 0, transferIn: 0, transferOut: 0, count: 0 };
      walletMap.set(name, w);
    }
    return w;
  };
  for (const tx of transactions) {
    const src = ensureWallet(tx.account);
    if (tx.type === 'income') {
      src.income += tx.amount;
      src.balance += tx.amount;
      src.count += 1;
    } else if (tx.type === 'expense') {
      src.expense += tx.amount;
      src.balance -= tx.amount;
      src.count += 1;
    } else if (tx.type === 'transfer' && tx.toAccount) {
      src.transferOut += tx.amount;
      src.balance -= tx.amount;
      src.count += 1;
      const dst = ensureWallet(tx.toAccount);
      dst.transferIn += tx.amount;
      dst.balance += tx.amount;
      dst.count += 1;
    }
  }
  const walletBalances = [...walletMap.values()];
  const totalLiquidBalance = walletBalances.reduce((s, w) => s + w.balance, 0);

  // Monthly cash flow series (exclude transfers)
  const monthlySeries: AnalyticsResponse['monthlySeries'] = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = rangeMonths - 1; i >= 0; i -= 1) {
    const dt = new Date(ty, tm - 1 - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNames[dt.getMonth()]} ${String(dt.getFullYear()).slice(-2)}`;
    const slice = transactions.filter((t) => t.date.startsWith(key));
    const income = slice.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = slice.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    monthlySeries.push({ month: key, label, income, expense, savings: income - expense });
  }

  // Daily series for selected month
  const dailySeries: AnalyticsResponse['dailySeries'] = [];
  let cumulativeExpense = 0;
  const maxDayPlot = targetMonth === getCurrentMonth() ? Math.min(daysInTargetMonth, now.getDate()) : daysInTargetMonth;
  for (let d = 1; d <= maxDayPlot; d += 1) {
    const dateKey = `${targetMonth}-${String(d).padStart(2, '0')}`;
    const dayTx = transactions.filter((t) => t.date === dateKey);
    const income = dayTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = dayTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    cumulativeExpense += expense;
    dailySeries.push({
      date: dateKey,
      day: String(d).padStart(2, '0'),
      income,
      expense,
      cumulativeExpense,
    });
  }

  // Category breakdown (expenses)
  const catMap = new Map<string, { amount: number; count: number }>();
  const prevCatMap = new Map<string, number>();
  let topTx: Transaction | null = null;

  for (const tx of inPeriod) {
    if (tx.type !== 'expense') continue;
    const prev = catMap.get(tx.category) ?? { amount: 0, count: 0 };
    catMap.set(tx.category, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    if (!topTx || tx.amount > topTx.amount) topTx = tx;
  }
  for (const tx of inPrev) {
    if (tx.type !== 'expense') continue;
    prevCatMap.set(tx.category, (prevCatMap.get(tx.category) ?? 0) + tx.amount);
  }

  const categoryBreakdown = [...catMap.entries()]
    .map(([category, v]) => ({
      category,
      amount: v.amount,
      percent: totalExpense > 0 ? (v.amount / totalExpense) * 100 : 0,
      count: v.count,
      avg: v.count > 0 ? v.amount / v.count : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  let fastestGrowingCategory: AnalyticsResponse['insights']['fastestGrowingCategory'] = null;
  if (!isAll) {
    for (const item of categoryBreakdown) {
      const prevAmt = prevCatMap.get(item.category) ?? 0;
      const delta = item.amount - prevAmt;
      if (delta > 0 && (!fastestGrowingCategory || delta > fastestGrowingCategory.deltaAmount)) {
        fastestGrowingCategory = {
          category: item.category,
          current: item.amount,
          previous: prevAmt,
          deltaAmount: delta,
        };
      }
    }
  }

  // Account breakdown (selected period)
  const accMap = new Map<string, { income: number; expense: number; count: number }>();
  for (const tx of inPeriod) {
    if (tx.type === 'transfer') continue;
    const prev = accMap.get(tx.account) ?? { income: 0, expense: 0, count: 0 };
    if (tx.type === 'income') prev.income += tx.amount;
    else prev.expense += tx.amount;
    prev.count += 1;
    accMap.set(tx.account, prev);
  }
  const accountBreakdown = [...accMap.entries()]
    .map(([account, v]) => ({
      account,
      income: v.income,
      expense: v.expense,
      balance: v.income - v.expense,
      count: v.count,
    }))
    .sort((a, b) => b.expense + b.income - (a.expense + a.income));

  return {
    period: periodMonth,
    rangeMonths,
    summary: {
      totalIncome,
      totalExpense,
      netBalance,
      savingsRate,
      prevIncome,
      prevExpense,
      incomeDeltaPct,
      expenseDeltaPct,
      transactionCount: inPeriod.length,
      avgDailyExpense,
    },
    insights: {
      projectedMonthExpense,
      daysElapsed: elapsedDays,
      daysInMonth: daysInTargetMonth,
      topExpenseTitle: topTx?.title ?? '',
      topExpenseAmount: topTx?.amount ?? 0,
      topExpenseCategory: topTx?.category ?? '',
      fastestGrowingCategory,
      totalLiquidBalance,
    },
    walletBalances,
    monthlySeries,
    dailySeries,
    categoryBreakdown,
    accountBreakdown,
  };
}

async function startServer() {
  await db.init();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Lightweight security headers (no X-Frame-Options so AI Studio preview iframe works)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- Health ----
  app.get('/api/health', async (_req: Request, res: Response) => {
    const snapshot = await db.getSnapshot();
    res.json({
      status: 'ok',
      storage: db.getBackend(),
      mongoConfigured: db.isMongoConfigured(),
      counts: {
        transactions: snapshot.transactions.length,
        budgets: snapshot.budgets.length,
        goals: snapshot.goals.length,
        recurring: snapshot.recurring.length,
        debts: (snapshot.debts ?? []).length,
        shoppingList: (snapshot.shoppingList ?? []).length,
      },
    });
  });

  // ---- Transactions ----
  app.get('/api/transactions', async (req: Request, res: Response) => {
    const all = await db.listTransactions();
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const account = typeof req.query.account === 'string' ? req.query.account : 'all';
    const month = typeof req.query.month === 'string' ? req.query.month : 'all';
    const from = typeof req.query.from === 'string' && DATE_RE.test(req.query.from) ? req.query.from : '';
    const to = typeof req.query.to === 'string' && DATE_RE.test(req.query.to) ? req.query.to : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';

    let items = all.filter((tx) => {
      if (type !== 'all' && tx.type !== type) return false;
      if (category !== 'all' && tx.category !== category) return false;
      if (account !== 'all' && tx.account !== account) return false;
      if (month !== 'all' && MONTH_RE.test(month) && !tx.date.startsWith(month)) return false;
      if (from && tx.date < from) return false;
      if (to && tx.date > to) return false;
      if (search) {
        const hay = `${tx.title} ${tx.category} ${tx.account} ${tx.note}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    items = [...items].sort((a, b) => {
      switch (sort) {
        case 'date_asc':
          return a.date.localeCompare(b.date);
        case 'amount_desc':
          return b.amount - a.amount;
        case 'amount_asc':
          return a.amount - b.amount;
        default:
          return b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date);
      }
    });

    const totalIncome = items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    res.json({
      items,
      totals: {
        count: items.length,
        income: totalIncome,
        expense: totalExpense,
        net: totalIncome - totalExpense,
      },
    });
  });

  app.post('/api/transactions', async (req: Request, res: Response) => {
    const parsed = transactionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transaction data', details: parsed.error.flatten() });
      return;
    }
    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: makeId('tx'),
      title: parsed.data.title,
      amount: Math.round(parsed.data.amount * 100) / 100,
      type: parsed.data.type,
      category: parsed.data.type === 'transfer' ? 'Transfer' : parsed.data.category,
      account: parsed.data.account,
      ...(parsed.data.type === 'transfer' && parsed.data.toAccount
        ? { toAccount: parsed.data.toAccount }
        : {}),
      date: parsed.data.date,
      note: parsed.data.note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const created = await db.createTransaction(tx);
    res.status(201).json(created);
  });

  app.put('/api/transactions/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid transaction ID' });
      return;
    }
    const parsed = transactionUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }
    const patch = {
      ...parsed.data,
      ...(typeof parsed.data.amount === 'number'
        ? { amount: Math.round(parsed.data.amount * 100) / 100 }
        : {}),
    };
    const updated = await db.updateTransaction(id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/transactions/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid transaction ID' });
      return;
    }
    const deleted = await db.deleteTransaction(id);
    if (!deleted) {
      res.status(404).json({ error: 'Transaction not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Analytics ----
  app.get('/api/analytics', async (req: Request, res: Response) => {
    const rawMonth = typeof req.query.month === 'string' ? req.query.month : getCurrentMonth();
    const month = rawMonth === 'all' || MONTH_RE.test(rawMonth) ? rawMonth : getCurrentMonth();
    const rawRange = Number(req.query.months);
    const rangeMonths = rawRange === 12 ? 12 : 6;
    const [transactions, settings] = await Promise.all([
      db.listTransactions(),
      db.getSettings(),
    ]);
    res.json(buildAnalytics(transactions, month, rangeMonths, settings.accounts));
  });

  // ---- Budgets ----
  app.get('/api/budgets', async (req: Request, res: Response) => {
    const rawMonth = typeof req.query.month === 'string' ? req.query.month : getCurrentMonth();
    const month = MONTH_RE.test(rawMonth) ? rawMonth : getCurrentMonth();
    const [budgets, transactions] = await Promise.all([
      db.listBudgets(month),
      db.listTransactions(),
    ]);

    const spentMap = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(month)) {
        spentMap.set(tx.category, (spentMap.get(tx.category) ?? 0) + tx.amount);
      }
    }

    const [y, m] = month.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const now = new Date();
    const daysRemaining =
      month === getCurrentMonth() ? Math.max(1, daysInMonth - now.getDate() + 1) : 1;

    const enriched: Budget[] = budgets.map((b) => {
      const spent = spentMap.get(b.category) ?? 0;
      const remaining = b.limit - spent;
      const percent = b.limit > 0 ? (spent / b.limit) * 100 : 0;
      const dailyAllowance = remaining > 0 ? remaining / daysRemaining : 0;
      return { ...b, spent, remaining, percent, dailyAllowance };
    });

    enriched.sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0));
    res.json({ month, items: enriched, daysRemaining });
  });

  app.post('/api/budgets', async (req: Request, res: Response) => {
    const parsed = budgetUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid budget data', details: parsed.error.flatten() });
      return;
    }
    const saved = await db.upsertBudget({
      id: makeId('bdg'),
      category: parsed.data.category,
      limit: Math.round(parsed.data.limit * 100) / 100,
      month: parsed.data.month,
    });
    res.status(201).json(saved);
  });

  app.delete('/api/budgets/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid budget ID' });
      return;
    }
    const ok = await db.deleteBudget(id);
    if (!ok) {
      res.status(404).json({ error: 'Budget not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Savings Goals ----
  app.get('/api/goals', async (_req: Request, res: Response) => {
    const items = await db.listGoals();
    res.json({ items });
  });

  app.post('/api/goals', async (req: Request, res: Response) => {
    const parsed = goalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal data', details: parsed.error.flatten() });
      return;
    }
    const goal: SavingsGoal = {
      id: makeId('gol'),
      title: parsed.data.title,
      targetAmount: Math.round(parsed.data.targetAmount * 100) / 100,
      savedAmount: Math.round(parsed.data.savedAmount * 100) / 100,
      deadline: parsed.data.deadline,
      category: parsed.data.category,
      note: parsed.data.note,
      createdAt: new Date().toISOString(),
    };
    const created = await db.createGoal(goal);
    res.status(201).json(created);
  });

  app.patch('/api/goals/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid goal ID' });
      return;
    }
    const parsed = goalUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal update', details: parsed.error.flatten() });
      return;
    }
    const goals = await db.listGoals();
    const current = goals.find((g) => g.id === id);
    if (!current) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    const { contributeAmount, ...rest } = parsed.data;
    const nextSaved =
      typeof contributeAmount === 'number'
        ? current.savedAmount + contributeAmount
        : typeof rest.savedAmount === 'number'
          ? rest.savedAmount
          : current.savedAmount;

    const updated = await db.updateGoal(id, {
      ...rest,
      savedAmount: Math.round(nextSaved * 100) / 100,
    });
    res.json(updated);
  });

  app.delete('/api/goals/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid goal ID' });
      return;
    }
    const ok = await db.deleteGoal(id);
    if (!ok) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Recurring Rules ----
  app.get('/api/recurring', async (_req: Request, res: Response) => {
    const items = await db.listRecurring();
    res.json({ items });
  });

  app.post('/api/recurring', async (req: Request, res: Response) => {
    const parsed = recurringCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recurring bill data', details: parsed.error.flatten() });
      return;
    }
    const rule: RecurringRule = {
      id: makeId('rec'),
      title: parsed.data.title,
      amount: Math.round(parsed.data.amount * 100) / 100,
      type: parsed.data.type,
      category: parsed.data.category,
      account: parsed.data.account,
      frequency: parsed.data.frequency,
      nextDueDate: parsed.data.nextDueDate,
      active: parsed.data.active,
    };
    const created = await db.createRecurring(rule);
    res.status(201).json(created);
  });

  app.patch('/api/recurring/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid recurring ID' });
      return;
    }
    const parsed = recurringUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recurring update', details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateRecurring(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Recurring rule not found' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/recurring/:id/record', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid recurring ID' });
      return;
    }
    const rule = await db.getRecurringById(id);
    if (!rule) {
      res.status(404).json({ error: 'Recurring rule not found' });
      return;
    }
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const tx: Transaction = {
      id: makeId('tx'),
      title: rule.title,
      amount: rule.amount,
      type: rule.type,
      category: rule.category,
      account: rule.account,
      date: todayStr,
      note: 'Recorded from recurring schedule',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    await db.createTransaction(tx);
    const updatedRule = await db.updateRecurring(rule.id, {
      lastRecordedAt: todayStr,
      nextDueDate: advanceDate(rule.nextDueDate, rule.frequency),
    });
    res.status(201).json({ transaction: tx, recurring: updatedRule });
  });

  app.delete('/api/recurring/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid recurring ID' });
      return;
    }
    const ok = await db.deleteRecurring(id);
    if (!ok) {
      res.status(404).json({ error: 'Recurring rule not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Debts / Qard Hasan (Interest-free lending & borrowing) ----
  app.get('/api/debts', async (_req: Request, res: Response) => {
    const items = await db.listDebts();
    const totalLent = items
      .filter((d) => d.direction === 'lent')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const totalBorrowed = items
      .filter((d) => d.direction === 'borrowed')
      .reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    res.json({ items, totals: { totalLent, totalBorrowed, net: totalLent - totalBorrowed } });
  });

  app.post('/api/debts', async (req: Request, res: Response) => {
    const parsed = debtCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid debt entry', details: parsed.error.flatten() });
      return;
    }
    const nowIso = new Date().toISOString();
    const paid = Math.min(parsed.data.amount, parsed.data.paidAmount ?? 0);
    const entry: DebtEntry = {
      id: makeId('dbt'),
      person: parsed.data.person,
      direction: parsed.data.direction,
      amount: Math.round(parsed.data.amount * 100) / 100,
      paidAmount: Math.round(paid * 100) / 100,
      date: parsed.data.date,
      dueDate: parsed.data.dueDate || undefined,
      note: parsed.data.note,
      settled: paid >= parsed.data.amount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const created = await db.createDebt(entry);
    res.status(201).json(created);
  });

  app.post('/api/debts/:id/pay', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid debt ID' });
      return;
    }
    const parsed = debtPaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid repayment amount', details: parsed.error.flatten() });
      return;
    }
    const debts = await db.listDebts();
    const target = debts.find((d) => d.id === id);
    if (!target) {
      res.status(404).json({ error: 'Debt record not found' });
      return;
    }
    const nextPaid = Math.min(target.amount, target.paidAmount + parsed.data.amount);
    const updated = await db.updateDebt(id, {
      paidAmount: Math.round(nextPaid * 100) / 100,
      settled: nextPaid >= target.amount,
    });
    res.json(updated);
  });

  app.delete('/api/debts/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid debt ID' });
      return;
    }
    const ok = await db.deleteDebt(id);
    if (!ok) {
      res.status(404).json({ error: 'Debt record not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Shopping / Bazaar Checklist ----
  app.get('/api/shopping', async (_req: Request, res: Response) => {
    const items = await db.listShoppingItems();
    const totalEstimated = items.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const checkedEstimated = items
      .filter((i) => i.checked)
      .reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    res.json({ items, totals: { totalEstimated, checkedEstimated, count: items.length } });
  });

  app.post('/api/shopping', async (req: Request, res: Response) => {
    const parsed = shoppingCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shopping item', details: parsed.error.flatten() });
      return;
    }
    const item: ShoppingItem = {
      id: makeId('shp'),
      name: parsed.data.name,
      quantity: parsed.data.quantity,
      estimatedPrice: Math.round(parsed.data.estimatedPrice * 100) / 100,
      checked: false,
      createdAt: new Date().toISOString(),
    };
    res.status(201).json(await db.createShoppingItem(item));
  });

  app.patch('/api/shopping/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid shopping item ID' });
      return;
    }
    const parsed = shoppingUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shopping update', details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateShoppingItem(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/shopping/checkout', async (req: Request, res: Response) => {
    const parsed = shoppingCheckoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid checkout data', details: parsed.error.flatten() });
      return;
    }
    const items = await db.listShoppingItems();
    const checkedNames = items
      .filter((i) => i.checked)
      .map((i) => (i.quantity ? `${i.name} (${i.quantity})` : i.name))
      .slice(0, 12)
      .join(', ');

    const nowIso = new Date().toISOString();
    const tx: Transaction = {
      id: makeId('tx'),
      title: parsed.data.title,
      amount: Math.round(parsed.data.totalAmount * 100) / 100,
      type: 'expense',
      category: parsed.data.category,
      account: parsed.data.account,
      date: parsed.data.date,
      note: checkedNames.slice(0, 480),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await db.createTransaction(tx);
    const removed = await db.clearCheckedShoppingItems();
    res.status(201).json({ transaction: tx, removedCount: removed });
  });

  app.delete('/api/shopping/:id', async (req: Request, res: Response) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: 'Invalid shopping item ID' });
      return;
    }
    const ok = await db.deleteShoppingItem(id);
    if (!ok) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }
    res.json({ ok: true, id });
  });

  // ---- Settings ----
  app.get('/api/settings', async (_req: Request, res: Response) => {
    res.json(await db.getSettings());
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings data', details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateSettings(parsed.data);
    res.json(updated);
  });

  // ---- Export / Import / Data Management ----
  app.get('/api/export/csv', async (_req: Request, res: Response) => {
    const items = await db.listTransactions();
    const header = ['Date', 'Title', 'Type', 'Category', 'Account', 'Amount', 'Note'];
    const rows = items.map((t) =>
      [t.date, t.title, t.type, t.category, t.account, t.amount.toFixed(2), t.note]
        .map(sanitizeCsvCell)
        .join(',')
    );
    const csv = `\uFEFF${header.map(sanitizeCsvCell).join(',')}\n${rows.join('\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="wafir-expenses.csv"');
    res.send(csv);
  });

  app.get('/api/export/json', async (_req: Request, res: Response) => {
    const snapshot = await db.getSnapshot();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="wafir-backup.json"');
    res.send(JSON.stringify(snapshot, null, 2));
  });

  app.post('/api/import/json', async (req: Request, res: Response) => {
    const parsed = importSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid backup file format', details: parsed.error.flatten() });
      return;
    }
    const importedTransactions = await applyValidatedSnapshot(parsed.data);
    res.json({ ok: true, importedTransactions });
  });

  // ---- Free Per-User Google Account Cloud Backup (MongoDB / local-json) ----
  app.get('/api/cloud-backup', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const meta = await db.getCloudBackupMeta(authUser.uid);
    res.json({ exists: Boolean(meta), meta });
  });

  app.post('/api/cloud-backup', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const snapshot = await db.getSnapshot();
    const meta = await db.saveCloudBackup(
      authUser.uid,
      authUser.email,
      authUser.name,
      snapshot
    );
    res.status(201).json({ meta });
  });

  app.post(
    '/api/cloud-backup/restore',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      const backup = await db.getCloudBackupSnapshot(authUser.uid);
      if (!backup) {
        res.status(404).json({ error: 'No cloud backup found for this account' });
        return;
      }
      const parsed = importSnapshotSchema.safeParse(backup.snapshot);
      if (!parsed.success) {
        res.status(400).json({ error: 'Stored cloud backup is invalid' });
        return;
      }
      const importedTransactions = await applyValidatedSnapshot(parsed.data);
      res.json({ ok: true, importedTransactions });
    }
  );

  app.delete('/api/cloud-backup', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    await db.deleteCloudBackup(authUser.uid);
    res.json({ ok: true });
  });

  app.post('/api/data/clear', async (_req: Request, res: Response) => {
    await db.clearRecords();
    res.json({ ok: true });
  });

  app.post('/api/data/seed', async (_req: Request, res: Response) => {
    await db.seedDemo();
    res.json({ ok: true });
  });

  // ---- Optional Per-User MongoDB Mirror (strictly keyed by verified Firebase UID) ----
  app.get('/api/mirror/status', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const mongoConfigured = db.isMongoConfigured() && db.getBackend() === 'mongodb';
    if (!mongoConfigured) {
      res.json({
        mongoConfigured: false,
        backend: db.getBackend(),
        synced: false,
        updatedAt: null,
        sizeBytes: 0,
        counts: null,
      });
      return;
    }
    const meta = await db.getCloudBackupMeta(authUser.uid);
    res.json({
      mongoConfigured: true,
      backend: db.getBackend(),
      synced: Boolean(meta),
      updatedAt: meta?.updatedAt ?? null,
      sizeBytes: meta?.sizeBytes ?? 0,
      counts: meta?.counts ?? null,
    });
  });

  app.post('/api/mirror/sync', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (db.getBackend() !== 'mongodb') {
      res.json({ configured: false, synced: false });
      return;
    }
    const parsed = importSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid snapshot payload' });
      return;
    }
    const nowIso = new Date().toISOString();
    const safeSnapshot: StoreSnapshot = {
      transactions: parsed.data.transactions.map((t) => ({
        id: t.id ?? makeId('tx'),
        title: t.title,
        amount: Math.round(t.amount * 100) / 100,
        type: t.type,
        category: t.type === 'transfer' ? 'Transfer' : t.category,
        account: t.account,
        ...(t.toAccount ? { toAccount: t.toAccount } : {}),
        date: t.date,
        note: t.note ?? '',
        createdAt: t.createdAt ?? nowIso,
        updatedAt: t.updatedAt ?? nowIso,
      })),
      budgets: (parsed.data.budgets ?? []).map((b) => ({
        id: b.id ?? makeId('bdg'),
        category: b.category,
        limit: Math.round(b.limit * 100) / 100,
        month: b.month,
      })),
      goals: (parsed.data.goals ?? []).map((g) => ({
        id: g.id ?? makeId('gol'),
        title: g.title,
        targetAmount: Math.round(g.targetAmount * 100) / 100,
        savedAmount: Math.round((g.savedAmount ?? 0) * 100) / 100,
        deadline: g.deadline,
        category: g.category ?? 'Savings',
        note: g.note ?? '',
        createdAt: g.createdAt ?? nowIso,
      })),
      recurring: (parsed.data.recurring ?? []).map((r) => ({
        id: r.id ?? makeId('rec'),
        title: r.title,
        amount: Math.round(r.amount * 100) / 100,
        type: r.type,
        category: r.category,
        account: r.account,
        frequency: r.frequency,
        nextDueDate: r.nextDueDate,
        active: r.active ?? true,
        ...(r.lastRecordedAt ? { lastRecordedAt: r.lastRecordedAt } : {}),
      })),
      debts: (parsed.data.debts ?? []).map((d) => {
        const paid = Math.min(d.amount, d.paidAmount ?? 0);
        return {
          id: d.id ?? makeId('dbt'),
          person: d.person,
          direction: d.direction,
          amount: Math.round(d.amount * 100) / 100,
          paidAmount: Math.round(paid * 100) / 100,
          date: d.date,
          ...(d.dueDate ? { dueDate: d.dueDate } : {}),
          note: d.note ?? '',
          settled: d.settled ?? paid >= d.amount,
          createdAt: d.createdAt ?? nowIso,
          updatedAt: d.updatedAt ?? nowIso,
        };
      }),
      shoppingList: (parsed.data.shoppingList ?? []).map((s) => ({
        id: s.id ?? makeId('shp'),
        name: s.name,
        quantity: s.quantity ?? '',
        estimatedPrice: Math.round((s.estimatedPrice ?? 0) * 100) / 100,
        checked: s.checked ?? false,
        createdAt: s.createdAt ?? nowIso,
      })),
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.data.settings ?? {}),
      },
    };
    const meta = await db.saveCloudBackup(
      authUser.uid,
      authUser.email ?? '',
      authUser.name ?? '',
      safeSnapshot
    );
    res.json({ configured: true, synced: true, updatedAt: meta.updatedAt });
  });

  // 404 handler for unknown API routes
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Safe error middleware (never leaks stack traces)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const errorObj = err instanceof Error ? err : null;
    if (
      errorObj &&
      (errorObj.name === 'MongooseError' ||
        errorObj.name === 'MongoNetworkError' ||
        errorObj.message.includes('buffering timed out'))
    ) {
      console.warn('Database offline — returning fallback response');
      if (req.method === 'GET') {
        res.json(req.path.endsWith('s') || req.path.endsWith('s/') ? [] : {});
        return;
      }
      res.status(503).json({ error: 'Service temporarily unavailable (database offline)' });
      return;
    }
    console.error('Server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred' });
  });

  // ---- Vite dev middleware or static dist ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Wafir Expense Tracker server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
