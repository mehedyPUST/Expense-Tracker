import type {
  AnalyticsResponse,
  AppSettings,
  Budget,
  DebtEntry,
  HealthStatus,
  RecurringRule,
  SavingsGoal,
  ShoppingItem,
  StoreSnapshot,
  Transaction,
  TransactionType,
} from '../types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export interface TransactionFilterParams {
  search?: string;
  type?: 'all' | TransactionType;
  category?: string;
  account?: string;
  month?: string;
  from?: string;
  to?: string;
  sort?: string;
}

export interface CloudBackupCounts {
  transactions: number;
  budgets: number;
  goals: number;
  recurring: number;
  debts: number;
  shoppingList: number;
}

export interface CloudBackupMeta {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  updatedAt: string;
  sizeBytes: number;
  counts: CloudBackupCounts;
}

export const api = {
  health: () => requestJson<HealthStatus>('/api/health'),

  listTransactions: (params: TransactionFilterParams = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v && v !== 'all') qs.set(k, v);
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{
      items: Transaction[];
      totals: { count: number; income: number; expense: number; net: number };
    }>(`/api/transactions${suffix}`);
  },

  createTransaction: (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) =>
    requestJson<Transaction>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateTransaction: (id: string, data: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>) =>
    requestJson<Transaction>(`/api/transactions/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteTransaction: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/transactions/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getAnalytics: (month: string, months: 6 | 12 = 6) =>
    requestJson<AnalyticsResponse>(
      `/api/analytics?month=${encodeURIComponent(month)}&months=${months}`
    ),

  listBudgets: (month: string) =>
    requestJson<{ month: string; items: Budget[]; daysRemaining: number }>(
      `/api/budgets?month=${encodeURIComponent(month)}`
    ),

  upsertBudget: (data: { category: string; limit: number; month: string }) =>
    requestJson<Budget>('/api/budgets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteBudget: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/budgets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listGoals: () => requestJson<{ items: SavingsGoal[] }>('/api/goals'),

  createGoal: (data: Omit<SavingsGoal, 'id' | 'createdAt'>) =>
    requestJson<SavingsGoal>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateGoal: (
    id: string,
    data: Partial<Omit<SavingsGoal, 'id' | 'createdAt'>> & { contributeAmount?: number }
  ) =>
    requestJson<SavingsGoal>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteGoal: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listRecurring: () => requestJson<{ items: RecurringRule[] }>('/api/recurring'),

  createRecurring: (data: Omit<RecurringRule, 'id' | 'lastRecordedAt'>) =>
    requestJson<RecurringRule>('/api/recurring', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateRecurring: (id: string, data: Partial<Omit<RecurringRule, 'id'>>) =>
    requestJson<RecurringRule>(`/api/recurring/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  recordRecurring: (id: string) =>
    requestJson<{ transaction: Transaction; recurring: RecurringRule }>(
      `/api/recurring/${encodeURIComponent(id)}/record`,
      { method: 'POST' }
    ),

  deleteRecurring: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/recurring/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listDebts: () =>
    requestJson<{
      items: DebtEntry[];
      totals: { totalLent: number; totalBorrowed: number; net: number };
    }>('/api/debts'),

  createDebt: (data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>) =>
    requestJson<DebtEntry>('/api/debts', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  payDebt: (id: string, amount: number) =>
    requestJson<DebtEntry>(`/api/debts/${encodeURIComponent(id)}/pay`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  deleteDebt: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/debts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  listShopping: () =>
    requestJson<{
      items: ShoppingItem[];
      totals: { totalEstimated: number; checkedEstimated: number; count: number };
    }>('/api/shopping'),

  createShoppingItem: (data: { name: string; quantity?: string; estimatedPrice?: number }) =>
    requestJson<ShoppingItem>('/api/shopping', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateShoppingItem: (
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ) =>
    requestJson<ShoppingItem>(`/api/shopping/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  checkoutShopping: (data: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }) =>
    requestJson<{ transaction: Transaction; removedCount: number }>('/api/shopping/checkout', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteShoppingItem: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/shopping/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSettings: () => requestJson<AppSettings>('/api/settings'),

  updateSettings: (patch: Partial<AppSettings>) =>
    requestJson<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  exportSnapshot: () => requestJson<StoreSnapshot>('/api/export/json'),

  importSnapshot: (snapshot: Partial<StoreSnapshot>) =>
    requestJson<{ ok: boolean; importedTransactions: number }>('/api/import/json', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    }),

  getCloudBackup: (idToken: string) =>
    requestJson<{ exists: boolean; meta: CloudBackupMeta | null }>('/api/cloud-backup', {
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  saveCloudBackup: (idToken: string) =>
    requestJson<{ meta: CloudBackupMeta }>('/api/cloud-backup', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  restoreCloudBackup: (idToken: string) =>
    requestJson<{ ok: boolean; importedTransactions: number }>('/api/cloud-backup/restore', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  deleteCloudBackup: (idToken: string) =>
    requestJson<{ ok: boolean }>('/api/cloud-backup', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    }),

  clearData: () => requestJson<{ ok: boolean }>('/api/data/clear', { method: 'POST' }),

  seedData: () => requestJson<{ ok: boolean }>('/api/data/seed', { method: 'POST' }),
};
