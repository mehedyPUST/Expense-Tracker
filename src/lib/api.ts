import type {
  AppSettings,
  DebtEntry,
  RecurringRule,
  SavingsGoal,
  ShoppingItem,
  StoreSnapshot,
  Transaction,
} from '../types';
import type { TransactionFilterParams } from './analytics';
import {
  resetAutoSyncState,
  scheduleTripleSync,
} from './adminDirectory';
import {
  clearFirestoreCache,
  firestoreStore,
  type CloudBackupCounts,
  type CloudBackupMeta,
} from './firestoreStore';

export type { CloudBackupCounts, CloudBackupMeta, TransactionFilterParams };

export function clearAllClientCaches(): void {
  resetAutoSyncState();
  clearFirestoreCache();
}

export { clearFirestoreCache };

function triggerSync() {
  scheduleTripleSync(() => firestoreStore.exportSnapshot());
}

export const api = {
  health: () => firestoreStore.health(),

  listTransactions: (params: TransactionFilterParams = {}) =>
    firestoreStore.listTransactions(params),

  createTransaction: async (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = await firestoreStore.createTransaction(data);
    triggerSync();
    return res;
  },

  updateTransaction: async (
    id: string,
    data: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>
  ) => {
    const res = await firestoreStore.updateTransaction(id, data);
    triggerSync();
    return res;
  },

  deleteTransaction: async (id: string) => {
    const res = await firestoreStore.deleteTransaction(id);
    triggerSync();
    return res;
  },

  getAnalytics: (month: string, months: 6 | 12 = 6) =>
    firestoreStore.getAnalytics(month, months),

  listBudgets: (month: string) => firestoreStore.listBudgets(month),

  upsertBudget: async (data: { category: string; limit: number; month: string }) => {
    const res = await firestoreStore.upsertBudget(data);
    triggerSync();
    return res;
  },

  deleteBudget: async (id: string) => {
    const res = await firestoreStore.deleteBudget(id);
    triggerSync();
    return res;
  },

  listGoals: () => firestoreStore.listGoals(),

  createGoal: async (data: Omit<SavingsGoal, 'id' | 'createdAt'>) => {
    const res = await firestoreStore.createGoal(data);
    triggerSync();
    return res;
  },

  updateGoal: async (
    id: string,
    data: Partial<Omit<SavingsGoal, 'id' | 'createdAt'>> & { contributeAmount?: number }
  ) => {
    const res = await firestoreStore.updateGoal(id, data);
    triggerSync();
    return res;
  },

  deleteGoal: async (id: string) => {
    const res = await firestoreStore.deleteGoal(id);
    triggerSync();
    return res;
  },

  listRecurring: () => firestoreStore.listRecurring(),

  createRecurring: async (data: Omit<RecurringRule, 'id' | 'lastRecordedAt'>) => {
    const res = await firestoreStore.createRecurring(data);
    triggerSync();
    return res;
  },

  updateRecurring: async (id: string, data: Partial<Omit<RecurringRule, 'id'>>) => {
    const res = await firestoreStore.updateRecurring(id, data);
    triggerSync();
    return res;
  },

  recordRecurring: async (
    id: string,
    overrides?: {
      account?: string;
      amount?: number;
      date?: string;
      title?: string;
      note?: string;
    }
  ) => {
    const res = await firestoreStore.recordRecurring(id, overrides);
    triggerSync();
    return res;
  },

  deleteRecurring: async (id: string) => {
    const res = await firestoreStore.deleteRecurring(id);
    triggerSync();
    return res;
  },

  listDebts: () => firestoreStore.listDebts(),

  createDebt: async (data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>) => {
    const res = await firestoreStore.createDebt(data);
    triggerSync();
    return res;
  },

  payDebt: async (id: string, amount: number) => {
    const res = await firestoreStore.payDebt(id, amount);
    triggerSync();
    return res;
  },

  deleteDebt: async (id: string) => {
    const res = await firestoreStore.deleteDebt(id);
    triggerSync();
    return res;
  },

  listShopping: () => firestoreStore.listShopping(),

  createShoppingItem: async (data: { name: string; quantity?: string; estimatedPrice?: number }) => {
    const res = await firestoreStore.createShoppingItem(data);
    triggerSync();
    return res;
  },

  updateShoppingItem: async (
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ) => {
    const res = await firestoreStore.updateShoppingItem(id, patch);
    triggerSync();
    return res;
  },

  checkoutShopping: async (data: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }) => {
    const res = await firestoreStore.checkoutShopping(data);
    triggerSync();
    return res;
  },

  deleteShoppingItem: async (id: string) => {
    const res = await firestoreStore.deleteShoppingItem(id);
    triggerSync();
    return res;
  },

  getSettings: () => firestoreStore.getSettings(),

  updateSettings: async (patch: Partial<AppSettings>) => {
    const res = await firestoreStore.updateSettings(patch);
    triggerSync();
    return res;
  },

  exportSnapshot: () => firestoreStore.exportSnapshot(),

  exportCsv: () => firestoreStore.exportCsv(),

  importSnapshot: async (snapshot: Partial<StoreSnapshot>) => {
    const res = await firestoreStore.importSnapshot(snapshot);
    triggerSync();
    return res;
  },

  getCloudBackup: (_idToken?: string) => firestoreStore.getCloudBackup(),

  saveCloudBackup: (_idToken?: string) => firestoreStore.saveCloudBackup(),

  restoreCloudBackup: (_idToken?: string) => firestoreStore.restoreCloudBackup(),

  deleteCloudBackup: (_idToken?: string) => firestoreStore.deleteCloudBackup(),

  clearData: async () => {
    const res = await firestoreStore.clearData();
    triggerSync();
    return res;
  },

  seedData: async () => {
    const res = await firestoreStore.seedData();
    triggerSync();
    return res;
  },
};
