import mongoose, { Schema, type Model } from 'mongoose';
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

const transactionSchema = new Schema<Transaction>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    amount: { type: Number, required: true, min: 0.01 },
    type: { type: String, enum: ['expense', 'income', 'transfer'], required: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    account: { type: String, required: true, trim: true, index: true },
    toAccount: { type: String, trim: true },
    date: { type: String, required: true, index: true },
    note: { type: String, default: '', trim: true, maxlength: 500 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);

const budgetSchema = new Schema<Budget>(
  {
    id: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    limit: { type: Number, required: true, min: 1 },
    month: { type: String, required: true, index: true },
  },
  { versionKey: false }
);
budgetSchema.index({ category: 1, month: 1 }, { unique: true });

const goalSchema = new Schema<SavingsGoal>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    targetAmount: { type: Number, required: true, min: 1 },
    savedAmount: { type: Number, required: true, min: 0 },
    deadline: { type: String, required: true },
    category: { type: String, default: 'Savings', trim: true },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    createdAt: { type: String, required: true },
  },
  { versionKey: false }
);

const recurringSchema = new Schema<RecurringRule>(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    amount: { type: Number, required: true, min: 0.01 },
    type: { type: String, enum: ['expense', 'income'], required: true },
    category: { type: String, required: true, trim: true },
    account: { type: String, required: true, trim: true },
    frequency: { type: String, enum: ['weekly', 'monthly', 'yearly'], required: true },
    nextDueDate: { type: String, required: true, index: true },
    active: { type: Boolean, default: true },
    lastRecordedAt: { type: String },
  },
  { versionKey: false }
);

const debtSchema = new Schema<DebtEntry>(
  {
    id: { type: String, required: true, unique: true, index: true },
    person: { type: String, required: true, trim: true, maxlength: 100 },
    direction: { type: String, enum: ['lent', 'borrowed'], required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidAmount: { type: Number, required: true, min: 0, default: 0 },
    date: { type: String, required: true },
    dueDate: { type: String },
    note: { type: String, default: '', trim: true, maxlength: 300 },
    settled: { type: Boolean, default: false, index: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false }
);

interface SettingsDocument extends AppSettings {
  key: string;
}

const settingsSchema = new Schema<SettingsDocument>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    language: { type: String, enum: ['bn', 'en'], default: 'bn' },
    currency: { type: String, enum: ['BDT', 'USD', 'EUR', 'GBP', 'INR'], default: 'BDT' },
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
    profileName: { type: String, default: 'তানভীর আহমেদ', maxlength: 80 },
    monthlyIncomeGoal: { type: Number, default: 95000, min: 0 },
    accounts: { type: [String], default: [] },
    expenseCategories: { type: [String], default: [] },
    incomeCategories: { type: [String], default: [] },
  },
  { versionKey: false }
);

const shoppingItemSchema = new Schema<ShoppingItem>(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: String, default: '', trim: true, maxlength: 40 },
    estimatedPrice: { type: Number, default: 0, min: 0 },
    checked: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
  },
  { versionKey: false }
);

export interface UserCloudBackupDocument {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  updatedAt: string;
  sizeBytes: number;
  counts: {
    transactions: number;
    budgets: number;
    goals: number;
    recurring: number;
    debts: number;
    shoppingList: number;
  };
  snapshot: StoreSnapshot;
}

const userCloudBackupSchema = new Schema<UserCloudBackupDocument>(
  {
    ownerUid: { type: String, required: true, unique: true, index: true },
    ownerEmail: { type: String, default: '', trim: true, maxlength: 200 },
    ownerName: { type: String, default: '', trim: true, maxlength: 140 },
    updatedAt: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    counts: {
      transactions: { type: Number, required: true, default: 0 },
      budgets: { type: Number, required: true, default: 0 },
      goals: { type: Number, required: true, default: 0 },
      recurring: { type: Number, required: true, default: 0 },
      debts: { type: Number, required: true, default: 0 },
      shoppingList: { type: Number, required: true, default: 0 },
    },
    snapshot: { type: Schema.Types.Mixed, required: true },
  },
  { versionKey: false }
);

function getOrCreateModel<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T> | undefined) ?? mongoose.model<T>(name, schema);
}

export const TransactionModel = getOrCreateModel<Transaction>('Transaction', transactionSchema);
export const BudgetModel = getOrCreateModel<Budget>('Budget', budgetSchema);
export const GoalModel = getOrCreateModel<SavingsGoal>('SavingsGoal', goalSchema);
export const RecurringModel = getOrCreateModel<RecurringRule>('RecurringRule', recurringSchema);
export const DebtModel = getOrCreateModel<DebtEntry>('DebtEntry', debtSchema);
export const ShoppingItemModel = getOrCreateModel<ShoppingItem>('ShoppingItem', shoppingItemSchema);
export const SettingsModel = getOrCreateModel<SettingsDocument>('AppSettings', settingsSchema);
export const UserCloudBackupModel = getOrCreateModel<UserCloudBackupDocument>(
  'UserCloudBackup',
  userCloudBackupSchema
);

