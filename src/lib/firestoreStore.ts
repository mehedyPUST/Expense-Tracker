import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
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
} from '../types';
import {
  advanceDueDate,
  buildAnalytics,
  buildCsvFromTransactions,
  computeBudgetsWithUsage,
  computeDebtTotals,
  computeShoppingTotals,
  filterAndSortTransactions,
  type TransactionFilterParams,
} from './analytics';
import { createDemoSeedSnapshot, DEFAULT_SETTINGS, makeId } from './demoSeed';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  clearOfflineUserCache,
  isBrowserOnline,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
} from './offlineCache';
import { readLocalProfileMeta, writeLocalProfileMeta } from './onboarding';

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

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const MAX_NUM = 1_000_000_000_000;

function requireUid(): { uid: string; email: string; displayName: string } {
  const user = auth.currentUser;
  if (!user || !user.uid) {
    throw new Error('Authentication required');
  }
  return {
    uid: user.uid,
    email: (user.email ?? '').slice(0, 200),
    displayName: (user.displayName ?? user.email ?? 'Wafir User').slice(0, 140),
  };
}

function safeId(raw: string | undefined, prefix: string): string {
  if (raw && VALID_ID_RE.test(raw) && raw.length <= 128) return raw;
  return makeId(prefix);
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function clampNum(val: unknown, min: number, fallback = 0): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.round(n * 100) / 100;
  return Math.min(MAX_NUM, Math.max(min, rounded));
}

function clampDate(val: unknown): string {
  if (typeof val === 'string' && DATE_RE.test(val)) return val;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function clampMonth(val: unknown): string {
  if (typeof val === 'string' && MONTH_RE.test(val)) return val;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function clampStringList(val: unknown, maxCount: number, fallback: string[]): string[] {
  const arr = Array.isArray(val) ? val : fallback;
  const cleaned: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 64);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= maxCount) break;
  }
  return cleaned.length > 0 ? cleaned : [...fallback];
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function sortTransactionsDesc(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) =>
    b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)
  );
}

function sortDebts(list: DebtEntry[]): DebtEntry[] {
  return [...list].sort((a, b) =>
    a.settled === b.settled ? b.date.localeCompare(a.date) : a.settled ? 1 : -1
  );
}

function sortShopping(list: ShoppingItem[]): ShoppingItem[] {
  return [...list].sort((a, b) =>
    a.checked === b.checked ? b.createdAt.localeCompare(a.createdAt) : a.checked ? 1 : -1
  );
}

function sortRecurring(list: RecurringRule[]): RecurringRule[] {
  return [...list].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
}

function normalizeSettings(raw: Partial<AppSettings> | undefined, fallbackName: string): AppSettings {
  const language = raw?.language === 'en' ? 'en' : 'bn';
  const currency =
    raw?.currency && ['BDT', 'USD', 'EUR', 'GBP', 'INR'].includes(raw.currency)
      ? raw.currency
      : DEFAULT_SETTINGS.currency;
  const theme = raw?.theme === 'dark' ? 'dark' : 'light';
  const profileName = clampStr(raw?.profileName, 120, fallbackName) || fallbackName || 'Wafir User';
  const monthlyIncomeGoal = clampNum(raw?.monthlyIncomeGoal, 0, DEFAULT_SETTINGS.monthlyIncomeGoal);
  const accounts = clampStringList(raw?.accounts, 30, DEFAULT_SETTINGS.accounts);
  const expenseCategories = clampStringList(
    raw?.expenseCategories,
    40,
    DEFAULT_SETTINGS.expenseCategories
  );
  const incomeCategories = clampStringList(
    raw?.incomeCategories,
    40,
    DEFAULT_SETTINGS.incomeCategories
  );
  const result: AppSettings = {
    language,
    currency,
    theme,
    profileName,
    monthlyIncomeGoal,
    accounts,
    expenseCategories,
    incomeCategories,
  };
  if (typeof raw?.basicAddress === 'string') {
    result.basicAddress = raw.basicAddress.trim().slice(0, 160);
  }
  if (typeof raw?.onboardingCompleted === 'boolean') {
    result.onboardingCompleted = raw.onboardingCompleted;
  }
  return result;
}

function toFirestoreSettingsPayload(settings: AppSettings) {
  return {
    language: settings.language,
    currency: settings.currency,
    theme: settings.theme,
    profileName: settings.profileName,
    monthlyIncomeGoal: settings.monthlyIncomeGoal,
    accounts: settings.accounts,
    expenseCategories: settings.expenseCategories,
    incomeCategories: settings.incomeCategories,
  };
}

