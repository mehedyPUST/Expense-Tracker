import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import type {
  AppSettings,
  Budget,
  DebtEntry,
  RecurringRule,
  SavingsGoal,
  ShoppingItem,
  StoreSnapshot,
  Transaction,
} from '../src/types';
import {
  BudgetModel,
  DebtModel,
  GoalModel,
  RecurringModel,
  SettingsModel,
  ShoppingItemModel,
  TransactionModel,
  UserCloudBackupModel,
} from './models';
import { createSeedSnapshot, DEFAULT_SETTINGS } from './seed';

const BASE_DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(BASE_DATA_DIR, 'ledger-store.json');
const CLOUD_BACKUPS_FILE = path.resolve(BASE_DATA_DIR, 'cloud-backups.json');

if (!STORE_FILE.startsWith(BASE_DATA_DIR + path.sep)) {
  throw new Error('Resolved storage path escaped data directory');
}
if (!CLOUD_BACKUPS_FILE.startsWith(BASE_DATA_DIR + path.sep)) {
  throw new Error('Resolved cloud backup path escaped data directory');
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

interface LocalCloudBackupRecord extends CloudBackupMeta {
  snapshot: StoreSnapshot;
}

export type StorageBackend = 'mongodb' | 'local-json';

class DatabaseRepository {
  private backend: StorageBackend = 'local-json';
  private mongoConfigured = false;
  private initialized = false;
  private memoryStore: StoreSnapshot | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  getBackend(): StorageBackend {
    return this.backend;
  }

  isMongoConfigured(): boolean {
    return this.mongoConfigured;
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    const mongoUri = process.env.MONGODB_URI?.trim() ?? '';
    this.mongoConfigured = Boolean(mongoUri);

    if (mongoUri) {
      try {
        mongoose.set('bufferCommands', false);
        await mongoose.connect(mongoUri, {
          serverSelectionTimeoutMS: 5000,
        });
        this.backend = 'mongodb';
        const txCount = await TransactionModel.countDocuments();
        const settingsDoc = await SettingsModel.findOne({ key: 'default' }).lean();
        if (txCount === 0 && !settingsDoc) {
          const seed = createSeedSnapshot();
          await this.replaceAll(seed);
        } else if (!settingsDoc) {
          await SettingsModel.create({ key: 'default', ...DEFAULT_SETTINGS });
        }
        this.initialized = true;
        console.log('Connected to MongoDB via Mongoose.');
        return;
      } catch (err) {
        console.warn(
          'MongoDB connection failed; falling back to persistent local JSON store:',
          err instanceof Error ? err.message : 'unknown error'
        );
      }
    }

    this.backend = 'local-json';
    await this.loadLocalStore();
    this.initialized = true;
    console.log('Using persistent server JSON store at data/ledger-store.json');
  }

  private async loadLocalStore(): Promise<StoreSnapshot> {
    await fs.mkdir(BASE_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
      this.memoryStore = {
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
        debts: Array.isArray(parsed.debts) ? parsed.debts : [],
        shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings ?? {}),
        },
      };
    } catch {
      this.memoryStore = createSeedSnapshot();
      await this.persistLocalStore(this.memoryStore);
    }
    return this.memoryStore;
  }

  private async persistLocalStore(snapshot: StoreSnapshot): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(BASE_DATA_DIR, { recursive: true });
      const tmpPath = path.resolve(BASE_DATA_DIR, `ledger-store.${process.pid}.tmp`);
      if (!tmpPath.startsWith(BASE_DATA_DIR + path.sep)) {
        throw new Error('Temporary storage path escaped data directory');
      }
      await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
      await fs.rename(tmpPath, STORE_FILE);
    });
    await this.writeQueue;
  }

  private async getLocal(): Promise<StoreSnapshot> {
    if (!this.memoryStore) {
      return this.loadLocalStore();
    }
    return this.memoryStore;
  }

  // ---- Snapshot / Bulk ----
  async getSnapshot(): Promise<StoreSnapshot> {
    if (this.backend === 'mongodb') {
      const [transactions, budgets, goals, recurring, debts, shoppingList, settingsDoc] =
        await Promise.all([
          TransactionModel.find({}, { _id: 0 }).sort({ date: -1, createdAt: -1 }).lean(),
          BudgetModel.find({}, { _id: 0 }).lean(),
          GoalModel.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean(),
          RecurringModel.find({}, { _id: 0 }).sort({ nextDueDate: 1 }).lean(),
          DebtModel.find({}, { _id: 0 }).sort({ settled: 1, date: -1 }).lean(),
          ShoppingItemModel.find({}, { _id: 0 }).sort({ checked: 1, createdAt: -1 }).lean(),
          SettingsModel.findOne({ key: 'default' }, { _id: 0, key: 0 }).lean(),
        ]);
      return {
        transactions,
        budgets,
        goals,
        recurring,
        debts,
        shoppingList,
        settings: { ...DEFAULT_SETTINGS, ...(settingsDoc ?? {}) },
      };
    }
    return structuredClone(await this.getLocal());
  }

  async replaceAll(snapshot: StoreSnapshot): Promise<void> {
    if (this.backend === 'mongodb') {
      await Promise.all([
        TransactionModel.deleteMany({}),
        BudgetModel.deleteMany({}),
        GoalModel.deleteMany({}),
        RecurringModel.deleteMany({}),
        DebtModel.deleteMany({}),
        ShoppingItemModel.deleteMany({}),
      ]);
      if (snapshot.transactions.length > 0) {
        await TransactionModel.insertMany(snapshot.transactions);
      }
      if (snapshot.budgets.length > 0) {
        await BudgetModel.insertMany(snapshot.budgets);
      }
      if (snapshot.goals.length > 0) {
        await GoalModel.insertMany(snapshot.goals);
      }
      if (snapshot.recurring.length > 0) {
        await RecurringModel.insertMany(snapshot.recurring);
      }
      if (snapshot.debts && snapshot.debts.length > 0) {
        await DebtModel.insertMany(snapshot.debts);
      }
      if (snapshot.shoppingList && snapshot.shoppingList.length > 0) {
        await ShoppingItemModel.insertMany(snapshot.shoppingList);
      }
      await SettingsModel.findOneAndUpdate(
        { key: 'default' },
        { $set: { key: 'default', ...DEFAULT_SETTINGS, ...snapshot.settings } },
        { upsert: true }
      );
      return;
    }

    this.memoryStore = structuredClone(snapshot);
    await this.persistLocalStore(this.memoryStore);
  }

  async clearRecords(): Promise<void> {
    const settings = await this.getSettings();
    await this.replaceAll({
      transactions: [],
      budgets: [],
      goals: [],
      recurring: [],
      debts: [],
      shoppingList: [],
      settings,
    });
  }

  async seedDemo(): Promise<void> {
    const currentSettings = await this.getSettings();
    const seed = createSeedSnapshot();
    seed.settings = {
      ...seed.settings,
      language: currentSettings.language,
      currency: currentSettings.currency,
      theme: currentSettings.theme,
    };
    await this.replaceAll(seed);
  }

  // ---- Transactions ----
  async listTransactions(): Promise<Transaction[]> {
    if (this.backend === 'mongodb') {
      return TransactionModel.find({}, { _id: 0 }).sort({ date: -1, createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.transactions].sort((a, b) =>
      b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)
    );
  }

  async createTransaction(tx: Transaction): Promise<Transaction> {
    if (this.backend === 'mongodb') {
      await TransactionModel.create(tx);
      return tx;
    }
    const store = await this.getLocal();
    store.transactions.unshift(tx);
    await this.persistLocalStore(store);
    return tx;
  }

  async updateTransaction(id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>): Promise<Transaction | null> {
    const updatedAt = new Date().toISOString();
    if (this.backend === 'mongodb') {
      const updated = await TransactionModel.findOneAndUpdate(
        { id },
        { $set: { ...patch, updatedAt } },
        { new: true, projection: { _id: 0 } }
      ).lean();
      return updated ?? null;
    }
    const store = await this.getLocal();
    const idx = store.transactions.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const next: Transaction = { ...store.transactions[idx], ...patch, updatedAt };
    store.transactions[idx] = next;
    await this.persistLocalStore(store);
    return next;
  }

  async deleteTransaction(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const result = await TransactionModel.deleteOne({ id });
      return result.deletedCount > 0;
    }
    const store = await this.getLocal();
    const initialLen = store.transactions.length;
    store.transactions = store.transactions.filter((item) => item.id !== id);
    if (store.transactions.length === initialLen) return false;
    await this.persistLocalStore(store);
    return true;
  }

  // ---- Budgets ----
  async listBudgets(month?: string): Promise<Budget[]> {
    if (this.backend === 'mongodb') {
      const query = month ? { month } : {};
      return BudgetModel.find(query, { _id: 0 }).lean();
    }
    const store = await this.getLocal();
    return month ? store.budgets.filter((b) => b.month === month) : [...store.budgets];
  }

  async upsertBudget(budget: Budget): Promise<Budget> {
    if (this.backend === 'mongodb') {
      const existing = await BudgetModel.findOne({
        category: budget.category,
        month: budget.month,
      }).lean();
      if (existing) {
        const updated = await BudgetModel.findOneAndUpdate(
          { id: existing.id },
          { $set: { limit: budget.limit } },
          { new: true, projection: { _id: 0 } }
        ).lean();
        return updated ?? existing;
      }
      await BudgetModel.create(budget);
      return budget;
    }
    const store = await this.getLocal();
    const idx = store.budgets.findIndex(
      (b) => b.category === budget.category && b.month === budget.month
    );
    if (idx >= 0) {
      store.budgets[idx] = { ...store.budgets[idx], limit: budget.limit };
      await this.persistLocalStore(store);
      return store.budgets[idx];
    }
    store.budgets.push(budget);
    await this.persistLocalStore(store);
    return budget;
  }

  async deleteBudget(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const result = await BudgetModel.deleteOne({ id });
      return result.deletedCount > 0;
    }
    const store = await this.getLocal();
    const initialLen = store.budgets.length;
    store.budgets = store.budgets.filter((b) => b.id !== id);
    if (store.budgets.length === initialLen) return false;
    await this.persistLocalStore(store);
    return true;
  }

  // ---- Savings Goals ----
  async listGoals(): Promise<SavingsGoal[]> {
    if (this.backend === 'mongodb') {
      return GoalModel.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.goals];
  }

  async createGoal(goal: SavingsGoal): Promise<SavingsGoal> {
    if (this.backend === 'mongodb') {
      await GoalModel.create(goal);
      return goal;
    }
    const store = await this.getLocal();
    store.goals.unshift(goal);
    await this.persistLocalStore(store);
    return goal;
  }

  async updateGoal(id: string, patch: Partial<Omit<SavingsGoal, 'id' | 'createdAt'>>): Promise<SavingsGoal | null> {
    if (this.backend === 'mongodb') {
      const updated = await GoalModel.findOneAndUpdate(
        { id },
        { $set: patch },
        { new: true, projection: { _id: 0 } }
      ).lean();
      return updated ?? null;
    }
    const store = await this.getLocal();
    const idx = store.goals.findIndex((g) => g.id === id);
    if (idx === -1) return null;
    store.goals[idx] = { ...store.goals[idx], ...patch };
    await this.persistLocalStore(store);
    return store.goals[idx];
  }

  async deleteGoal(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const result = await GoalModel.deleteOne({ id });
      return result.deletedCount > 0;
    }
    const store = await this.getLocal();
    const initialLen = store.goals.length;
    store.goals = store.goals.filter((g) => g.id !== id);
    if (store.goals.length === initialLen) return false;
    await this.persistLocalStore(store);
    return true;
  }

  // ---- Recurring ----
  async listRecurring(): Promise<RecurringRule[]> {
    if (this.backend === 'mongodb') {
      return RecurringModel.find({}, { _id: 0 }).sort({ nextDueDate: 1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.recurring].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }

  async createRecurring(rule: RecurringRule): Promise<RecurringRule> {
    if (this.backend === 'mongodb') {
      await RecurringModel.create(rule);
      return rule;
    }
    const store = await this.getLocal();
    store.recurring.push(rule);
    await this.persistLocalStore(store);
    return rule;
  }

  async updateRecurring(id: string, patch: Partial<Omit<RecurringRule, 'id'>>): Promise<RecurringRule | null> {
    if (this.backend === 'mongodb') {
      const updated = await RecurringModel.findOneAndUpdate(
        { id },
        { $set: patch },
        { new: true, projection: { _id: 0 } }
      ).lean();
      return updated ?? null;
    }
    const store = await this.getLocal();
    const idx = store.recurring.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    store.recurring[idx] = { ...store.recurring[idx], ...patch };
    await this.persistLocalStore(store);
    return store.recurring[idx];
  }

  async getRecurringById(id: string): Promise<RecurringRule | null> {
    if (this.backend === 'mongodb') {
      return (await RecurringModel.findOne({ id }, { _id: 0 }).lean()) ?? null;
    }
    const store = await this.getLocal();
    return store.recurring.find((r) => r.id === id) ?? null;
  }

  async deleteRecurring(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const result = await RecurringModel.deleteOne({ id });
      return result.deletedCount > 0;
    }
    const store = await this.getLocal();
    const initialLen = store.recurring.length;
    store.recurring = store.recurring.filter((r) => r.id !== id);
    if (store.recurring.length === initialLen) return false;
    await this.persistLocalStore(store);
    return true;
  }

  // ---- Debts / Qard Hasan ----
  async listDebts(): Promise<DebtEntry[]> {
    if (this.backend === 'mongodb') {
      return DebtModel.find({}, { _id: 0 }).sort({ settled: 1, date: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...(store.debts ?? [])].sort((a, b) =>
      a.settled === b.settled ? b.date.localeCompare(a.date) : a.settled ? 1 : -1
    );
  }

  async createDebt(debt: DebtEntry): Promise<DebtEntry> {
    if (this.backend === 'mongodb') {
      await DebtModel.create(debt);
      return debt;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.debts)) store.debts = [];
    store.debts.unshift(debt);
    await this.persistLocalStore(store);
    return debt;
  }

  async updateDebt(
    id: string,
    patch: Partial<Omit<DebtEntry, 'id' | 'createdAt'>>
  ): Promise<DebtEntry | null> {
    const updatedAt = new Date().toISOString();
    if (this.backend === 'mongodb') {
      const updated = await DebtModel.findOneAndUpdate(
        { id },
        { $set: { ...patch, updatedAt } },
        { new: true, projection: { _id: 0 } }
      ).lean();
      return updated ?? null;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.debts)) store.debts = [];
    const idx = store.debts.findIndex((d) => d.id === id);
    if (idx === -1) return null;
    store.debts[idx] = { ...store.debts[idx], ...patch, updatedAt };
    await this.persistLocalStore(store);
    return store.debts[idx];
  }

  async deleteDebt(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const result = await DebtModel.deleteOne({ id });
      return result.deletedCount > 0;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.debts)) return false;
    const len = store.debts.length;
    store.debts = store.debts.filter((d) => d.id !== id);
    if (store.debts.length === len) return false;
    await this.persistLocalStore(store);
    return true;
  }

  // ---- Shopping / Bazaar List ----
  async listShoppingItems(): Promise<ShoppingItem[]> {
    if (this.backend === 'mongodb') {
      return ShoppingItemModel.find({}, { _id: 0 }).sort({ checked: 1, createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...(store.shoppingList ?? [])].sort((a, b) =>
      a.checked === b.checked ? b.createdAt.localeCompare(a.createdAt) : a.checked ? 1 : -1
    );
  }

  async createShoppingItem(item: ShoppingItem): Promise<ShoppingItem> {
    if (this.backend === 'mongodb') {
      await ShoppingItemModel.create(item);
      return item;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.shoppingList)) store.shoppingList = [];
    store.shoppingList.unshift(item);
    await this.persistLocalStore(store);
    return item;
  }

  async updateShoppingItem(
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ): Promise<ShoppingItem | null> {
    if (this.backend === 'mongodb') {
      const updated = await ShoppingItemModel.findOneAndUpdate(
        { id },
        { $set: patch },
        { new: true, projection: { _id: 0 } }
      ).lean();
      return updated ?? null;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.shoppingList)) store.shoppingList = [];
    const idx = store.shoppingList.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    store.shoppingList[idx] = { ...store.shoppingList[idx], ...patch };
    await this.persistLocalStore(store);
    return store.shoppingList[idx];
  }

  async deleteShoppingItem(id: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const res = await ShoppingItemModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.shoppingList)) return false;
    const len = store.shoppingList.length;
    store.shoppingList = store.shoppingList.filter((i) => i.id !== id);
    if (store.shoppingList.length === len) return false;
    await this.persistLocalStore(store);
    return true;
  }

  async clearCheckedShoppingItems(): Promise<number> {
    if (this.backend === 'mongodb') {
      const res = await ShoppingItemModel.deleteMany({ checked: true });
      return res.deletedCount;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.shoppingList)) return 0;
    const before = store.shoppingList.length;
    store.shoppingList = store.shoppingList.filter((i) => !i.checked);
    await this.persistLocalStore(store);
    return before - store.shoppingList.length;
  }

  // ---- Settings ----
  async getSettings(): Promise<AppSettings> {
    if (this.backend === 'mongodb') {
      const doc = await SettingsModel.findOne({ key: 'default' }, { _id: 0, key: 0 }).lean();
      return { ...DEFAULT_SETTINGS, ...(doc ?? {}) };
    }
    const store = await this.getLocal();
    return { ...DEFAULT_SETTINGS, ...store.settings };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    if (this.backend === 'mongodb') {
      const updated = await SettingsModel.findOneAndUpdate(
        { key: 'default' },
        { $set: { key: 'default', ...patch } },
        { upsert: true, new: true, projection: { _id: 0, key: 0 } }
      ).lean();
      return { ...DEFAULT_SETTINGS, ...(updated ?? {}) };
    }
    const store = await this.getLocal();
    store.settings = { ...store.settings, ...patch };
    await this.persistLocalStore(store);
    return { ...store.settings };
  }

  // ---- Per-user Cloud Backups (keyed strictly by verified Firebase UID) ----
  private async loadLocalCloudBackups(): Promise<Record<string, LocalCloudBackupRecord>> {
    await fs.mkdir(BASE_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(CLOUD_BACKUPS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, LocalCloudBackupRecord>;
      }
      return {};
    } catch {
      return {};
    }
  }

  private async persistLocalCloudBackups(
    records: Record<string, LocalCloudBackupRecord>
  ): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(BASE_DATA_DIR, { recursive: true });
      const tmpPath = path.resolve(BASE_DATA_DIR, `cloud-backups.${process.pid}.tmp`);
      if (!tmpPath.startsWith(BASE_DATA_DIR + path.sep)) {
        throw new Error('Temporary cloud backup path escaped data directory');
      }
      await fs.writeFile(tmpPath, JSON.stringify(records, null, 2), 'utf8');
      await fs.rename(tmpPath, CLOUD_BACKUPS_FILE);
    });
    await this.writeQueue;
  }

  private computeBackupCounts(snapshot: StoreSnapshot): CloudBackupCounts {
    return {
      transactions: snapshot.transactions.length,
      budgets: snapshot.budgets.length,
      goals: snapshot.goals.length,
      recurring: snapshot.recurring.length,
      debts: (snapshot.debts ?? []).length,
      shoppingList: (snapshot.shoppingList ?? []).length,
    };
  }

  async getCloudBackupMeta(ownerUid: string): Promise<CloudBackupMeta | null> {
    if (this.backend === 'mongodb') {
      const doc = await UserCloudBackupModel.findOne(
        { ownerUid },
        { _id: 0, snapshot: 0 }
      ).lean();
      return doc ?? null;
    }
    const records = await this.loadLocalCloudBackups();
    const record = Object.prototype.hasOwnProperty.call(records, ownerUid)
      ? records[ownerUid]
      : undefined;
    if (!record) return null;
    const { snapshot: _omit, ...meta } = record;
    return meta;
  }

  async saveCloudBackup(
    ownerUid: string,
    ownerEmail: string,
    ownerName: string,
    snapshot: StoreSnapshot
  ): Promise<CloudBackupMeta> {
    const cleanSnapshot = structuredClone(snapshot);
    const updatedAt = new Date().toISOString();
    const sizeBytes = Buffer.byteLength(JSON.stringify(cleanSnapshot), 'utf8');
    const counts = this.computeBackupCounts(cleanSnapshot);
    const meta: CloudBackupMeta = {
      ownerUid,
      ownerEmail: ownerEmail.slice(0, 200),
      ownerName: ownerName.slice(0, 140),
      updatedAt,
      sizeBytes,
      counts,
    };

    if (this.backend === 'mongodb') {
      await UserCloudBackupModel.findOneAndUpdate(
        { ownerUid },
        { $set: { ...meta, snapshot: cleanSnapshot } },
        { upsert: true, new: true }
      );
      return meta;
    }

    const records = await this.loadLocalCloudBackups();
    records[ownerUid] = { ...meta, snapshot: cleanSnapshot };
    await this.persistLocalCloudBackups(records);
    return meta;
  }

  async getCloudBackupSnapshot(
    ownerUid: string
  ): Promise<{ meta: CloudBackupMeta; snapshot: StoreSnapshot } | null> {
    if (this.backend === 'mongodb') {
      const doc = await UserCloudBackupModel.findOne({ ownerUid }, { _id: 0 }).lean();
      if (!doc) return null;
      const { snapshot, ...meta } = doc;
      return { meta, snapshot };
    }
    const records = await this.loadLocalCloudBackups();
    const record = Object.prototype.hasOwnProperty.call(records, ownerUid)
      ? records[ownerUid]
      : undefined;
    if (!record) return null;
    const { snapshot, ...meta } = record;
    return { meta, snapshot: structuredClone(snapshot) };
  }

  async deleteCloudBackup(ownerUid: string): Promise<boolean> {
    if (this.backend === 'mongodb') {
      const res = await UserCloudBackupModel.deleteOne({ ownerUid });
      return res.deletedCount > 0;
    }
    const records = await this.loadLocalCloudBackups();
    if (!Object.prototype.hasOwnProperty.call(records, ownerUid)) return false;
    delete records[ownerUid];
    await this.persistLocalCloudBackups(records);
    return true;
  }
}

export const db = new DatabaseRepository();