function mapTransaction(data: DocumentData): Transaction {
  const tx: Transaction = {
    id: String(data.id),
    title: String(data.title ?? ''),
    amount: Number(data.amount ?? 0),
    type: data.type === 'income' ? 'income' : data.type === 'transfer' ? 'transfer' : 'expense',
    category: String(data.category ?? 'Other'),
    account: String(data.account ?? 'Cash'),
    date: String(data.date ?? clampDate(undefined)),
    note: String(data.note ?? ''),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
  if (typeof data.toAccount === 'string' && data.toAccount.trim()) {
    tx.toAccount = data.toAccount;
  }
  return tx;
}

function mapBudget(data: DocumentData): Budget {
  return {
    id: String(data.id),
    category: String(data.category ?? ''),
    limit: Number(data.limit ?? 0),
    month: String(data.month ?? clampMonth(undefined)),
  };
}

function mapGoal(data: DocumentData): SavingsGoal {
  return {
    id: String(data.id),
    title: String(data.title ?? ''),
    targetAmount: Number(data.targetAmount ?? 0),
    savedAmount: Number(data.savedAmount ?? 0),
    deadline: String(data.deadline ?? clampDate(undefined)),
    category: String(data.category ?? 'Savings'),
    note: String(data.note ?? ''),
    createdAt: toIso(data.createdAt),
  };
}

function mapRecurring(data: DocumentData): RecurringRule {
  const rule: RecurringRule = {
    id: String(data.id),
    title: String(data.title ?? ''),
    amount: Number(data.amount ?? 0),
    type: data.type === 'income' ? 'income' : 'expense',
    category: String(data.category ?? 'Utilities'),
    account: String(data.account ?? 'Cash'),
    frequency:
      data.frequency === 'weekly' ? 'weekly' : data.frequency === 'yearly' ? 'yearly' : 'monthly',
    nextDueDate: String(data.nextDueDate ?? clampDate(undefined)),
    active: Boolean(data.active),
  };
  if (typeof data.lastRecordedAt === 'string' && data.lastRecordedAt) {
    rule.lastRecordedAt = data.lastRecordedAt;
  }
  return rule;
}

function mapDebt(data: DocumentData): DebtEntry {
  const debt: DebtEntry = {
    id: String(data.id),
    person: String(data.person ?? ''),
    direction: data.direction === 'borrowed' ? 'borrowed' : 'lent',
    amount: Number(data.amount ?? 0),
    paidAmount: Number(data.paidAmount ?? 0),
    date: String(data.date ?? clampDate(undefined)),
    note: String(data.note ?? ''),
    settled: Boolean(data.settled),
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
  };
  if (typeof data.dueDate === 'string' && data.dueDate) {
    debt.dueDate = data.dueDate;
  }
  return debt;
}

function mapShopping(data: DocumentData): ShoppingItem {
  return {
    id: String(data.id),
    name: String(data.name ?? ''),
    quantity: String(data.quantity ?? ''),
    estimatedPrice: Number(data.estimatedPrice ?? 0),
    checked: Boolean(data.checked),
    createdAt: toIso(data.createdAt),
  };
}

interface UserCache {
  uid: string;
  snapshot: StoreSnapshot;
}

let cache: UserCache | null = null;
let inflightLoad: { uid: string; promise: Promise<StoreSnapshot> } | null = null;

export function clearFirestoreCache(): void {
  cache = null;
  inflightLoad = null;
  clearOfflineUserCache();
}

async function execFirestoreWrite(
  op: () => Promise<void>,
  errType: OperationType,
  docPath: string
): Promise<boolean> {
  if (!isBrowserOnline()) {
    // Queue in Firestore IndexedDB persistence without blocking offline UI
    void op().catch(() => {
      // Firestore replays queued mutations on reconnect
    });
    return false;
  }
  try {
    await op();
    return true;
  } catch (error) {
    handleFirestoreError(error, errType, docPath);
    return false;
  }
}

function syncSnapshot(uid: string, snapshot: StoreSnapshot, synced: boolean): void {
  saveOfflineSnapshot(uid, snapshot, synced ? { synced: true } : { incrementPending: true });
}

async function ensureUserAnchor(uid: string, email: string, displayName: string): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerUid: uid,
        displayName: displayName.slice(0, 140),
        email: email.slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

async function commitInChunks(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> {
  const CHUNK_SIZE = 350;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

async function ensureLoaded(forceRefresh = false): Promise<{ uid: string; snapshot: StoreSnapshot }> {
  const { uid, email, displayName } = requireUid();

  if (!forceRefresh && cache && cache.uid === uid) {
    return { uid, snapshot: cache.snapshot };
  }

  if (!forceRefresh && inflightLoad && inflightLoad.uid === uid) {
    const snapshot = await inflightLoad.promise;
    return { uid, snapshot };
  }

  // Serve cached offline snapshot immediately when disconnected
  if (!isBrowserOnline()) {
    const offlineSnap = loadOfflineSnapshot(uid);
    if (offlineSnap) {
      cache = { uid, snapshot: offlineSnap };
      return { uid, snapshot: offlineSnap };
    }
  }

  const promise = (async (): Promise<StoreSnapshot> => {
    try {
      await ensureUserAnchor(uid, email, displayName);
    } catch (anchorErr) {
      const offlineSnap = loadOfflineSnapshot(uid);
      if (offlineSnap) {
        cache = { uid, snapshot: offlineSnap };
        return offlineSnap;
      }
      throw anchorErr;
    }

    const settingsRef = doc(db, 'users', uid, 'settings', 'default');
    const txQ = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerUid', '==', uid),
      limit(2000)
    );
    const bdgQ = query(
      collection(db, 'users', uid, 'budgets'),
      where('ownerUid', '==', uid),
      limit(300)
    );
    const golQ = query(
      collection(db, 'users', uid, 'goals'),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const recQ = query(
      collection(db, 'users', uid, 'recurring'),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const dbtQ = query(
      collection(db, 'users', uid, 'debts'),
      where('ownerUid', '==', uid),
      limit(300)
    );
    const shpQ = query(
      collection(db, 'users', uid, 'shoppingList'),
      where('ownerUid', '==', uid),
      limit(300)
    );

    try {
      const [settingsSnap, txSnap, bdgSnap, golSnap, recSnap, dbtSnap, shpSnap] =
        await Promise.all([
          getDoc(settingsRef),
          getDocs(txQ),
          getDocs(bdgQ),
          getDocs(golQ),
          getDocs(recQ),
          getDocs(dbtQ),
          getDocs(shpQ),
        ]);

      let settings: AppSettings;
      const localMeta = readLocalProfileMeta(uid);
      if (settingsSnap.exists()) {
        settings = normalizeSettings(
          {
            ...(settingsSnap.data() as Partial<AppSettings>),
            ...(localMeta.basicAddress !== undefined
              ? { basicAddress: localMeta.basicAddress }
              : {}),
            ...(localMeta.onboardingCompleted !== undefined
              ? { onboardingCompleted: localMeta.onboardingCompleted }
              : {}),
          },
          displayName
        );
      } else {
        settings = normalizeSettings(
          {
            basicAddress: localMeta.basicAddress ?? '',
            onboardingCompleted: localMeta.onboardingCompleted ?? false,
          },
          displayName
        );
        await setDoc(settingsRef, {
          ownerUid: uid,
          ...toFirestoreSettingsPayload(settings),
          updatedAt: serverTimestamp(),
        });
      }

      const snapshot: StoreSnapshot = {
        transactions: sortTransactionsDesc(txSnap.docs.map((d) => mapTransaction(d.data()))),
        budgets: bdgSnap.docs.map((d) => mapBudget(d.data())),
        goals: golSnap.docs
          .map((d) => mapGoal(d.data()))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        recurring: sortRecurring(recSnap.docs.map((d) => mapRecurring(d.data()))),
        debts: sortDebts(dbtSnap.docs.map((d) => mapDebt(d.data()))),
        shoppingList: sortShopping(shpSnap.docs.map((d) => mapShopping(d.data()))),
        settings,
      };

      cache = { uid, snapshot };
      saveOfflineSnapshot(uid, snapshot, { synced: true });
      return snapshot;
    } catch (error) {
      const offlineSnap = loadOfflineSnapshot(uid);
      if (offlineSnap) {
        cache = { uid, snapshot: offlineSnap };
        return offlineSnap;
      }
      handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
    } finally {
      inflightLoad = null;
    }
  })();

  inflightLoad = { uid, promise };
  const snapshot = await promise;
  return { uid, snapshot };
}

export const firestoreStore = {
  async health(): Promise<HealthStatus> {
    const { snapshot } = await ensureLoaded();
    return {
      status: 'ok',
      storage: 'firestore',
      mongoConfigured: false,
      counts: {
        transactions: snapshot.transactions.length,
        budgets: snapshot.budgets.length,
        goals: snapshot.goals.length,
        recurring: snapshot.recurring.length,
        debts: snapshot.debts.length,
        shoppingList: snapshot.shoppingList.length,
      },
    };
  },

  async listTransactions(params: TransactionFilterParams = {}) {
    const { snapshot } = await ensureLoaded();
    return filterAndSortTransactions(snapshot.transactions, params);
  },

  async createTransaction(
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Transaction> {
    const { uid, snapshot } = await ensureLoaded();
    const id = makeId('tx');
    const nowIso = new Date().toISOString();
    const type = data.type === 'income' ? 'income' : data.type === 'transfer' ? 'transfer' : 'expense';
    const title = clampStr(data.title, 160, 'Entry') || 'Entry';
    const amount = clampNum(data.amount, 0.01, 0.01);
    const category = type === 'transfer' ? 'Transfer' : clampStr(data.category, 64, 'Other') || 'Other';
    const account = clampStr(data.account, 64, 'Cash') || 'Cash';
    const toAccount =
      type === 'transfer' ? clampStr(data.toAccount, 64) || undefined : undefined;
    const date = clampDate(data.date);
    const note = clampStr(data.note, 500, '');

    const docPath = `users/${uid}/transactions/${id}`;
    const payload: Record<string, unknown> = {
      id,
      ownerUid: uid,
      title,
      amount,
      type,
      category,
      account,
      date,
      note,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (toAccount) payload.toAccount = toAccount;

    const synced = await execFirestoreWrite(
      () => setDoc(doc(db, 'users', uid, 'transactions', id), payload),
      OperationType.CREATE,
      docPath
    );

    const created: Transaction = {
      id,
      title,
      amount,
      type,
      category,
      account,
      ...(toAccount ? { toAccount } : {}),
      date,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    snapshot.transactions = sortTransactionsDesc([created, ...snapshot.transactions]);
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async updateTransaction(
    id: string,
    patch: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>
  ): Promise<Transaction> {
    const { uid, snapshot } = await ensureLoaded();
    const existing = snapshot.transactions.find((t) => t.id === id);
    if (!existing) throw new Error('Transaction not found');

    const type = patch.type ?? existing.type;
    const title = clampStr(patch.title ?? existing.title, 160, existing.title) || existing.title;
    const amount = clampNum(patch.amount ?? existing.amount, 0.01, existing.amount);
    const category =
      type === 'transfer'
        ? 'Transfer'
        : clampStr(patch.category ?? existing.category, 64, existing.category) || existing.category;
    const account = clampStr(patch.account ?? existing.account, 64, existing.account) || existing.account;
    const nextToAccount =
      type === 'transfer'
        ? clampStr(patch.toAccount ?? existing.toAccount, 64) || undefined
        : undefined;
    const date = clampDate(patch.date ?? existing.date);
    const note = clampStr(patch.note ?? existing.note, 500, '');

    const docPath = `users/${uid}/transactions/${id}`;
    const updatePayload: Record<string, unknown> = {
      title,
      amount,
      type,
      category,
      account,
      date,
      note,
      updatedAt: serverTimestamp(),
      toAccount: nextToAccount ? nextToAccount : deleteField(),
    };

    const synced = await execFirestoreWrite(
      () => updateDoc(doc(db, 'users', uid, 'transactions', id), updatePayload),
      OperationType.UPDATE,
      docPath
    );

    const updated: Transaction = {
      ...existing,
      title,
      amount,
      type,
      category,
      account,
      date,
      note,
      updatedAt: new Date().toISOString(),
    };
    if (nextToAccount) {
      updated.toAccount = nextToAccount;
    } else {
      delete updated.toAccount;
    }
    snapshot.transactions = sortTransactionsDesc(
      snapshot.transactions.map((t) => (t.id === id ? updated : t))
    );
    syncSnapshot(uid, snapshot, synced);
    return updated;
  },

  async deleteTransaction(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/transactions/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'transactions', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.transactions = snapshot.transactions.filter((t) => t.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async getAnalytics(month: string, rangeMonths: 6 | 12 = 6): Promise<AnalyticsResponse> {
    const { snapshot } = await ensureLoaded();
    return buildAnalytics(
      snapshot.transactions,
      month,
      rangeMonths,
      snapshot.settings.accounts
    );
  },

  async listBudgets(month: string) {
    const { snapshot } = await ensureLoaded();
    return computeBudgetsWithUsage(snapshot.budgets, snapshot.transactions, month);
  },

  async upsertBudget(data: { category: string; limit: number; month: string }): Promise<Budget> {
    const { uid, snapshot } = await ensureLoaded();
    const category = clampStr(data.category, 64, 'Other') || 'Other';
    const month = clampMonth(data.month);
    const limitVal = clampNum(data.limit, 0.01, 1);
    const existing = snapshot.budgets.find((b) => b.category === category && b.month === month);

    if (existing) {
      const docPath = `users/${uid}/budgets/${existing.id}`;
      const synced = await execFirestoreWrite(
        () =>
          updateDoc(doc(db, 'users', uid, 'budgets', existing.id), {
            category,
            limit: limitVal,
            month,
            updatedAt: serverTimestamp(),
          }),
        OperationType.UPDATE,
        docPath
      );
      const next: Budget = { ...existing, limit: limitVal };
      snapshot.budgets = snapshot.budgets.map((b) => (b.id === existing.id ? next : b));
      syncSnapshot(uid, snapshot, synced);
      return next;
    }

    const id = makeId('bdg');
    const docPath = `users/${uid}/budgets/${id}`;
    const synced = await execFirestoreWrite(
      () =>
        setDoc(doc(db, 'users', uid, 'budgets', id), {
          id,
          ownerUid: uid,
          category,
          limit: limitVal,
          month,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      OperationType.CREATE,
      docPath
    );
    const created: Budget = { id, category, limit: limitVal, month };
    snapshot.budgets = [...snapshot.budgets, created];
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async deleteBudget(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/budgets/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'budgets', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.budgets = snapshot.budgets.filter((b) => b.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async listGoals(): Promise<{ items: SavingsGoal[] }> {
    const { snapshot } = await ensureLoaded();
    return { items: [...snapshot.goals] };
  },

  async createGoal(data: Omit<SavingsGoal, 'id' | 'createdAt'>): Promise<SavingsGoal> {
    const { uid, snapshot } = await ensureLoaded();
    const id = makeId('gol');
    const title = clampStr(data.title, 140, 'Goal') || 'Goal';
    const targetAmount = clampNum(data.targetAmount, 0.01, 1);
    const savedAmount = clampNum(data.savedAmount, 0, 0);
    const deadline = clampDate(data.deadline);
    const category = clampStr(data.category, 64, 'Savings') || 'Savings';
    const note = clampStr(data.note, 500, '');
    const docPath = `users/${uid}/goals/${id}`;

    const synced = await execFirestoreWrite(
      () =>
        setDoc(doc(db, 'users', uid, 'goals', id), {
          id,
          ownerUid: uid,
          title,
          targetAmount,
          savedAmount,
          deadline,
          category,
          note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      OperationType.CREATE,
      docPath
    );

    const created: SavingsGoal = {
      id,
      title,
      targetAmount,
      savedAmount,
      deadline,
      category,
      note,
      createdAt: new Date().toISOString(),
    };
    snapshot.goals = [created, ...snapshot.goals];
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async updateGoal(
    id: string,
    patch: Partial<Omit<SavingsGoal, 'id' | 'createdAt'>> & { contributeAmount?: number }
  ): Promise<SavingsGoal> {
    const { uid, snapshot } = await ensureLoaded();
    const existing = snapshot.goals.find((g) => g.id === id);
    if (!existing) throw new Error('Goal not found');

    const title = clampStr(patch.title ?? existing.title, 140, existing.title) || existing.title;
    const targetAmount = clampNum(patch.targetAmount ?? existing.targetAmount, 0.01, existing.targetAmount);
    const baseSaved =
      typeof patch.contributeAmount === 'number'
        ? existing.savedAmount + patch.contributeAmount
        : patch.savedAmount ?? existing.savedAmount;
    const savedAmount = clampNum(baseSaved, 0, existing.savedAmount);
    const deadline = clampDate(patch.deadline ?? existing.deadline);
    const category = clampStr(patch.category ?? existing.category, 64, existing.category) || existing.category;
    const note = clampStr(patch.note ?? existing.note, 500, '');

    const docPath = `users/${uid}/goals/${id}`;
    const synced = await execFirestoreWrite(
      () =>
        updateDoc(doc(db, 'users', uid, 'goals', id), {
          title,
          targetAmount,
          savedAmount,
          deadline,
          category,
          note,
          updatedAt: serverTimestamp(),
        }),
      OperationType.UPDATE,
      docPath
    );

    const updated: SavingsGoal = {
      ...existing,
      title,
      targetAmount,
      savedAmount,
      deadline,
      category,
      note,
    };
    snapshot.goals = snapshot.goals.map((g) => (g.id === id ? updated : g));
    syncSnapshot(uid, snapshot, synced);
    return updated;
  },

  async deleteGoal(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/goals/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'goals', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.goals = snapshot.goals.filter((g) => g.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async listRecurring(): Promise<{ items: RecurringRule[] }> {
    const { snapshot } = await ensureLoaded();
    return { items: [...snapshot.recurring] };
  },

  async createRecurring(data: Omit<RecurringRule, 'id' | 'lastRecordedAt'>): Promise<RecurringRule> {
    const { uid, snapshot } = await ensureLoaded();
    const id = makeId('rec');
    const title = clampStr(data.title, 140, 'Bill') || 'Bill';
    const amount = clampNum(data.amount, 0.01, 1);
    const type = data.type === 'income' ? 'income' : 'expense';
    const category = clampStr(data.category, 64, 'Utilities') || 'Utilities';
    const account = clampStr(data.account, 64, 'Cash') || 'Cash';
    const frequency =
      data.frequency === 'weekly' ? 'weekly' : data.frequency === 'yearly' ? 'yearly' : 'monthly';
    const nextDueDate = clampDate(data.nextDueDate);
    const active = Boolean(data.active);

    const docPath = `users/${uid}/recurring/${id}`;
    const synced = await execFirestoreWrite(
      () =>
        setDoc(doc(db, 'users', uid, 'recurring', id), {
          id,
          ownerUid: uid,
          title,
          amount,
          type,
          category,
          account,
          frequency,
          nextDueDate,
          active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      OperationType.CREATE,
      docPath
    );

    const created: RecurringRule = {
      id,
      title,
      amount,
      type,
      category,
      account,
      frequency,
      nextDueDate,
      active,
    };
    snapshot.recurring = sortRecurring([...snapshot.recurring, created]);
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async updateRecurring(id: string, patch: Partial<Omit<RecurringRule, 'id'>>): Promise<RecurringRule> {
    const { uid, snapshot } = await ensureLoaded();
    const existing = snapshot.recurring.find((r) => r.id === id);
    if (!existing) throw new Error('Recurring rule not found');

    const title = clampStr(patch.title ?? existing.title, 140, existing.title) || existing.title;
    const amount = clampNum(patch.amount ?? existing.amount, 0.01, existing.amount);
    const type = patch.type ?? existing.type;
    const category = clampStr(patch.category ?? existing.category, 64, existing.category) || existing.category;
    const account = clampStr(patch.account ?? existing.account, 64, existing.account) || existing.account;
    const frequency = patch.frequency ?? existing.frequency;
    const nextDueDate = clampDate(patch.nextDueDate ?? existing.nextDueDate);
    const active = patch.active ?? existing.active;
    const lastRecordedAt = patch.lastRecordedAt ?? existing.lastRecordedAt;

    const updatePayload: Record<string, unknown> = {
      title,
      amount,
      type,
      category,
      account,
      frequency,
      nextDueDate,
      active,
      updatedAt: serverTimestamp(),
    };
    if (lastRecordedAt) {
      updatePayload.lastRecordedAt = lastRecordedAt.slice(0, 40);
    }

    const docPath = `users/${uid}/recurring/${id}`;
    const synced = await execFirestoreWrite(
      () => updateDoc(doc(db, 'users', uid, 'recurring', id), updatePayload),
      OperationType.UPDATE,
      docPath
    );

    const updated: RecurringRule = {
      ...existing,
      title,
      amount,
      type,
      category,
      account,
      frequency,
      nextDueDate,
      active,
      ...(lastRecordedAt ? { lastRecordedAt } : {}),
    };
    snapshot.recurring = sortRecurring(
      snapshot.recurring.map((r) => (r.id === id ? updated : r))
    );
    syncSnapshot(uid, snapshot, synced);
    return updated;
  },

  async recordRecurring(
    id: string,
    overrides?: {
      account?: string;
      amount?: number;
      date?: string;
      title?: string;
      note?: string;
    }
  ): Promise<{ transaction: Transaction; recurring: RecurringRule }> {
    const { uid, snapshot } = await ensureLoaded();
    const rule = snapshot.recurring.find((r) => r.id === id);
    if (!rule) throw new Error('Recurring rule not found');

    const txId = makeId('tx');
    const nowIso = new Date().toISOString();
    const txDate = overrides?.date ? clampDate(overrides.date) : rule.nextDueDate;
    const txAccount = (overrides?.account?.trim() || rule.account).slice(0, 64);
    const txTitle = (overrides?.title?.trim() || rule.title).slice(0, 160);
    const txAmount =
      overrides?.amount !== undefined && Number.isFinite(overrides.amount) && overrides.amount > 0
        ? Math.round(overrides.amount * 100) / 100
        : rule.amount;
    const nextDueDate = advanceDueDate(rule.nextDueDate, rule.frequency);
    const note = (overrides?.note?.trim() || `Recurring (${rule.frequency})`).slice(0, 500);

    const synced = await execFirestoreWrite(
      async () => {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          id: txId,
          ownerUid: uid,
          title: txTitle,
          amount: txAmount,
          type: rule.type,
          category: rule.category.slice(0, 64),
          account: txAccount,
          date: txDate,
          note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'users', uid, 'recurring', rule.id), {
          nextDueDate,
          lastRecordedAt: nowIso.slice(0, 40),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      },
      OperationType.WRITE,
      `users/${uid}/recurring/${rule.id}`
    );

    const transaction: Transaction = {
      id: txId,
      title: txTitle,
      amount: txAmount,
      type: rule.type,
      category: rule.category,
      account: txAccount,
      date: txDate,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const recurring: RecurringRule = {
      ...rule,
      nextDueDate,
      lastRecordedAt: nowIso,
    };
    snapshot.transactions = sortTransactionsDesc([transaction, ...snapshot.transactions]);
    snapshot.recurring = sortRecurring(
      snapshot.recurring.map((r) => (r.id === id ? recurring : r))
    );
    syncSnapshot(uid, snapshot, synced);
    return { transaction, recurring };
  },

  async deleteRecurring(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/recurring/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'recurring', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.recurring = snapshot.recurring.filter((r) => r.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async listDebts() {
    const { snapshot } = await ensureLoaded();
    return {
      items: [...snapshot.debts],
      totals: computeDebtTotals(snapshot.debts),
    };
  },

  async createDebt(
    data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>
  ): Promise<DebtEntry> {
    const { uid, snapshot } = await ensureLoaded();
    const id = makeId('dbt');
    const person = clampStr(data.person, 120, 'Person') || 'Person';
    const direction = data.direction === 'borrowed' ? 'borrowed' : 'lent';
    const amount = clampNum(data.amount, 0.01, 1);
    const paidAmount = Math.min(amount, clampNum(data.paidAmount, 0, 0));
    const date = clampDate(data.date);
    const dueDate = data.dueDate && DATE_RE.test(data.dueDate) ? data.dueDate : undefined;
    const note = clampStr(data.note, 500, '');
    const settled = paidAmount >= amount;
    const nowIso = new Date().toISOString();

    const payload: Record<string, unknown> = {
      id,
      ownerUid: uid,
      person,
      direction,
      amount,
      paidAmount,
      date,
      note,
      settled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (dueDate) payload.dueDate = dueDate;

    const docPath = `users/${uid}/debts/${id}`;
    const synced = await execFirestoreWrite(
      () => setDoc(doc(db, 'users', uid, 'debts', id), payload),
      OperationType.CREATE,
      docPath
    );

    const created: DebtEntry = {
      id,
      person,
      direction,
      amount,
      paidAmount,
      date,
      ...(dueDate ? { dueDate } : {}),
      note,
      settled,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    snapshot.debts = sortDebts([created, ...snapshot.debts]);
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async payDebt(id: string, amount: number): Promise<DebtEntry> {
    const { uid, snapshot } = await ensureLoaded();
    const existing = snapshot.debts.find((d) => d.id === id);
    if (!existing) throw new Error('Debt entry not found');
    if (existing.settled) return existing;

    const paidAmount = Math.min(
      existing.amount,
      clampNum(existing.paidAmount + Math.max(0, amount), 0, existing.paidAmount)
    );
    const settled = paidAmount >= existing.amount;
    const docPath = `users/${uid}/debts/${id}`;

    const synced = await execFirestoreWrite(
      () =>
        updateDoc(doc(db, 'users', uid, 'debts', id), {
          paidAmount,
          settled,
          updatedAt: serverTimestamp(),
        }),
      OperationType.UPDATE,
      docPath
    );

    const updated: DebtEntry = {
      ...existing,
      paidAmount,
      settled,
      updatedAt: new Date().toISOString(),
    };
    snapshot.debts = sortDebts(snapshot.debts.map((d) => (d.id === id ? updated : d)));
    syncSnapshot(uid, snapshot, synced);
    return updated;
  },

  async deleteDebt(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/debts/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'debts', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.debts = snapshot.debts.filter((d) => d.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async listShopping() {
    const { snapshot } = await ensureLoaded();
    return {
      items: [...snapshot.shoppingList],
      totals: computeShoppingTotals(snapshot.shoppingList),
    };
  },

  async createShoppingItem(data: {
    name: string;
    quantity?: string;
    estimatedPrice?: number;
  }): Promise<ShoppingItem> {
    const { uid, snapshot } = await ensureLoaded();
    const id = makeId('shp');
    const name = clampStr(data.name, 140, 'Item') || 'Item';
    const quantity = clampStr(data.quantity, 64, '');
    const estimatedPrice = clampNum(data.estimatedPrice, 0, 0);
    const docPath = `users/${uid}/shoppingList/${id}`;

    const synced = await execFirestoreWrite(
      () =>
        setDoc(doc(db, 'users', uid, 'shoppingList', id), {
          id,
          ownerUid: uid,
          name,
          quantity,
          estimatedPrice,
          checked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      OperationType.CREATE,
      docPath
    );

    const created: ShoppingItem = {
      id,
      name,
      quantity,
      estimatedPrice,
      checked: false,
      createdAt: new Date().toISOString(),
    };
    snapshot.shoppingList = sortShopping([created, ...snapshot.shoppingList]);
    syncSnapshot(uid, snapshot, synced);
    return created;
  },

  async updateShoppingItem(
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ): Promise<ShoppingItem> {
    const { uid, snapshot } = await ensureLoaded();
    const existing = snapshot.shoppingList.find((i) => i.id === id);
    if (!existing) throw new Error('Shopping item not found');

    const name = clampStr(patch.name ?? existing.name, 140, existing.name) || existing.name;
    const quantity = clampStr(patch.quantity ?? existing.quantity, 64, '');
    const estimatedPrice = clampNum(patch.estimatedPrice ?? existing.estimatedPrice, 0, existing.estimatedPrice);
    const checked = patch.checked ?? existing.checked;
    const docPath = `users/${uid}/shoppingList/${id}`;

    const synced = await execFirestoreWrite(
      () =>
        updateDoc(doc(db, 'users', uid, 'shoppingList', id), {
          name,
          quantity,
          estimatedPrice,
          checked,
          updatedAt: serverTimestamp(),
        }),
      OperationType.UPDATE,
      docPath
    );

    const updated: ShoppingItem = { ...existing, name, quantity, estimatedPrice, checked };
    snapshot.shoppingList = sortShopping(
      snapshot.shoppingList.map((i) => (i.id === id ? updated : i))
    );
    syncSnapshot(uid, snapshot, synced);
    return updated;
  },

  async checkoutShopping(data: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }): Promise<{ transaction: Transaction; removedCount: number }> {
    const { uid, snapshot } = await ensureLoaded();
    const checkedItems = snapshot.shoppingList.filter((i) => i.checked);
    const txId = makeId('tx');
    const nowIso = new Date().toISOString();
    const title = clampStr(data.title, 160, 'Bazaar') || 'Bazaar';
    const amount = clampNum(data.totalAmount, 0.01, 0.01);
    const category = clampStr(data.category, 64, 'Groceries') || 'Groceries';
    const account = clampStr(data.account, 64, 'Cash') || 'Cash';
    const date = clampDate(data.date);
    const note = checkedItems.map((i) => i.name).join(', ').slice(0, 500);

    const synced = await execFirestoreWrite(
      async () => {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          id: txId,
          ownerUid: uid,
          title,
          amount,
          type: 'expense',
          category,
          account,
          date,
          note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const item of checkedItems) {
          batch.delete(doc(db, 'users', uid, 'shoppingList', item.id));
        }
        await batch.commit();
      },
      OperationType.WRITE,
      `users/${uid}/shoppingList`
    );

    const transaction: Transaction = {
      id: txId,
      title,
      amount,
      type: 'expense',
      category,
      account,
      date,
      note,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    snapshot.transactions = sortTransactionsDesc([transaction, ...snapshot.transactions]);
    snapshot.shoppingList = snapshot.shoppingList.filter((i) => !i.checked);
    syncSnapshot(uid, snapshot, synced);
    return { transaction, removedCount: checkedItems.length };
  },

  async deleteShoppingItem(id: string): Promise<{ ok: boolean }> {
    const { uid, snapshot } = await ensureLoaded();
    const docPath = `users/${uid}/shoppingList/${id}`;
    const synced = await execFirestoreWrite(
      () => deleteDoc(doc(db, 'users', uid, 'shoppingList', id)),
      OperationType.DELETE,
      docPath
    );
    snapshot.shoppingList = snapshot.shoppingList.filter((i) => i.id !== id);
    syncSnapshot(uid, snapshot, synced);
    return { ok: true };
  },

  async getSettings(): Promise<AppSettings> {
    const { snapshot } = await ensureLoaded();
    return { ...snapshot.settings };
  },

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const { uid, displayName, snapshot } = {
      ...(await ensureLoaded()),
      displayName: requireUid().displayName,
    };
    const next = normalizeSettings({ ...snapshot.settings, ...patch }, displayName);

    // Always persist optional local profile metadata safely without violating deployed Firestore rules
    if (patch.basicAddress !== undefined || patch.onboardingCompleted !== undefined) {
      writeLocalProfileMeta(uid, {
        ...(patch.basicAddress !== undefined ? { basicAddress: next.basicAddress ?? '' } : {}),
        ...(patch.onboardingCompleted !== undefined
          ? { onboardingCompleted: Boolean(next.onboardingCompleted) }
          : {}),
      });
    }

    const remoteKeysChanged =
      patch.language !== undefined ||
      patch.currency !== undefined ||
      patch.theme !== undefined ||
      patch.profileName !== undefined ||
      patch.monthlyIncomeGoal !== undefined ||
      patch.accounts !== undefined ||
      patch.expenseCategories !== undefined ||
      patch.incomeCategories !== undefined;

    let synced = true;
    if (remoteKeysChanged) {
      const docPath = `users/${uid}/settings/default`;
      synced = await execFirestoreWrite(
        () =>
          updateDoc(doc(db, 'users', uid, 'settings', 'default'), {
            ...toFirestoreSettingsPayload(next),
            updatedAt: serverTimestamp(),
          }),
        OperationType.UPDATE,
        docPath
      );
    }

    snapshot.settings = next;
    syncSnapshot(uid, snapshot, synced);
    return { ...next };
  },

  async exportSnapshot(): Promise<StoreSnapshot> {
    const { snapshot } = await ensureLoaded();
    return structuredClone(snapshot);
  },

  async exportCsv(): Promise<string> {
    const { snapshot } = await ensureLoaded();
    return buildCsvFromTransactions(snapshot.transactions);
  },

  async replaceAll(nextSnapshot: StoreSnapshot): Promise<number> {
    const { uid, displayName, snapshot: current } = {
      ...(await ensureLoaded()),
      displayName: requireUid().displayName,
    };
    const nextSettings = normalizeSettings(
      { ...current.settings, ...(nextSnapshot.settings ?? {}) },
      displayName
    );
    const nowIso = new Date().toISOString();

    const cleanTx: Transaction[] = (nextSnapshot.transactions ?? []).map((t) => {
      const type = t.type === 'income' ? 'income' : t.type === 'transfer' ? 'transfer' : 'expense';
      const toAccount = type === 'transfer' ? clampStr(t.toAccount, 64) || undefined : undefined;
      return {
        id: safeId(t.id, 'tx'),
        title: clampStr(t.title, 160, 'Entry') || 'Entry',
        amount: clampNum(t.amount, 0.01, 0.01),
        type,
        category: type === 'transfer' ? 'Transfer' : clampStr(t.category, 64, 'Other') || 'Other',
        account: clampStr(t.account, 64, 'Cash') || 'Cash',
        ...(toAccount ? { toAccount } : {}),
        date: clampDate(t.date),
        note: clampStr(t.note, 500, ''),
        createdAt: t.createdAt ?? nowIso,
        updatedAt: t.updatedAt ?? nowIso,
      };
    });
    const cleanBudgets: Budget[] = (nextSnapshot.budgets ?? []).map((b) => ({
      id: safeId(b.id, 'bdg'),
      category: clampStr(b.category, 64, 'Other') || 'Other',
      limit: clampNum(b.limit, 0.01, 1),
      month: clampMonth(b.month),
    }));
    const cleanGoals: SavingsGoal[] = (nextSnapshot.goals ?? []).map((g) => ({
      id: safeId(g.id, 'gol'),
      title: clampStr(g.title, 140, 'Goal') || 'Goal',
      targetAmount: clampNum(g.targetAmount, 0.01, 1),
      savedAmount: clampNum(g.savedAmount, 0, 0),
      deadline: clampDate(g.deadline),
      category: clampStr(g.category, 64, 'Savings') || 'Savings',
      note: clampStr(g.note, 500, ''),
      createdAt: g.createdAt ?? nowIso,
    }));
    const cleanRecurring: RecurringRule[] = (nextSnapshot.recurring ?? []).map((r) => ({
      id: safeId(r.id, 'rec'),
      title: clampStr(r.title, 140, 'Bill') || 'Bill',
      amount: clampNum(r.amount, 0.01, 1),
      type: r.type === 'income' ? 'income' : 'expense',
      category: clampStr(r.category, 64, 'Utilities') || 'Utilities',
      account: clampStr(r.account, 64, 'Cash') || 'Cash',
      frequency: r.frequency === 'weekly' ? 'weekly' : r.frequency === 'yearly' ? 'yearly' : 'monthly',
      nextDueDate: clampDate(r.nextDueDate),
      active: Boolean(r.active ?? true),
      ...(r.lastRecordedAt ? { lastRecordedAt: r.lastRecordedAt.slice(0, 40) } : {}),
    }));
    const cleanDebts: DebtEntry[] = (nextSnapshot.debts ?? []).map((d) => {
      const amount = clampNum(d.amount, 0.01, 1);
      const paidAmount = Math.min(amount, clampNum(d.paidAmount, 0, 0));
      const dueDate = d.dueDate && DATE_RE.test(d.dueDate) ? d.dueDate : undefined;
      return {
        id: safeId(d.id, 'dbt'),
        person: clampStr(d.person, 120, 'Person') || 'Person',
        direction: d.direction === 'borrowed' ? 'borrowed' : 'lent',
        amount,
        paidAmount,
        date: clampDate(d.date),
        ...(dueDate ? { dueDate } : {}),
        note: clampStr(d.note, 500, ''),
        settled: d.settled ?? paidAmount >= amount,
        createdAt: d.createdAt ?? nowIso,
        updatedAt: d.updatedAt ?? nowIso,
      };
    });
    const cleanShopping: ShoppingItem[] = (nextSnapshot.shoppingList ?? []).map((s) => ({
      id: safeId(s.id, 'shp'),
      name: clampStr(s.name, 140, 'Item') || 'Item',
      quantity: clampStr(s.quantity, 64, ''),
      estimatedPrice: clampNum(s.estimatedPrice, 0, 0),
      checked: Boolean(s.checked),
      createdAt: s.createdAt ?? nowIso,
    }));

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const old of current.transactions) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'transactions', old.id)));
    }
    for (const old of current.budgets) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'budgets', old.id)));
    }
    for (const old of current.goals) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'goals', old.id)));
    }
    for (const old of current.recurring) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'recurring', old.id)));
    }
    for (const old of current.debts) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'debts', old.id)));
    }
    for (const old of current.shoppingList) {
      ops.push((b) => b.delete(doc(db, 'users', uid, 'shoppingList', old.id)));
    }

    for (const t of cleanTx) {
      const payload: Record<string, unknown> = {
        id: t.id,
        ownerUid: uid,
        title: t.title,
        amount: t.amount,
        type: t.type,
        category: t.category,
        account: t.account,
        date: t.date,
        note: t.note,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (t.toAccount) payload.toAccount = t.toAccount;
      ops.push((b) => b.set(doc(db, 'users', uid, 'transactions', t.id), payload));
    }
    for (const bg of cleanBudgets) {
      ops.push((b) =>
        b.set(doc(db, 'users', uid, 'budgets', bg.id), {
          id: bg.id,
          ownerUid: uid,
          category: bg.category,
          limit: bg.limit,
          month: bg.month,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const g of cleanGoals) {
      ops.push((b) =>
        b.set(doc(db, 'users', uid, 'goals', g.id), {
          id: g.id,
          ownerUid: uid,
          title: g.title,
          targetAmount: g.targetAmount,
          savedAmount: g.savedAmount,
          deadline: g.deadline,
          category: g.category,
          note: g.note,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    for (const r of cleanRecurring) {
      const payload: Record<string, unknown> = {
        id: r.id,
        ownerUid: uid,
        title: r.title,
        amount: r.amount,
        type: r.type,
        category: r.category,
        account: r.account,
        frequency: r.frequency,
        nextDueDate: r.nextDueDate,
        active: r.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (r.lastRecordedAt) payload.lastRecordedAt = r.lastRecordedAt;
      ops.push((b) => b.set(doc(db, 'users', uid, 'recurring', r.id), payload));
    }
    for (const d of cleanDebts) {
      const payload: Record<string, unknown> = {
        id: d.id,
        ownerUid: uid,
        person: d.person,
        direction: d.direction,
        amount: d.amount,
        paidAmount: d.paidAmount,
        date: d.date,
        note: d.note,
        settled: d.settled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (d.dueDate) payload.dueDate = d.dueDate;
      ops.push((b) => b.set(doc(db, 'users', uid, 'debts', d.id), payload));
    }
    for (const s of cleanShopping) {
      ops.push((b) =>
        b.set(doc(db, 'users', uid, 'shoppingList', s.id), {
          id: s.id,
          ownerUid: uid,
          name: s.name,
          quantity: s.quantity,
          estimatedPrice: s.estimatedPrice,
          checked: s.checked,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    ops.push((b) =>
      b.set(doc(db, 'users', uid, 'settings', 'default'), {
        ownerUid: uid,
        ...toFirestoreSettingsPayload(nextSettings),
        updatedAt: serverTimestamp(),
      })
    );
    if (nextSettings.basicAddress !== undefined || nextSettings.onboardingCompleted !== undefined) {
      writeLocalProfileMeta(uid, {
        ...(nextSettings.basicAddress !== undefined
          ? { basicAddress: nextSettings.basicAddress }
          : {}),
        ...(nextSettings.onboardingCompleted !== undefined
          ? { onboardingCompleted: nextSettings.onboardingCompleted }
          : {}),
      });
    }

    try {
      await commitInChunks(ops);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }

    cache = {
      uid,
      snapshot: {
        transactions: sortTransactionsDesc(cleanTx),
        budgets: cleanBudgets,
        goals: cleanGoals.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        recurring: sortRecurring(cleanRecurring),
        debts: sortDebts(cleanDebts),
        shoppingList: sortShopping(cleanShopping),
        settings: nextSettings,
      },
    };
    return cleanTx.length;
  },

  async importSnapshot(partial: Partial<StoreSnapshot>): Promise<{ ok: boolean; importedTransactions: number }> {
    const { snapshot } = await ensureLoaded();
    const count = await this.replaceAll({
      transactions: Array.isArray(partial.transactions) ? partial.transactions : [],
      budgets: Array.isArray(partial.budgets) ? partial.budgets : [],
      goals: Array.isArray(partial.goals) ? partial.goals : [],
      recurring: Array.isArray(partial.recurring) ? partial.recurring : [],
      debts: Array.isArray(partial.debts) ? partial.debts : [],
      shoppingList: Array.isArray(partial.shoppingList) ? partial.shoppingList : [],
      settings: partial.settings ? { ...snapshot.settings, ...partial.settings } : snapshot.settings,
    });
    return { ok: true, importedTransactions: count };
  },

  async clearData(): Promise<{ ok: boolean }> {
    const { snapshot } = await ensureLoaded();
    await this.replaceAll({
      transactions: [],
      budgets: [],
      goals: [],
      recurring: [],
      debts: [],
      shoppingList: [],
      settings: snapshot.settings,
    });
    return { ok: true };
  },

  async seedData(): Promise<{ ok: boolean }> {
    const { snapshot } = await ensureLoaded();
    const seed = createDemoSeedSnapshot(snapshot.settings);
    await this.replaceAll(seed);
    return { ok: true };
  },

  // ---- Per-user Native Firestore Cloud Backup ----
  async getCloudBackup(): Promise<{ exists: boolean; meta: CloudBackupMeta | null }> {
    const { uid } = requireUid();
    const metaPath = `users/${uid}/backups/latest`;
    try {
      const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
      if (!snap.exists()) return { exists: false, meta: null };
      const d = snap.data();
      const meta: CloudBackupMeta = {
        ownerUid: String(d.ownerUid),
        ownerEmail: String(d.ownerEmail ?? ''),
        ownerName: String(d.ownerName ?? ''),
        updatedAt: toIso(d.updatedAt),
        sizeBytes: Number(d.sizeBytes ?? 0),
        counts: d.counts as CloudBackupCounts,
      };
      return { exists: true, meta };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, metaPath);
    }
  },

  async saveCloudBackup(): Promise<{ meta: CloudBackupMeta }> {
    const { uid, email, displayName } = requireUid();
    const { snapshot } = await ensureLoaded();

    const entriesPath = `users/${uid}/backupEntries`;
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'users', uid, 'backupEntries'), where('ownerUid', '==', uid), limit(2500))
      );

      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
      for (const oldDoc of existingSnap.docs) {
        ops.push((b) => b.delete(oldDoc.ref));
      }

      const pushEntry = (kind: string, recordId: string, data: Record<string, unknown>) => {
        const entryId = safeId(`${kind}_${recordId}`, 'bkp');
        ops.push((b) =>
          b.set(doc(db, 'users', uid, 'backupEntries', entryId), {
            ownerUid: uid,
            kind,
            recordId: safeId(recordId, kind),
            data,
            updatedAt: serverTimestamp(),
          })
        );
      };

      for (const t of snapshot.transactions) {
        const data: Record<string, unknown> = {
          id: t.id,
          title: t.title,
          amount: t.amount,
          type: t.type,
          category: t.category,
          account: t.account,
          date: t.date,
          note: t.note,
          createdAt: t.createdAt,
          updatedAt: t.updatedAt,
        };
        if (t.toAccount) data.toAccount = t.toAccount;
        pushEntry('transaction', t.id, data);
      }
      for (const bg of snapshot.budgets) {
        pushEntry('budget', bg.id, {
          id: bg.id,
          category: bg.category,
          limit: bg.limit,
          month: bg.month,
        });
      }
      for (const g of snapshot.goals) {
        pushEntry('goal', g.id, {
          id: g.id,
          title: g.title,
          targetAmount: g.targetAmount,
          savedAmount: g.savedAmount,
          deadline: g.deadline,
          category: g.category,
          note: g.note,
          createdAt: g.createdAt,
        });
      }
      for (const r of snapshot.recurring) {
        const data: Record<string, unknown> = {
          id: r.id,
          title: r.title,
          amount: r.amount,
          type: r.type,
          category: r.category,
          account: r.account,
          frequency: r.frequency,
          nextDueDate: r.nextDueDate,
          active: r.active,
        };
        if (r.lastRecordedAt) data.lastRecordedAt = r.lastRecordedAt;
        pushEntry('recurring', r.id, data);
      }
      for (const d of snapshot.debts) {
        const data: Record<string, unknown> = {
          id: d.id,
          person: d.person,
          direction: d.direction,
          amount: d.amount,
          paidAmount: d.paidAmount,
          date: d.date,
          note: d.note,
          settled: d.settled,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        };
        if (d.dueDate) data.dueDate = d.dueDate;
        pushEntry('debt', d.id, data);
      }
      for (const s of snapshot.shoppingList) {
        pushEntry('shopping', s.id, {
          id: s.id,
          name: s.name,
          quantity: s.quantity,
          estimatedPrice: s.estimatedPrice,
          checked: s.checked,
          createdAt: s.createdAt,
        });
      }
      pushEntry('settings', 'default', { ...snapshot.settings });

      const counts: CloudBackupCounts = {
        transactions: snapshot.transactions.length,
        budgets: snapshot.budgets.length,
        goals: snapshot.goals.length,
        recurring: snapshot.recurring.length,
        debts: snapshot.debts.length,
        shoppingList: snapshot.shoppingList.length,
      };
      const sizeBytes = new TextEncoder().encode(JSON.stringify(snapshot)).length;

      ops.push((b) =>
        b.set(doc(db, 'users', uid, 'backups', 'latest'), {
          ownerUid: uid,
          ownerEmail: email,
          ownerName: displayName,
          sizeBytes,
          counts,
          updatedAt: serverTimestamp(),
        })
      );

      await commitInChunks(ops);

      return {
        meta: {
          ownerUid: uid,
          ownerEmail: email,
          ownerName: displayName,
          updatedAt: new Date().toISOString(),
          sizeBytes,
          counts,
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, entriesPath);
    }
  },

  async restoreCloudBackup(): Promise<{ ok: boolean; importedTransactions: number }> {
    const { uid } = requireUid();
    const entriesPath = `users/${uid}/backupEntries`;
    try {
      const entriesSnap = await getDocs(
        query(collection(db, 'users', uid, 'backupEntries'), where('ownerUid', '==', uid), limit(2500))
      );
      if (entriesSnap.empty) {
        throw new Error('No cloud backup found for this account');
      }

      const next: StoreSnapshot = {
        transactions: [],
        budgets: [],
        goals: [],
        recurring: [],
        debts: [],
        shoppingList: [],
        settings: { ...DEFAULT_SETTINGS },
      };

      for (const entryDoc of entriesSnap.docs) {
        const entry = entryDoc.data();
        const payload = (entry.data ?? {}) as DocumentData;
        switch (entry.kind) {
          case 'transaction':
            next.transactions.push(mapTransaction(payload));
            break;
          case 'budget':
            next.budgets.push(mapBudget(payload));
            break;
          case 'goal':
            next.goals.push(mapGoal(payload));
            break;
          case 'recurring':
            next.recurring.push(mapRecurring(payload));
            break;
          case 'debt':
            next.debts.push(mapDebt(payload));
            break;
          case 'shopping':
            next.shoppingList.push(mapShopping(payload));
            break;
          case 'settings':
            next.settings = normalizeSettings(payload as Partial<AppSettings>, requireUid().displayName);
            break;
          default:
            break;
        }
      }

      const importedTransactions = await this.replaceAll(next);
      return { ok: true, importedTransactions };
    } catch (error) {
      if (error instanceof Error && error.message.includes('No cloud backup found')) {
        throw error;
      }
      handleFirestoreError(error, OperationType.LIST, entriesPath);
    }
  },

  async deleteCloudBackup(): Promise<{ ok: boolean }> {
    const { uid } = requireUid();
    const metaPath = `users/${uid}/backups/latest`;
    try {
      const entriesSnap = await getDocs(
        query(collection(db, 'users', uid, 'backupEntries'), where('ownerUid', '==', uid), limit(2500))
      );
      const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
      for (const entryDoc of entriesSnap.docs) {
        ops.push((b) => b.delete(entryDoc.ref));
      }
      ops.push((b) => b.delete(doc(db, 'users', uid, 'backups', 'latest')));
      await commitInChunks(ops);
      return { ok: true };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, metaPath);
    }
  },
};
