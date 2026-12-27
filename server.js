// server.ts
import "dotenv/config";
import crypto3 from "node:crypto";
import path3 from "node:path";
import fs3 from "node:fs";
import express from "express";
import { createServer as createViteServer } from "vite";
import { z } from "zod";

// server/db.ts
import fs from "node:fs/promises";
import path from "node:path";
import mongoose2 from "mongoose";

// server/models.ts
import mongoose, { Schema } from "mongoose";
var transactionSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    amount: { type: Number, required: true, min: 0.01 },
    type: { type: String, enum: ["expense", "income", "transfer"], required: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    account: { type: String, required: true, trim: true, index: true },
    toAccount: { type: String, trim: true },
    date: { type: String, required: true, index: true },
    note: { type: String, default: "", trim: true, maxlength: 500 },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true }
  },
  { versionKey: false }
);
var budgetSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    category: { type: String, required: true, trim: true },
    limit: { type: Number, required: true, min: 1 },
    month: { type: String, required: true, index: true }
  },
  { versionKey: false }
);
budgetSchema.index({ category: 1, month: 1 }, { unique: true });
var goalSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    targetAmount: { type: Number, required: true, min: 1 },
    savedAmount: { type: Number, required: true, min: 0 },
    deadline: { type: String, required: true },
    category: { type: String, default: "Savings", trim: true },
    note: { type: String, default: "", trim: true, maxlength: 300 },
    createdAt: { type: String, required: true }
  },
  { versionKey: false }
);
var recurringSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    amount: { type: Number, required: true, min: 0.01 },
    type: { type: String, enum: ["expense", "income"], required: true },
    category: { type: String, required: true, trim: true },
    account: { type: String, required: true, trim: true },
    frequency: { type: String, enum: ["weekly", "monthly", "yearly"], required: true },
    nextDueDate: { type: String, required: true, index: true },
    active: { type: Boolean, default: true },
    lastRecordedAt: { type: String }
  },
  { versionKey: false }
);
var debtSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    person: { type: String, required: true, trim: true, maxlength: 100 },
    direction: { type: String, enum: ["lent", "borrowed"], required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidAmount: { type: Number, required: true, min: 0, default: 0 },
    date: { type: String, required: true },
    dueDate: { type: String },
    note: { type: String, default: "", trim: true, maxlength: 300 },
    settled: { type: Boolean, default: false, index: true },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true }
  },
  { versionKey: false }
);
var settingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    language: { type: String, enum: ["bn", "en"], default: "bn" },
    currency: { type: String, enum: ["BDT", "USD", "EUR", "GBP", "INR"], default: "BDT" },
    theme: { type: String, enum: ["light", "dark"], default: "light" },
    profileName: { type: String, default: "\u09A4\u09BE\u09A8\u09AD\u09C0\u09B0 \u0986\u09B9\u09AE\u09C7\u09A6", maxlength: 80 },
    monthlyIncomeGoal: { type: Number, default: 95e3, min: 0 },
    accounts: { type: [String], default: [] },
    expenseCategories: { type: [String], default: [] },
    incomeCategories: { type: [String], default: [] }
  },
  { versionKey: false }
);
var shoppingItemSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    quantity: { type: String, default: "", trim: true, maxlength: 40 },
    estimatedPrice: { type: Number, default: 0, min: 0 },
    checked: { type: Boolean, default: false },
    createdAt: { type: String, required: true }
  },
  { versionKey: false }
);
var userCloudBackupSchema = new Schema(
  {
    ownerUid: { type: String, required: true, unique: true, index: true },
    ownerEmail: { type: String, default: "", trim: true, maxlength: 200 },
    ownerName: { type: String, default: "", trim: true, maxlength: 140 },
    updatedAt: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    counts: {
      transactions: { type: Number, required: true, default: 0 },
      budgets: { type: Number, required: true, default: 0 },
      goals: { type: Number, required: true, default: 0 },
      recurring: { type: Number, required: true, default: 0 },
      debts: { type: Number, required: true, default: 0 },
      shoppingList: { type: Number, required: true, default: 0 }
    },
    snapshot: { type: Schema.Types.Mixed, required: true }
  },
  { versionKey: false }
);
function getOrCreateModel(name, schema) {
  return mongoose.models[name] ?? mongoose.model(name, schema);
}
var TransactionModel = getOrCreateModel("Transaction", transactionSchema);
var BudgetModel = getOrCreateModel("Budget", budgetSchema);
var GoalModel = getOrCreateModel("SavingsGoal", goalSchema);
var RecurringModel = getOrCreateModel("RecurringRule", recurringSchema);
var DebtModel = getOrCreateModel("DebtEntry", debtSchema);
var ShoppingItemModel = getOrCreateModel("ShoppingItem", shoppingItemSchema);
var SettingsModel = getOrCreateModel("AppSettings", settingsSchema);
var UserCloudBackupModel = getOrCreateModel(
  "UserCloudBackup",
  userCloudBackupSchema
);

// server/seed.ts
import crypto from "node:crypto";
var DEFAULT_SETTINGS = {
  language: "bn",
  currency: "BDT",
  theme: "light",
  profileName: "\u09A4\u09BE\u09A8\u09AD\u09C0\u09B0 \u0986\u09B9\u09AE\u09C7\u09A6",
  monthlyIncomeGoal: 95e3,
  accounts: ["Cash", "bKash", "Nagad", "Bank", "Card"],
  expenseCategories: [
    "Food",
    "Groceries",
    "Rent",
    "Transport",
    "Utilities",
    "Health",
    "Shopping",
    "Education",
    "Charity",
    "Family"
  ],
  incomeCategories: ["Salary", "Freelance", "Business", "Gift", "Bonus", "Other"]
};
function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}
function formatDate(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function formatMonth(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}
function shiftMonthDay(now, monthsBack, dayOfMonth) {
  const target = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(dayOfMonth, maxDay);
  if (monthsBack === 0 && safeDay > now.getDate()) {
    return formatDate(new Date(target.getFullYear(), target.getMonth(), Math.max(1, now.getDate())));
  }
  return formatDate(new Date(target.getFullYear(), target.getMonth(), safeDay));
}
function createSeedSnapshot(now = /* @__PURE__ */ new Date()) {
  const currentMonth = formatMonth(now);
  const stamp = now.toISOString();
  const txSeeds = [
    // Current month income
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8 (Monthly Salary)", amount: 72e3, type: "income", category: "Salary", account: "Bank", monthsBack: 0, day: 1, note: "\u09B8\u09AB\u099F\u0993\u09AF\u09BC\u09CD\u09AF\u09BE\u09B0 \u0987\u099E\u09CD\u099C\u09BF\u09A8\u09BF\u09AF\u09BC\u09BE\u09B0\u09BF\u0982 \u09AC\u09C7\u09A4\u09A8" },
    { title: "\u09AB\u09CD\u09B0\u09BF\u09B2\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u0993\u09AF\u09BC\u09C7\u09AC \u09AA\u09CD\u09B0\u099C\u09C7\u0995\u09CD\u099F", amount: 24500, type: "income", category: "Freelance", account: "Bank", monthsBack: 0, day: 12, note: "\u0987-\u0995\u09AE\u09BE\u09B0\u09CD\u09B8 \u09A1\u09CD\u09AF\u09BE\u09B6\u09AC\u09CB\u09B0\u09CD\u09A1 \u09AE\u09BE\u0987\u09B2\u09B8\u09CD\u099F\u09CB\u09A8" },
    { title: "\u099F\u09BF\u0989\u09B6\u09A8\u09BF \u0993 \u09AE\u09C7\u09A8\u09CD\u099F\u09B0\u09BF\u0982 \u09AB\u09BF", amount: 3200, type: "income", category: "Other", account: "bKash", monthsBack: 0, day: 19, note: "\u09AA\u09CD\u09B0\u09CB\u0997\u09CD\u09B0\u09BE\u09AE\u09BF\u0982 \u09B8\u09C7\u09B6\u09A8" },
    { title: "\u09AC\u09CD\u09AF\u09BE\u0982\u0995 \u09A5\u09C7\u0995\u09C7 \u09AC\u09BF\u0995\u09BE\u09B6\u09C7 \u099F\u09CD\u09B0\u09BE\u09A8\u09CD\u09B8\u09AB\u09BE\u09B0", amount: 12e3, type: "transfer", category: "Transfer", account: "Bank", toAccount: "bKash", monthsBack: 0, day: 5, note: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BF\u09B2 \u09AA\u09B0\u09BF\u09B6\u09CB\u09A7\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF" },
    { title: "\u098F\u099F\u09BF\u098F\u09AE \u09A5\u09C7\u0995\u09C7 \u0995\u09CD\u09AF\u09BE\u09B6 \u0989\u09A4\u09CD\u09A4\u09CB\u09B2\u09A8", amount: 5e3, type: "transfer", category: "Transfer", account: "Bank", toAccount: "Cash", monthsBack: 0, day: 13, note: "\u09A6\u09C8\u09A8\u09A8\u09CD\u09A6\u09BF\u09A8 \u0996\u09B0\u099A \u0993 \u09AC\u09BE\u099C\u09BE\u09B0" },
    // Current month expenses
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE \u0993 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u099A\u09BE\u09B0\u09CD\u099C", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 0, day: 3, note: "\u09A7\u09BE\u09A8\u09AE\u09A8\u09CD\u09A1\u09BF \u09AB\u09CD\u09B2\u09CD\u09AF\u09BE\u099F \u09AD\u09BE\u09A1\u09BC\u09BE" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BE\u099C\u09BE\u09B0 (Shwapno)", amount: 6850, type: "expense", category: "Groceries", account: "Card", monthsBack: 0, day: 4, note: "\u099A\u09BE\u09B2, \u09A1\u09BE\u09B2, \u09A4\u09C7\u09B2 \u0993 \u09B6\u09BE\u0995\u09B8\u09AC\u099C\u09BF" },
    { title: "\u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u0993 \u0997\u09CD\u09AF\u09BE\u09B8 \u09AC\u09BF\u09B2", amount: 2940, type: "expense", category: "Utilities", account: "bKash", monthsBack: 0, day: 6, note: "\u09A1\u09C7\u09B8\u0995\u09CB \u09AA\u09CD\u09B0\u09BF\u09AA\u09C7\u0987\u09A1 \u0993 \u09A4\u09BF\u09A4\u09BE\u09B8" },
    { title: "\u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09C7\u099F \u09AC\u09CD\u09B0\u09A1\u09AC\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1 \u09AC\u09BF\u09B2", amount: 1200, type: "expense", category: "Utilities", account: "bKash", monthsBack: 0, day: 7, note: "\u09AB\u09BE\u0987\u09AC\u09BE\u09B0 \u09E9\u09E6 \u098F\u09AE\u09AC\u09BF\u09AA\u09BF\u098F\u09B8" },
    { title: "\u09AA\u09B0\u09BF\u09AC\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09A1\u09BF\u09A8\u09BE\u09B0", amount: 2650, type: "expense", category: "Food", account: "Card", monthsBack: 0, day: 8, note: "\u09B8\u09BE\u09AA\u09CD\u09A4\u09BE\u09B9\u09BF\u0995 \u09AA\u09BE\u09B0\u09BF\u09AC\u09BE\u09B0\u09BF\u0995 \u09AD\u09CB\u099C" },
    { title: "\u0985\u09AB\u09BF\u09B8 \u09AF\u09BE\u09A4\u09BE\u09AF\u09BC\u09BE\u09A4 \u0993 \u09AE\u09C7\u099F\u09CD\u09B0\u09CB \u09AA\u09BE\u09B8", amount: 1850, type: "expense", category: "Transport", account: "Nagad", monthsBack: 0, day: 10, note: "\u09B0\u200D\u09CD\u09AF\u09BE\u09AA\u09BF\u09A1 \u09AA\u09BE\u09B8 \u0993 \u09B0\u09BF\u0995\u09B6\u09BE" },
    { title: "\u0985\u09A8\u09B2\u09BE\u0987\u09A8 \u0995\u09CB\u09B0\u09CD\u09B8 \u0993 \u09AC\u0987", amount: 3400, type: "expense", category: "Education", account: "Card", monthsBack: 0, day: 11, note: "\u09B8\u09BF\u09B8\u09CD\u099F\u09C7\u09AE \u09A1\u09BF\u099C\u09BE\u0987\u09A8 \u09B9\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u09AC\u09C1\u0995" },
    { title: "\u09AB\u09BE\u09B0\u09CD\u09AE\u09C7\u09B8\u09BF \u0993 \u099A\u09C7\u0995\u0986\u09AA", amount: 1620, type: "expense", category: "Health", account: "bKash", monthsBack: 0, day: 14, note: "\u09AD\u09BF\u099F\u09BE\u09AE\u09BF\u09A8 \u0993 \u09B0\u09C1\u099F\u09BF\u09A8 \u099F\u09C7\u09B8\u09CD\u099F" },
    { title: "\u0995\u09BE\u0981\u099A\u09BE\u09AC\u09BE\u099C\u09BE\u09B0 \u0993 \u09AB\u09B2\u09AE\u09C2\u09B2", amount: 2480, type: "expense", category: "Groceries", account: "Cash", monthsBack: 0, day: 16, note: "\u09AE\u09BE\u099B, \u09AE\u09BE\u0982\u09B8 \u0993 \u09AE\u09CC\u09B8\u09C1\u09AE\u09BF \u09AB\u09B2" },
    { title: "\u09AC\u09BE\u09AC\u09BE-\u09AE\u09BE\u09AF\u09BC\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u0989\u09AA\u09B9\u09BE\u09B0", amount: 5500, type: "expense", category: "Family", account: "Nagad", monthsBack: 0, day: 17, note: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09B8\u09B9\u09BE\u09AF\u09BC\u09A4\u09BE" },
    { title: "\u0995\u09CD\u09AF\u09BE\u09AB\u09C7 \u0993 \u09B2\u09BE\u099E\u09CD\u099A", amount: 980, type: "expense", category: "Food", account: "bKash", monthsBack: 0, day: 20, note: "\u099F\u09BF\u09AE \u09AE\u09BF\u099F\u09BF\u0982 \u0995\u09AB\u09BF \u0993 \u09B8\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u0989\u0987\u099A" },
    { title: "\u0989\u0987\u09A8\u09CD\u099F\u09BE\u09B0 \u099C\u09CD\u09AF\u09BE\u0995\u09C7\u099F \u0995\u09C7\u09A8\u09BE\u0995\u09BE\u099F\u09BE", amount: 4200, type: "expense", category: "Shopping", account: "Card", monthsBack: 0, day: 21, note: "\u09AE\u09CC\u09B8\u09C1\u09AE\u09BF \u09AA\u09CB\u09B6\u09BE\u0995" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09A6\u09BE\u09A8 \u0993 \u09B8\u09A6\u0995\u09BE", amount: 1500, type: "expense", category: "Charity", account: "bKash", monthsBack: 0, day: 23, note: "\u09AE\u09B8\u099C\u09BF\u09A6 \u0993 \u0985\u09B8\u09B9\u09BE\u09AF\u09BC \u09B8\u09B9\u09BE\u09AF\u09BC\u09A4\u09BE" },
    // Last month (monthsBack: 1)
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8 (Monthly Salary)", amount: 72e3, type: "income", category: "Salary", account: "Bank", monthsBack: 1, day: 1, note: "\u09B8\u09AB\u099F\u0993\u09AF\u09BC\u09CD\u09AF\u09BE\u09B0 \u0987\u099E\u09CD\u099C\u09BF\u09A8\u09BF\u09AF\u09BC\u09BE\u09B0\u09BF\u0982 \u09AC\u09C7\u09A4\u09A8" },
    { title: "\u09AB\u09CD\u09B0\u09BF\u09B2\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u0995\u09A8\u09B8\u09BE\u09B2\u09CD\u099F\u09BF\u0982", amount: 16e3, type: "income", category: "Freelance", account: "Bank", monthsBack: 1, day: 15, note: "\u098F\u09AA\u09BF\u0986\u0987 \u0986\u09B0\u09CD\u0995\u09BF\u099F\u09C7\u0995\u099A\u09BE\u09B0 \u09B0\u09BF\u09AD\u09BF\u0989" },
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE \u0993 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u099A\u09BE\u09B0\u09CD\u099C", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 1, day: 3, note: "\u09AB\u09CD\u09B2\u09CD\u09AF\u09BE\u099F \u09AD\u09BE\u09A1\u09BC\u09BE" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BE\u099C\u09BE\u09B0", amount: 8400, type: "expense", category: "Groceries", account: "Card", monthsBack: 1, day: 5, note: "\u09B8\u09C1\u09AA\u09BE\u09B0\u09B6\u09AA \u0993 \u0995\u09BE\u0981\u099A\u09BE\u09AC\u09BE\u099C\u09BE\u09B0" },
    { title: "\u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE, \u0997\u09CD\u09AF\u09BE\u09B8 \u0993 \u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09C7\u099F", amount: 4380, type: "expense", category: "Utilities", account: "bKash", monthsBack: 1, day: 8, note: "\u09B8\u09AC \u0987\u0989\u099F\u09BF\u09B2\u09BF\u099F\u09BF \u09AC\u09BF\u09B2" },
    { title: "\u09B0\u09C7\u09B8\u09CD\u09A4\u09CB\u09B0\u09BE\u0981 \u0993 \u09AB\u09C1\u09A1 \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF", amount: 4650, type: "expense", category: "Food", account: "bKash", monthsBack: 1, day: 14, note: "\u09AC\u09A8\u09CD\u09A7\u09C1\u09A6\u09C7\u09B0 \u0986\u09A1\u09CD\u09A1\u09BE \u0993 \u09A1\u09BF\u09A8\u09BE\u09B0" },
    { title: "\u09AF\u09BE\u09A4\u09BE\u09AF\u09BC\u09BE\u09A4 \u0993 \u09B0\u09BE\u0987\u09A1 \u09B6\u09C7\u09AF\u09BC\u09BE\u09B0", amount: 2790, type: "expense", category: "Transport", account: "Nagad", monthsBack: 1, day: 18, note: "\u0985\u09AB\u09BF\u09B8 \u0993 \u099C\u09B0\u09C1\u09B0\u09BF \u09AD\u09CD\u09B0\u09AE\u09A3" },
    { title: "\u09AA\u09B0\u09BF\u09AC\u09BE\u09B0 \u09B8\u09B9\u09BE\u09AF\u09BC\u09A4\u09BE", amount: 6e3, type: "expense", category: "Family", account: "Nagad", monthsBack: 1, day: 20, note: "\u09AC\u09BE\u09A1\u09BC\u09BF\u09A4\u09C7 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB" },
    { title: "\u09A1\u09BE\u0995\u09CD\u09A4\u09BE\u09B0 \u0993 \u0993\u09B7\u09C1\u09A7", amount: 2800, type: "expense", category: "Health", account: "Cash", monthsBack: 1, day: 22, note: "\u09A1\u09C7\u09A8\u09CD\u099F\u09BE\u09B2 \u099A\u09C7\u0995\u0986\u09AA" },
    { title: "\u0987\u09B2\u09C7\u0995\u099F\u09CD\u09B0\u09A8\u09BF\u0995 \u098F\u0995\u09CD\u09B8\u09C7\u09B8\u09B0\u09BF\u099C", amount: 5400, type: "expense", category: "Shopping", account: "Card", monthsBack: 1, day: 25, note: "\u0993\u09AF\u09BC\u09CD\u09AF\u09BE\u09B0\u09B2\u09C7\u09B8 \u09AE\u09BE\u0989\u09B8 \u0993 \u09B9\u09BE\u09AC" },
    // 2 months ago
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8", amount: 7e4, type: "income", category: "Salary", account: "Bank", monthsBack: 2, day: 1, note: "" },
    { title: "\u09AB\u09CD\u09B0\u09BF\u09B2\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8 \u09A1\u09BF\u099C\u09BE\u0987\u09A8", amount: 14e3, type: "income", category: "Freelance", account: "bKash", monthsBack: 2, day: 18, note: "" },
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 2, day: 3, note: "" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BE\u099C\u09BE\u09B0", amount: 9100, type: "expense", category: "Groceries", account: "Card", monthsBack: 2, day: 9, note: "" },
    { title: "\u0996\u09BE\u09AC\u09BE\u09B0 \u0993 \u0995\u09CD\u09AF\u09BE\u09AB\u09C7", amount: 4200, type: "expense", category: "Food", account: "bKash", monthsBack: 2, day: 14, note: "" },
    { title: "\u0987\u0989\u099F\u09BF\u09B2\u09BF\u099F\u09BF \u09AC\u09BF\u09B2", amount: 4100, type: "expense", category: "Utilities", account: "bKash", monthsBack: 2, day: 11, note: "" },
    { title: "\u09AF\u09BE\u09A4\u09BE\u09AF\u09BC\u09BE\u09A4", amount: 3100, type: "expense", category: "Transport", account: "Cash", monthsBack: 2, day: 20, note: "" },
    { title: "\u09AA\u09B0\u09BF\u09AC\u09BE\u09B0 \u0993 \u0989\u09AA\u09B9\u09BE\u09B0", amount: 6500, type: "expense", category: "Family", account: "Nagad", monthsBack: 2, day: 22, note: "" },
    // 3 months ago
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8", amount: 7e4, type: "income", category: "Salary", account: "Bank", monthsBack: 3, day: 1, note: "" },
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 3, day: 3, note: "" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BE\u099C\u09BE\u09B0", amount: 7900, type: "expense", category: "Groceries", account: "Card", monthsBack: 3, day: 8, note: "" },
    { title: "\u0996\u09BE\u09AC\u09BE\u09B0 \u0993 \u09A1\u09C7\u09B2\u09BF\u09AD\u09BE\u09B0\u09BF", amount: 3900, type: "expense", category: "Food", account: "bKash", monthsBack: 3, day: 15, note: "" },
    { title: "\u0987\u0989\u099F\u09BF\u09B2\u09BF\u099F\u09BF \u09AC\u09BF\u09B2", amount: 4550, type: "expense", category: "Utilities", account: "bKash", monthsBack: 3, day: 12, note: "" },
    { title: "\u09AF\u09BE\u09A4\u09BE\u09AF\u09BC\u09BE\u09A4", amount: 2650, type: "expense", category: "Transport", account: "Cash", monthsBack: 3, day: 19, note: "" },
    { title: "\u0995\u09C7\u09A8\u09BE\u0995\u09BE\u099F\u09BE", amount: 6800, type: "expense", category: "Shopping", account: "Card", monthsBack: 3, day: 24, note: "" },
    // 4 months ago
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8", amount: 7e4, type: "income", category: "Salary", account: "Bank", monthsBack: 4, day: 1, note: "" },
    { title: "\u09AB\u09C7\u09B8\u09CD\u099F\u09BF\u09AD\u09BE\u09B2 \u09AC\u09CB\u09A8\u09BE\u09B8", amount: 28e3, type: "income", category: "Bonus", account: "Bank", monthsBack: 4, day: 10, note: "" },
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 4, day: 3, note: "" },
    { title: "\u09AC\u09BE\u099C\u09BE\u09B0 \u0993 \u0989\u09CE\u09B8\u09AC \u0996\u09B0\u099A", amount: 12800, type: "expense", category: "Groceries", account: "Card", monthsBack: 4, day: 11, note: "" },
    { title: "\u09AA\u09B0\u09BF\u09AC\u09BE\u09B0 \u0993 \u0989\u09AA\u09B9\u09BE\u09B0", amount: 14500, type: "expense", category: "Family", account: "Nagad", monthsBack: 4, day: 14, note: "" },
    { title: "\u09AD\u09CD\u09B0\u09AE\u09A3 \u0993 \u09AF\u09BE\u09A4\u09BE\u09AF\u09BC\u09BE\u09A4", amount: 5600, type: "expense", category: "Transport", account: "bKash", monthsBack: 4, day: 21, note: "" },
    { title: "\u0987\u0989\u099F\u09BF\u09B2\u09BF\u099F\u09BF \u09AC\u09BF\u09B2", amount: 4200, type: "expense", category: "Utilities", account: "bKash", monthsBack: 4, day: 9, note: "" },
    // 5 months ago
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8", amount: 68e3, type: "income", category: "Salary", account: "Bank", monthsBack: 5, day: 1, note: "" },
    { title: "\u09AB\u09CD\u09B0\u09BF\u09B2\u09CD\u09AF\u09BE\u09A8\u09CD\u09B8\u09BF\u0982", amount: 11500, type: "income", category: "Freelance", account: "bKash", monthsBack: 5, day: 20, note: "" },
    { title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE", amount: 18500, type: "expense", category: "Rent", account: "Bank", monthsBack: 5, day: 3, note: "" },
    { title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09BE\u099C\u09BE\u09B0", amount: 8200, type: "expense", category: "Groceries", account: "Card", monthsBack: 5, day: 7, note: "" },
    { title: "\u0996\u09BE\u09AC\u09BE\u09B0", amount: 3450, type: "expense", category: "Food", account: "bKash", monthsBack: 5, day: 13, note: "" },
    { title: "\u0987\u0989\u099F\u09BF\u09B2\u09BF\u099F\u09BF", amount: 3980, type: "expense", category: "Utilities", account: "bKash", monthsBack: 5, day: 10, note: "" },
    { title: "\u09B6\u09BF\u0995\u09CD\u09B7\u09BE \u0993 \u0995\u09CB\u09B0\u09CD\u09B8", amount: 4800, type: "expense", category: "Education", account: "Card", monthsBack: 5, day: 18, note: "" }
  ];
  const transactions = txSeeds.map((seed) => {
    const date = shiftMonthDay(now, seed.monthsBack, seed.day);
    return {
      id: makeId("tx"),
      title: seed.title,
      amount: seed.amount,
      type: seed.type,
      category: seed.category,
      account: seed.account,
      ...seed.toAccount ? { toAccount: seed.toAccount } : {},
      date,
      note: seed.note,
      createdAt: stamp,
      updatedAt: stamp
    };
  });
  const budgets = [
    { id: makeId("bdg"), category: "Food", limit: 6e3, month: currentMonth },
    { id: makeId("bdg"), category: "Groceries", limit: 11e3, month: currentMonth },
    { id: makeId("bdg"), category: "Utilities", limit: 5e3, month: currentMonth },
    { id: makeId("bdg"), category: "Shopping", limit: 5e3, month: currentMonth },
    { id: makeId("bdg"), category: "Transport", limit: 3500, month: currentMonth },
    { id: makeId("bdg"), category: "Charity", limit: 2500, month: currentMonth }
  ];
  const goals = [
    {
      id: makeId("gol"),
      title: "\u0987\u09AE\u09BE\u09B0\u09CD\u099C\u09C7\u09A8\u09CD\u09B8\u09BF \u09AB\u09BE\u09A8\u09CD\u09A1 (\u09EC \u09AE\u09BE\u09B8)",
      targetAmount: 3e5,
      savedAmount: 185e3,
      deadline: formatDate(new Date(now.getFullYear() + 1, 5, 30)),
      category: "Safety",
      note: "\u0985\u09AA\u09CD\u09B0\u09A4\u09CD\u09AF\u09BE\u09B6\u09BF\u09A4 \u09AA\u09B0\u09BF\u09B8\u09CD\u09A5\u09BF\u09A4\u09BF\u09B0 \u099C\u09A8\u09CD\u09AF \u09A8\u09BF\u09B0\u09BE\u09AA\u09A6 \u09B0\u09BF\u099C\u09BE\u09B0\u09CD\u09AD",
      createdAt: stamp
    },
    {
      id: makeId("gol"),
      title: "\u09A8\u09A4\u09C1\u09A8 \u09AE\u09CD\u09AF\u09BE\u0995\u09AC\u09C1\u0995 / \u0993\u09AF\u09BC\u09BE\u09B0\u09CD\u0995\u09B8\u09CD\u099F\u09C7\u09B6\u09A8",
      targetAmount: 165e3,
      savedAmount: 98e3,
      deadline: formatDate(new Date(now.getFullYear() + 1, 2, 15)),
      category: "Tech",
      note: "\u09A1\u09C7\u09AD\u09C7\u09B2\u09AA\u09AE\u09C7\u09A8\u09CD\u099F \u0995\u09BE\u099C\u09C7\u09B0 \u0986\u09AA\u0997\u09CD\u09B0\u09C7\u09A1",
      createdAt: stamp
    },
    {
      id: makeId("gol"),
      title: "\u0995\u0995\u09CD\u09B8\u09AC\u09BE\u099C\u09BE\u09B0 \u0993 \u09B8\u09BF\u09B2\u09C7\u099F \u09AD\u09CD\u09B0\u09AE\u09A3",
      targetAmount: 6e4,
      savedAmount: 42500,
      deadline: formatDate(new Date(now.getFullYear() + 1, 1, 20)),
      category: "Travel",
      note: "\u09AA\u09B0\u09BF\u09AC\u09BE\u09B0\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09B6\u09C0\u09A4\u0995\u09BE\u09B2\u09C0\u09A8 \u099F\u09CD\u09AF\u09C1\u09B0",
      createdAt: stamp
    }
  ];
  const nextMonthStart = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const nextMonthFive = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 5));
  const nextMonthSeven = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 7));
  const nextMonthTwelve = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 12));
  const recurring = [
    {
      id: makeId("rec"),
      title: "\u09AE\u09BE\u09B8\u09BF\u0995 \u09AC\u09C7\u09A4\u09A8 (Monthly Salary)",
      amount: 72e3,
      type: "income",
      category: "Salary",
      account: "Bank",
      frequency: "monthly",
      nextDueDate: nextMonthStart,
      active: true
    },
    {
      id: makeId("rec"),
      title: "\u09AC\u09BE\u09B8\u09BE \u09AD\u09BE\u09A1\u09BC\u09BE \u0993 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u099A\u09BE\u09B0\u09CD\u099C",
      amount: 18500,
      type: "expense",
      category: "Rent",
      account: "Bank",
      frequency: "monthly",
      nextDueDate: nextMonthStart,
      active: true
    },
    {
      id: makeId("rec"),
      title: "\u0987\u09A8\u09CD\u099F\u09BE\u09B0\u09A8\u09C7\u099F \u09AC\u09CD\u09B0\u09A1\u09AC\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1 \u09AC\u09BF\u09B2",
      amount: 1200,
      type: "expense",
      category: "Utilities",
      account: "bKash",
      frequency: "monthly",
      nextDueDate: nextMonthSeven,
      active: true
    },
    {
      id: makeId("rec"),
      title: "\u09AC\u09BF\u09A6\u09CD\u09AF\u09C1\u09CE \u0993 \u0997\u09CD\u09AF\u09BE\u09B8 \u09AC\u09BF\u09B2 (\u0986\u09A8\u09C1\u09AE\u09BE\u09A8\u09BF\u0995)",
      amount: 3e3,
      type: "expense",
      category: "Utilities",
      account: "bKash",
      frequency: "monthly",
      nextDueDate: nextMonthFive,
      active: true
    },
    {
      id: makeId("rec"),
      title: "\u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09B0\u09BF\u099A\u09BE\u09B0\u09CD\u099C \u0993 \u09A1\u09BE\u099F\u09BE \u09AA\u09CD\u09AF\u09BE\u0995",
      amount: 600,
      type: "expense",
      category: "Utilities",
      account: "bKash",
      frequency: "monthly",
      nextDueDate: nextMonthTwelve,
      active: true
    }
  ];
  const debts = [
    {
      id: makeId("dbt"),
      person: "\u09B0\u09BE\u0995\u09BF\u09AC \u09B9\u09BE\u09B8\u09BE\u09A8",
      direction: "lent",
      amount: 1e4,
      paidAmount: 4e3,
      date: shiftMonthDay(now, 0, 8),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 10)),
      note: "\u0995\u09B0\u09CD\u099C \u09B9\u09BE\u09B8\u09BE\u09A8\u09BE (\u09B8\u09C1\u09A6\u09AE\u09C1\u0995\u09CD\u09A4 \u09A7\u09BE\u09B0)",
      settled: false,
      createdAt: stamp,
      updatedAt: stamp
    },
    {
      id: makeId("dbt"),
      person: "\u09B8\u09BE\u0995\u09BF\u09AC\u09C1\u09B2 \u0987\u09B8\u09B2\u09BE\u09AE",
      direction: "lent",
      amount: 3500,
      paidAmount: 0,
      date: shiftMonthDay(now, 0, 18),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 2)),
      note: "\u099F\u09CD\u09AF\u09C1\u09B0\u09C7\u09B0 \u0996\u09B0\u099A\u09C7\u09B0 \u0985\u0982\u09B6",
      settled: false,
      createdAt: stamp,
      updatedAt: stamp
    },
    {
      id: makeId("dbt"),
      person: "\u09AE\u09BE\u09B9\u09AE\u09C1\u09A6 \u09AD\u09BE\u0987",
      direction: "borrowed",
      amount: 5e3,
      paidAmount: 2e3,
      date: shiftMonthDay(now, 1, 21),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 5)),
      note: "\u099C\u09B0\u09C1\u09B0\u09BF \u09AA\u09CD\u09B0\u09AF\u09BC\u09CB\u099C\u09A8\u09C7 \u09A8\u09C7\u0993\u09AF\u09BC\u09BE (\u09B8\u09C1\u09A6\u09AE\u09C1\u0995\u09CD\u09A4)",
      settled: false,
      createdAt: stamp,
      updatedAt: stamp
    }
  ];
  const shoppingList = [
    { id: makeId("shp"), name: "\u09AE\u09BF\u09A8\u09BF\u0995\u09C7\u099F \u099A\u09BE\u09B2", quantity: "\u09EB \u0995\u09C7\u099C\u09BF", estimatedPrice: 400, checked: true, createdAt: stamp },
    { id: makeId("shp"), name: "\u09AE\u09B8\u09C1\u09B0 \u09A1\u09BE\u09B2", quantity: "\u09E8 \u0995\u09C7\u099C\u09BF", estimatedPrice: 280, checked: false, createdAt: stamp },
    { id: makeId("shp"), name: "\u09B8\u09AF\u09BC\u09BE\u09AC\u09BF\u09A8 / \u09B8\u09B0\u09BF\u09B7\u09BE\u09B0 \u09A4\u09C7\u09B2", quantity: "\u09E8 \u09B2\u09BF\u099F\u09BE\u09B0", estimatedPrice: 380, checked: false, createdAt: stamp },
    { id: makeId("shp"), name: "\u09A1\u09BF\u09AE", quantity: "\u09E7 \u09A1\u099C\u09A8", estimatedPrice: 165, checked: false, createdAt: stamp },
    { id: makeId("shp"), name: "\u09B6\u09BE\u0995\u09B8\u09AC\u099C\u09BF \u0993 \u09AA\u09C7\u0981\u09AF\u09BC\u09BE\u099C", quantity: "\u09AE\u09BF\u09B6\u09CD\u09B0", estimatedPrice: 320, checked: false, createdAt: stamp }
  ];
  return {
    transactions,
    budgets,
    goals,
    recurring,
    debts,
    shoppingList,
    settings: { ...DEFAULT_SETTINGS }
  };
}

// server/db.ts
var BASE_DATA_DIR = path.resolve(process.cwd(), "data");
var STORE_FILE = path.resolve(BASE_DATA_DIR, "ledger-store.json");
var CLOUD_BACKUPS_FILE = path.resolve(BASE_DATA_DIR, "cloud-backups.json");
if (!STORE_FILE.startsWith(BASE_DATA_DIR + path.sep)) {
  throw new Error("Resolved storage path escaped data directory");
}
if (!CLOUD_BACKUPS_FILE.startsWith(BASE_DATA_DIR + path.sep)) {
  throw new Error("Resolved cloud backup path escaped data directory");
}
var DatabaseRepository = class {
  constructor() {
    this.backend = "local-json";
    this.mongoConfigured = false;
    this.initialized = false;
    this.memoryStore = null;
    this.writeQueue = Promise.resolve();
  }
  getBackend() {
    return this.backend;
  }
  isMongoConfigured() {
    return this.mongoConfigured;
  }
  async init() {
    if (this.initialized) return;
    const mongoUri = process.env.MONGODB_URI?.trim() ?? "";
    this.mongoConfigured = Boolean(mongoUri);
    if (mongoUri) {
      try {
        mongoose2.set("bufferCommands", false);
        await mongoose2.connect(mongoUri, {
          serverSelectionTimeoutMS: 5e3
        });
        this.backend = "mongodb";
        const txCount = await TransactionModel.countDocuments();
        const settingsDoc = await SettingsModel.findOne({ key: "default" }).lean();
        if (txCount === 0 && !settingsDoc) {
          const seed = createSeedSnapshot();
          await this.replaceAll(seed);
        } else if (!settingsDoc) {
          await SettingsModel.create({ key: "default", ...DEFAULT_SETTINGS });
        }
        this.initialized = true;
        console.log("Connected to MongoDB via Mongoose.");
        return;
      } catch (err) {
        console.warn(
          "MongoDB connection failed; falling back to persistent local JSON store:",
          err instanceof Error ? err.message : "unknown error"
        );
      }
    }
    this.backend = "local-json";
    await this.loadLocalStore();
    this.initialized = true;
    console.log("Using persistent server JSON store at data/ledger-store.json");
  }
  async loadLocalStore() {
    await fs.mkdir(BASE_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      this.memoryStore = {
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
        debts: Array.isArray(parsed.debts) ? parsed.debts : [],
        shoppingList: Array.isArray(parsed.shoppingList) ? parsed.shoppingList : [],
        settings: {
          ...DEFAULT_SETTINGS,
          ...parsed.settings ?? {}
        }
      };
    } catch {
      this.memoryStore = createSeedSnapshot();
      await this.persistLocalStore(this.memoryStore);
    }
    return this.memoryStore;
  }
  async persistLocalStore(snapshot) {
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(BASE_DATA_DIR, { recursive: true });
      const tmpPath = path.resolve(BASE_DATA_DIR, `ledger-store.${process.pid}.tmp`);
      if (!tmpPath.startsWith(BASE_DATA_DIR + path.sep)) {
        throw new Error("Temporary storage path escaped data directory");
      }
      await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
      await fs.rename(tmpPath, STORE_FILE);
    });
    await this.writeQueue;
  }
  async getLocal() {
    if (!this.memoryStore) {
      return this.loadLocalStore();
    }
    return this.memoryStore;
  }
  // ---- Snapshot / Bulk ----
  async getSnapshot() {
    if (this.backend === "mongodb") {
      const [transactions, budgets, goals, recurring, debts, shoppingList, settingsDoc] = await Promise.all([
        TransactionModel.find({}, { _id: 0 }).sort({ date: -1, createdAt: -1 }).lean(),
        BudgetModel.find({}, { _id: 0 }).lean(),
        GoalModel.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean(),
        RecurringModel.find({}, { _id: 0 }).sort({ nextDueDate: 1 }).lean(),
        DebtModel.find({}, { _id: 0 }).sort({ settled: 1, date: -1 }).lean(),
        ShoppingItemModel.find({}, { _id: 0 }).sort({ checked: 1, createdAt: -1 }).lean(),
        SettingsModel.findOne({ key: "default" }, { _id: 0, key: 0 }).lean()
      ]);
      return {
        transactions,
        budgets,
        goals,
        recurring,
        debts,
        shoppingList,
        settings: { ...DEFAULT_SETTINGS, ...settingsDoc ?? {} }
      };
    }
    return structuredClone(await this.getLocal());
  }
  async replaceAll(snapshot) {
    if (this.backend === "mongodb") {
      await Promise.all([
        TransactionModel.deleteMany({}),
        BudgetModel.deleteMany({}),
        GoalModel.deleteMany({}),
        RecurringModel.deleteMany({}),
        DebtModel.deleteMany({}),
        ShoppingItemModel.deleteMany({})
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
        { key: "default" },
        { $set: { key: "default", ...DEFAULT_SETTINGS, ...snapshot.settings } },
        { upsert: true }
      );
      return;
    }
    this.memoryStore = structuredClone(snapshot);
    await this.persistLocalStore(this.memoryStore);
  }
  async clearRecords() {
    const settings = await this.getSettings();
    await this.replaceAll({
      transactions: [],
      budgets: [],
      goals: [],
      recurring: [],
      debts: [],
      shoppingList: [],
      settings
    });
  }
  async seedDemo() {
    const currentSettings = await this.getSettings();
    const seed = createSeedSnapshot();
    seed.settings = {
      ...seed.settings,
      language: currentSettings.language,
      currency: currentSettings.currency,
      theme: currentSettings.theme
    };
    await this.replaceAll(seed);
  }
  // ---- Transactions ----
  async listTransactions() {
    if (this.backend === "mongodb") {
      return TransactionModel.find({}, { _id: 0 }).sort({ date: -1, createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.transactions].sort(
      (a, b) => b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)
    );
  }
  async createTransaction(tx) {
    if (this.backend === "mongodb") {
      await TransactionModel.create(tx);
      return tx;
    }
    const store = await this.getLocal();
    store.transactions.unshift(tx);
    await this.persistLocalStore(store);
    return tx;
  }
  async updateTransaction(id, patch) {
    const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (this.backend === "mongodb") {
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
    const next = { ...store.transactions[idx], ...patch, updatedAt };
    store.transactions[idx] = next;
    await this.persistLocalStore(store);
    return next;
  }
  async deleteTransaction(id) {
    if (this.backend === "mongodb") {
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
  async listBudgets(month) {
    if (this.backend === "mongodb") {
      const query = month ? { month } : {};
      return BudgetModel.find(query, { _id: 0 }).lean();
    }
    const store = await this.getLocal();
    return month ? store.budgets.filter((b) => b.month === month) : [...store.budgets];
  }
  async upsertBudget(budget) {
    if (this.backend === "mongodb") {
      const existing = await BudgetModel.findOne({
        category: budget.category,
        month: budget.month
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
  async deleteBudget(id) {
    if (this.backend === "mongodb") {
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
  async listGoals() {
    if (this.backend === "mongodb") {
      return GoalModel.find({}, { _id: 0 }).sort({ createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.goals];
  }
  async createGoal(goal) {
    if (this.backend === "mongodb") {
      await GoalModel.create(goal);
      return goal;
    }
    const store = await this.getLocal();
    store.goals.unshift(goal);
    await this.persistLocalStore(store);
    return goal;
  }
  async updateGoal(id, patch) {
    if (this.backend === "mongodb") {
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
  async deleteGoal(id) {
    if (this.backend === "mongodb") {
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
  async listRecurring() {
    if (this.backend === "mongodb") {
      return RecurringModel.find({}, { _id: 0 }).sort({ nextDueDate: 1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.recurring].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }
  async createRecurring(rule) {
    if (this.backend === "mongodb") {
      await RecurringModel.create(rule);
      return rule;
    }
    const store = await this.getLocal();
    store.recurring.push(rule);
    await this.persistLocalStore(store);
    return rule;
  }
  async updateRecurring(id, patch) {
    if (this.backend === "mongodb") {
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
  async getRecurringById(id) {
    if (this.backend === "mongodb") {
      return await RecurringModel.findOne({ id }, { _id: 0 }).lean() ?? null;
    }
    const store = await this.getLocal();
    return store.recurring.find((r) => r.id === id) ?? null;
  }
  async deleteRecurring(id) {
    if (this.backend === "mongodb") {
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
  async listDebts() {
    if (this.backend === "mongodb") {
      return DebtModel.find({}, { _id: 0 }).sort({ settled: 1, date: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.debts ?? []].sort(
      (a, b) => a.settled === b.settled ? b.date.localeCompare(a.date) : a.settled ? 1 : -1
    );
  }
  async createDebt(debt) {
    if (this.backend === "mongodb") {
      await DebtModel.create(debt);
      return debt;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.debts)) store.debts = [];
    store.debts.unshift(debt);
    await this.persistLocalStore(store);
    return debt;
  }
  async updateDebt(id, patch) {
    const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (this.backend === "mongodb") {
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
  async deleteDebt(id) {
    if (this.backend === "mongodb") {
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
  async listShoppingItems() {
    if (this.backend === "mongodb") {
      return ShoppingItemModel.find({}, { _id: 0 }).sort({ checked: 1, createdAt: -1 }).lean();
    }
    const store = await this.getLocal();
    return [...store.shoppingList ?? []].sort(
      (a, b) => a.checked === b.checked ? b.createdAt.localeCompare(a.createdAt) : a.checked ? 1 : -1
    );
  }
  async createShoppingItem(item) {
    if (this.backend === "mongodb") {
      await ShoppingItemModel.create(item);
      return item;
    }
    const store = await this.getLocal();
    if (!Array.isArray(store.shoppingList)) store.shoppingList = [];
    store.shoppingList.unshift(item);
    await this.persistLocalStore(store);
    return item;
  }
  async updateShoppingItem(id, patch) {
    if (this.backend === "mongodb") {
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
  async deleteShoppingItem(id) {
    if (this.backend === "mongodb") {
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
  async clearCheckedShoppingItems() {
    if (this.backend === "mongodb") {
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
  async getSettings() {
    if (this.backend === "mongodb") {
      const doc = await SettingsModel.findOne({ key: "default" }, { _id: 0, key: 0 }).lean();
      return { ...DEFAULT_SETTINGS, ...doc ?? {} };
    }
    const store = await this.getLocal();
    return { ...DEFAULT_SETTINGS, ...store.settings };
  }
  async updateSettings(patch) {
    if (this.backend === "mongodb") {
      const updated = await SettingsModel.findOneAndUpdate(
        { key: "default" },
        { $set: { key: "default", ...patch } },
        { upsert: true, new: true, projection: { _id: 0, key: 0 } }
      ).lean();
      return { ...DEFAULT_SETTINGS, ...updated ?? {} };
    }
    const store = await this.getLocal();
    store.settings = { ...store.settings, ...patch };
    await this.persistLocalStore(store);
    return { ...store.settings };
  }
  // ---- Per-user Cloud Backups (keyed strictly by verified Firebase UID) ----
  async loadLocalCloudBackups() {
    await fs.mkdir(BASE_DATA_DIR, { recursive: true });
    try {
      const raw = await fs.readFile(CLOUD_BACKUPS_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
      return {};
    } catch {
      return {};
    }
  }
  async persistLocalCloudBackups(records) {
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(BASE_DATA_DIR, { recursive: true });
      const tmpPath = path.resolve(BASE_DATA_DIR, `cloud-backups.${process.pid}.tmp`);
      if (!tmpPath.startsWith(BASE_DATA_DIR + path.sep)) {
        throw new Error("Temporary cloud backup path escaped data directory");
      }
      await fs.writeFile(tmpPath, JSON.stringify(records, null, 2), "utf8");
      await fs.rename(tmpPath, CLOUD_BACKUPS_FILE);
    });
    await this.writeQueue;
  }
  computeBackupCounts(snapshot) {
    return {
      transactions: snapshot.transactions.length,
      budgets: snapshot.budgets.length,
      goals: snapshot.goals.length,
      recurring: snapshot.recurring.length,
      debts: (snapshot.debts ?? []).length,
      shoppingList: (snapshot.shoppingList ?? []).length
    };
  }
  async getCloudBackupMeta(ownerUid) {
    if (this.backend === "mongodb") {
      const doc = await UserCloudBackupModel.findOne(
        { ownerUid },
        { _id: 0, snapshot: 0 }
      ).lean();
      return doc ?? null;
    }
    const records = await this.loadLocalCloudBackups();
    const record = Object.prototype.hasOwnProperty.call(records, ownerUid) ? records[ownerUid] : void 0;
    if (!record) return null;
    const { snapshot: _omit, ...meta } = record;
    return meta;
  }
  async saveCloudBackup(ownerUid, ownerEmail, ownerName, snapshot) {
    const cleanSnapshot = structuredClone(snapshot);
    const updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    const sizeBytes = Buffer.byteLength(JSON.stringify(cleanSnapshot), "utf8");
    const counts = this.computeBackupCounts(cleanSnapshot);
    const meta = {
      ownerUid,
      ownerEmail: ownerEmail.slice(0, 200),
      ownerName: ownerName.slice(0, 140),
      updatedAt,
      sizeBytes,
      counts
    };
    if (this.backend === "mongodb") {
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
  async getCloudBackupSnapshot(ownerUid) {
    if (this.backend === "mongodb") {
      const doc = await UserCloudBackupModel.findOne({ ownerUid }, { _id: 0 }).lean();
      if (!doc) return null;
      const { snapshot: snapshot2, ...meta2 } = doc;
      return { meta: meta2, snapshot: snapshot2 };
    }
    const records = await this.loadLocalCloudBackups();
    const record = Object.prototype.hasOwnProperty.call(records, ownerUid) ? records[ownerUid] : void 0;
    if (!record) return null;
    const { snapshot, ...meta } = record;
    return { meta, snapshot: structuredClone(snapshot) };
  }
  async deleteCloudBackup(ownerUid) {
    if (this.backend === "mongodb") {
      const res = await UserCloudBackupModel.deleteOne({ ownerUid });
      return res.deletedCount > 0;
    }
    const records = await this.loadLocalCloudBackups();
    if (!Object.prototype.hasOwnProperty.call(records, ownerUid)) return false;
    delete records[ownerUid];
    await this.persistLocalCloudBackups(records);
    return true;
  }
};
var db = new DatabaseRepository();

// server/auth.ts
import crypto2 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
var GOOGLE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var SAFE_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
var certCache = null;
var cachedProjectId = null;
function getFirebaseProjectId() {
  if (cachedProjectId) return cachedProjectId;
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) {
    cachedProjectId = fromEnv;
    return fromEnv;
  }
  try {
    const configPath = path2.resolve(process.cwd(), "firebase-applet-config.json");
    const raw = fs2.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed.projectId && typeof parsed.projectId === "string") {
      cachedProjectId = parsed.projectId.trim();
      return cachedProjectId;
    }
  } catch {
  }
  throw new Error("Firebase project ID is not configured on the server");
}
function parseMaxAgeSeconds(cacheControl) {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 3600;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return 3600;
  return Math.max(60, Math.min(86400, val));
}
async function fetchGoogleCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAt) {
    return certCache.certs;
  }
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error("Unable to fetch Google signing certificates");
  }
  const certs = await res.json();
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1e3
  };
  return certs;
}
function decodeBase64UrlJson(segment) {
  const decoded = Buffer.from(segment, "base64url").toString("utf8");
  const parsed = JSON.parse(decoded);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid token segment");
  }
  return parsed;
}
async function verifyFirebaseIdToken(token) {
  if (!token || typeof token !== "string" || token.length > 8192) {
    throw new Error("Missing or malformed authentication token");
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid token format");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Unsupported token signing algorithm");
  }
  let certs = await fetchGoogleCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await fetchGoogleCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error("Token signing key not recognized");
  }
  const verifier = crypto2.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(cert, signatureB64, "base64url");
  if (!signatureOk) {
    throw new Error("Token signature verification failed");
  }
  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1e3);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  if (payload.iss !== expectedIssuer) {
    throw new Error("Token issuer mismatch");
  }
  if (payload.aud !== projectId) {
    throw new Error("Token audience mismatch");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Authentication token expired");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("Token issued-at timestamp is invalid");
  }
  if (typeof payload.auth_time !== "number" || payload.auth_time > nowSec + 60) {
    throw new Error("Token auth time is invalid");
  }
  if (typeof payload.sub !== "string" || !SAFE_UID_RE.test(payload.sub)) {
    throw new Error("Invalid user subject identifier");
  }
  return {
    uid: payload.sub,
    email: typeof payload.email === "string" ? payload.email.slice(0, 200) : "",
    name: typeof payload.name === "string" ? payload.name.slice(0, 120) : ""
  };
}

// server.ts
var PORT = Number(process.env.PORT) || 3e3;
var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
var MONTH_RE = /^\d{4}-\d{2}$/;
var ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;
var transactionCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  amount: z.number().finite().positive("Amount must be greater than zero").max(1e9),
  type: z.enum(["expense", "income", "transfer"]),
  category: z.string().trim().min(1).max(60),
  account: z.string().trim().min(1).max(60),
  toAccount: z.string().trim().min(1).max(60).optional(),
  date: z.string().regex(DATE_RE, "Date must be YYYY-MM-DD"),
  note: z.string().trim().max(500).optional().default("")
}).refine((d) => d.type !== "transfer" || Boolean(d.toAccount) && d.toAccount !== d.account, {
  message: "Transfer destination must differ from source account",
  path: ["toAccount"]
});
var transactionUpdateSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  amount: z.number().finite().positive().max(1e9).optional(),
  type: z.enum(["expense", "income", "transfer"]).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  account: z.string().trim().min(1).max(60).optional(),
  toAccount: z.string().trim().min(1).max(60).optional(),
  date: z.string().regex(DATE_RE).optional(),
  note: z.string().trim().max(500).optional()
});
var debtCreateSchema = z.object({
  person: z.string().trim().min(1, "Person name is required").max(100),
  direction: z.enum(["lent", "borrowed"]),
  amount: z.number().finite().positive().max(1e9),
  paidAmount: z.number().finite().min(0).max(1e9).optional().default(0),
  date: z.string().regex(DATE_RE),
  dueDate: z.string().regex(DATE_RE).optional().or(z.literal("")),
  note: z.string().trim().max(300).optional().default("")
});
var debtPaySchema = z.object({
  amount: z.number().finite().positive().max(1e9)
});
var shoppingCreateSchema = z.object({
  name: z.string().trim().min(1, "Item name is required").max(120),
  quantity: z.string().trim().max(40).optional().default(""),
  estimatedPrice: z.number().finite().min(0).max(1e7).optional().default(0)
});
var shoppingUpdateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  quantity: z.string().trim().max(40).optional(),
  estimatedPrice: z.number().finite().min(0).max(1e7).optional(),
  checked: z.boolean().optional()
});
var shoppingCheckoutSchema = z.object({
  account: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(60).optional().default("Groceries"),
  totalAmount: z.number().finite().positive().max(1e8),
  title: z.string().trim().min(1).max(140),
  date: z.string().regex(DATE_RE)
});
var budgetUpsertSchema = z.object({
  category: z.string().trim().min(1).max(60),
  limit: z.number().finite().positive().max(1e9),
  month: z.string().regex(MONTH_RE)
});
var goalCreateSchema = z.object({
  title: z.string().trim().min(1).max(120),
  targetAmount: z.number().finite().positive().max(1e9),
  savedAmount: z.number().finite().min(0).max(1e9).optional().default(0),
  deadline: z.string().regex(DATE_RE),
  category: z.string().trim().min(1).max(40).optional().default("Savings"),
  note: z.string().trim().max(300).optional().default("")
});
var goalUpdateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  targetAmount: z.number().finite().positive().max(1e9).optional(),
  savedAmount: z.number().finite().min(0).max(1e9).optional(),
  contributeAmount: z.number().finite().positive().max(1e9).optional(),
  deadline: z.string().regex(DATE_RE).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  note: z.string().trim().max(300).optional()
});
var recurringCreateSchema = z.object({
  title: z.string().trim().min(1).max(140),
  amount: z.number().finite().positive().max(1e9),
  type: z.enum(["expense", "income"]),
  category: z.string().trim().min(1).max(60),
  account: z.string().trim().min(1).max(60),
  frequency: z.enum(["weekly", "monthly", "yearly"]),
  nextDueDate: z.string().regex(DATE_RE),
  active: z.boolean().optional().default(true)
});
var recurringUpdateSchema = recurringCreateSchema.partial();
var settingsUpdateSchema = z.object({
  language: z.enum(["bn", "en"]).optional(),
  currency: z.enum(["BDT", "USD", "EUR", "GBP", "INR"]).optional(),
  theme: z.enum(["light", "dark"]).optional(),
  profileName: z.string().trim().min(1).max(80).optional(),
  monthlyIncomeGoal: z.number().finite().min(0).max(1e9).optional(),
  accounts: z.array(z.string().trim().min(1).max(40)).min(1).max(20).optional(),
  expenseCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(30).optional(),
  incomeCategories: z.array(z.string().trim().min(1).max(40)).min(1).max(30).optional()
});
var importSnapshotSchema = z.object({
  transactions: z.array(
    z.object({
      id: z.string().regex(ID_RE).optional(),
      title: z.string().trim().min(1).max(140),
      amount: z.number().finite().positive().max(1e9),
      type: z.enum(["expense", "income", "transfer"]),
      category: z.string().trim().min(1).max(60),
      account: z.string().trim().min(1).max(60),
      toAccount: z.string().trim().min(1).max(60).optional(),
      date: z.string().regex(DATE_RE),
      note: z.string().trim().max(500).optional().default(""),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional()
    })
  ).max(5e3),
  budgets: z.array(
    budgetUpsertSchema.extend({
      id: z.string().regex(ID_RE).optional()
    })
  ).max(200).optional(),
  goals: z.array(
    goalCreateSchema.extend({
      id: z.string().regex(ID_RE).optional(),
      createdAt: z.string().optional()
    })
  ).max(100).optional(),
  recurring: z.array(
    recurringCreateSchema.extend({
      id: z.string().regex(ID_RE).optional(),
      lastRecordedAt: z.string().optional()
    })
  ).max(200).optional(),
  debts: z.array(
    debtCreateSchema.extend({
      id: z.string().regex(ID_RE).optional(),
      settled: z.boolean().optional(),
      createdAt: z.string().optional(),
      updatedAt: z.string().optional()
    })
  ).max(500).optional(),
  shoppingList: z.array(
    shoppingCreateSchema.extend({
      id: z.string().regex(ID_RE).optional(),
      checked: z.boolean().optional(),
      createdAt: z.string().optional()
    })
  ).max(500).optional(),
  settings: settingsUpdateSchema.optional()
});
function makeId2(prefix) {
  return `${prefix}_${crypto3.randomBytes(6).toString("hex")}`;
}
function getCurrentMonth() {
  const now = /* @__PURE__ */ new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
function getPreviousMonth(monthStr) {
  const [y, m] = monthStr.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function advanceDate(dateStr, frequency) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (frequency === "weekly") {
    dt.setDate(dt.getDate() + 7);
  } else if (frequency === "monthly") {
    const nextMonth = new Date(y, m, 1);
    const maxDay = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
    dt.setFullYear(nextMonth.getFullYear(), nextMonth.getMonth(), Math.min(d, maxDay));
  } else {
    dt.setFullYear(dt.getFullYear() + 1);
  }
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate()
  ).padStart(2, "0")}`;
}
function sanitizeCsvCell(value) {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
function isValidId(id) {
  return ID_RE.test(id);
}
async function requireFirebaseAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired sign-in session" });
  }
}
async function applyValidatedSnapshot(data) {
  const currentSettings = await db.getSettings();
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  await db.replaceAll({
    transactions: data.transactions.map((t) => ({
      id: t.id ?? makeId2("tx"),
      title: t.title,
      amount: Math.round(t.amount * 100) / 100,
      type: t.type,
      category: t.type === "transfer" ? "Transfer" : t.category,
      account: t.account,
      ...t.toAccount ? { toAccount: t.toAccount } : {},
      date: t.date,
      note: t.note ?? "",
      createdAt: t.createdAt ?? nowIso,
      updatedAt: t.updatedAt ?? nowIso
    })),
    budgets: (data.budgets ?? []).map((b) => ({
      id: b.id ?? makeId2("bdg"),
      category: b.category,
      limit: Math.round(b.limit * 100) / 100,
      month: b.month
    })),
    goals: (data.goals ?? []).map((g) => ({
      id: g.id ?? makeId2("gol"),
      title: g.title,
      targetAmount: Math.round(g.targetAmount * 100) / 100,
      savedAmount: Math.round((g.savedAmount ?? 0) * 100) / 100,
      deadline: g.deadline,
      category: g.category ?? "Savings",
      note: g.note ?? "",
      createdAt: g.createdAt ?? nowIso
    })),
    recurring: (data.recurring ?? []).map((r) => ({
      id: r.id ?? makeId2("rec"),
      title: r.title,
      amount: Math.round(r.amount * 100) / 100,
      type: r.type,
      category: r.category,
      account: r.account,
      frequency: r.frequency,
      nextDueDate: r.nextDueDate,
      active: r.active ?? true,
      lastRecordedAt: r.lastRecordedAt
    })),
    debts: (data.debts ?? []).map((d) => {
      const paid = Math.min(d.amount, d.paidAmount ?? 0);
      return {
        id: d.id ?? makeId2("dbt"),
        person: d.person,
        direction: d.direction,
        amount: Math.round(d.amount * 100) / 100,
        paidAmount: Math.round(paid * 100) / 100,
        date: d.date,
        dueDate: d.dueDate || void 0,
        note: d.note ?? "",
        settled: d.settled ?? paid >= d.amount,
        createdAt: d.createdAt ?? nowIso,
        updatedAt: d.updatedAt ?? nowIso
      };
    }),
    shoppingList: (data.shoppingList ?? []).map((s) => ({
      id: s.id ?? makeId2("shp"),
      name: s.name,
      quantity: s.quantity ?? "",
      estimatedPrice: Math.round((s.estimatedPrice ?? 0) * 100) / 100,
      checked: s.checked ?? false,
      createdAt: s.createdAt ?? nowIso
    })),
    settings: {
      ...currentSettings,
      ...data.settings ?? {}
    }
  });
  return data.transactions.length;
}
function buildAnalytics(transactions, periodMonth, rangeMonths, knownAccounts) {
  const isAll = periodMonth === "all";
  const targetMonth = isAll ? getCurrentMonth() : periodMonth;
  const prevMonth = getPreviousMonth(targetMonth);
  const inPeriod = isAll ? transactions : transactions.filter((t) => t.date.startsWith(targetMonth));
  const inPrev = isAll ? [] : transactions.filter((t) => t.date.startsWith(prevMonth));
  const totalIncome = inPeriod.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = inPeriod.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
  const prevIncome = inPrev.filter((t) => t.type === "income").reduce((sum, t) => sum + t.amount, 0);
  const prevExpense = inPrev.filter((t) => t.type === "expense").reduce((sum, t) => sum + t.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? (totalIncome - totalExpense) / totalIncome * 100 : 0;
  const incomeDeltaPct = prevIncome > 0 ? (totalIncome - prevIncome) / prevIncome * 100 : 0;
  const expenseDeltaPct = prevExpense > 0 ? (totalExpense - prevExpense) / prevExpense * 100 : 0;
  const [ty, tm] = targetMonth.split("-").map(Number);
  const daysInTargetMonth = new Date(ty, tm, 0).getDate();
  const now = /* @__PURE__ */ new Date();
  const elapsedDays = isAll ? Math.max(1, new Set(inPeriod.map((t) => t.date)).size) : targetMonth === getCurrentMonth() ? Math.max(1, now.getDate()) : daysInTargetMonth;
  const avgDailyExpense = totalExpense / elapsedDays;
  const projectedMonthExpense = targetMonth === getCurrentMonth() && !isAll ? avgDailyExpense * daysInTargetMonth : totalExpense;
  const walletMap = /* @__PURE__ */ new Map();
  for (const name of knownAccounts) {
    walletMap.set(name, {
      account: name,
      balance: 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      count: 0
    });
  }
  const ensureWallet = (name) => {
    let w = walletMap.get(name);
    if (!w) {
      w = { account: name, balance: 0, income: 0, expense: 0, transferIn: 0, transferOut: 0, count: 0 };
      walletMap.set(name, w);
    }
    return w;
  };
  for (const tx of transactions) {
    const src = ensureWallet(tx.account);
    if (tx.type === "income") {
      src.income += tx.amount;
      src.balance += tx.amount;
      src.count += 1;
    } else if (tx.type === "expense") {
      src.expense += tx.amount;
      src.balance -= tx.amount;
      src.count += 1;
    } else if (tx.type === "transfer" && tx.toAccount) {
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
  const monthlySeries = [];
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  for (let i = rangeMonths - 1; i >= 0; i -= 1) {
    const dt = new Date(ty, tm - 1 - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const label = `${monthNames[dt.getMonth()]} ${String(dt.getFullYear()).slice(-2)}`;
    const slice = transactions.filter((t) => t.date.startsWith(key));
    const income = slice.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = slice.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    monthlySeries.push({ month: key, label, income, expense, savings: income - expense });
  }
  const dailySeries = [];
  let cumulativeExpense = 0;
  const maxDayPlot = targetMonth === getCurrentMonth() ? Math.min(daysInTargetMonth, now.getDate()) : daysInTargetMonth;
  for (let d = 1; d <= maxDayPlot; d += 1) {
    const dateKey = `${targetMonth}-${String(d).padStart(2, "0")}`;
    const dayTx = transactions.filter((t) => t.date === dateKey);
    const income = dayTx.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const expense = dayTx.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    cumulativeExpense += expense;
    dailySeries.push({
      date: dateKey,
      day: String(d).padStart(2, "0"),
      income,
      expense,
      cumulativeExpense
    });
  }
  const catMap = /* @__PURE__ */ new Map();
  const prevCatMap = /* @__PURE__ */ new Map();
  let topTx = null;
  for (const tx of inPeriod) {
    if (tx.type !== "expense") continue;
    const prev = catMap.get(tx.category) ?? { amount: 0, count: 0 };
    catMap.set(tx.category, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    if (!topTx || tx.amount > topTx.amount) topTx = tx;
  }
  for (const tx of inPrev) {
    if (tx.type !== "expense") continue;
    prevCatMap.set(tx.category, (prevCatMap.get(tx.category) ?? 0) + tx.amount);
  }
  const categoryBreakdown = [...catMap.entries()].map(([category, v]) => ({
    category,
    amount: v.amount,
    percent: totalExpense > 0 ? v.amount / totalExpense * 100 : 0,
    count: v.count,
    avg: v.count > 0 ? v.amount / v.count : 0
  })).sort((a, b) => b.amount - a.amount);
  let fastestGrowingCategory = null;
  if (!isAll) {
    for (const item of categoryBreakdown) {
      const prevAmt = prevCatMap.get(item.category) ?? 0;
      const delta = item.amount - prevAmt;
      if (delta > 0 && (!fastestGrowingCategory || delta > fastestGrowingCategory.deltaAmount)) {
        fastestGrowingCategory = {
          category: item.category,
          current: item.amount,
          previous: prevAmt,
          deltaAmount: delta
        };
      }
    }
  }
  const accMap = /* @__PURE__ */ new Map();
  for (const tx of inPeriod) {
    if (tx.type === "transfer") continue;
    const prev = accMap.get(tx.account) ?? { income: 0, expense: 0, count: 0 };
    if (tx.type === "income") prev.income += tx.amount;
    else prev.expense += tx.amount;
    prev.count += 1;
    accMap.set(tx.account, prev);
  }
  const accountBreakdown = [...accMap.entries()].map(([account, v]) => ({
    account,
    income: v.income,
    expense: v.expense,
    balance: v.income - v.expense,
    count: v.count
  })).sort((a, b) => b.expense + b.income - (a.expense + a.income));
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
      avgDailyExpense
    },
    insights: {
      projectedMonthExpense,
      daysElapsed: elapsedDays,
      daysInMonth: daysInTargetMonth,
      topExpenseTitle: topTx?.title ?? "",
      topExpenseAmount: topTx?.amount ?? 0,
      topExpenseCategory: topTx?.category ?? "",
      fastestGrowingCategory,
      totalLiquidBalance
    },
    walletBalances,
    monthlySeries,
    dailySeries,
    categoryBreakdown,
    accountBreakdown
  };
}
async function startServer() {
  await db.init();
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  app.get("/api/health", async (_req, res) => {
    const snapshot = await db.getSnapshot();
    res.json({
      status: "ok",
      storage: db.getBackend(),
      mongoConfigured: db.isMongoConfigured(),
      counts: {
        transactions: snapshot.transactions.length,
        budgets: snapshot.budgets.length,
        goals: snapshot.goals.length,
        recurring: snapshot.recurring.length,
        debts: (snapshot.debts ?? []).length,
        shoppingList: (snapshot.shoppingList ?? []).length
      }
    });
  });
  app.get("/api/transactions", async (req, res) => {
    const all = await db.listTransactions();
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const type = typeof req.query.type === "string" ? req.query.type : "all";
    const category = typeof req.query.category === "string" ? req.query.category : "all";
    const account = typeof req.query.account === "string" ? req.query.account : "all";
    const month = typeof req.query.month === "string" ? req.query.month : "all";
    const from = typeof req.query.from === "string" && DATE_RE.test(req.query.from) ? req.query.from : "";
    const to = typeof req.query.to === "string" && DATE_RE.test(req.query.to) ? req.query.to : "";
    const sort = typeof req.query.sort === "string" ? req.query.sort : "date_desc";
    let items = all.filter((tx) => {
      if (type !== "all" && tx.type !== type) return false;
      if (category !== "all" && tx.category !== category) return false;
      if (account !== "all" && tx.account !== account) return false;
      if (month !== "all" && MONTH_RE.test(month) && !tx.date.startsWith(month)) return false;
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
        case "date_asc":
          return a.date.localeCompare(b.date);
        case "amount_desc":
          return b.amount - a.amount;
        case "amount_asc":
          return a.amount - b.amount;
        default:
          return b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date);
      }
    });
    const totalIncome = items.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const totalExpense = items.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    res.json({
      items,
      totals: {
        count: items.length,
        income: totalIncome,
        expense: totalExpense,
        net: totalIncome - totalExpense
      }
    });
  });
  app.post("/api/transactions", async (req, res) => {
    const parsed = transactionCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid transaction data", details: parsed.error.flatten() });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const tx = {
      id: makeId2("tx"),
      title: parsed.data.title,
      amount: Math.round(parsed.data.amount * 100) / 100,
      type: parsed.data.type,
      category: parsed.data.type === "transfer" ? "Transfer" : parsed.data.category,
      account: parsed.data.account,
      ...parsed.data.type === "transfer" && parsed.data.toAccount ? { toAccount: parsed.data.toAccount } : {},
      date: parsed.data.date,
      note: parsed.data.note,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    const created = await db.createTransaction(tx);
    res.status(201).json(created);
  });
  app.put("/api/transactions/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid transaction ID" });
      return;
    }
    const parsed = transactionUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid update payload", details: parsed.error.flatten() });
      return;
    }
    const patch = {
      ...parsed.data,
      ...typeof parsed.data.amount === "number" ? { amount: Math.round(parsed.data.amount * 100) / 100 } : {}
    };
    const updated = await db.updateTransaction(id, patch);
    if (!updated) {
      res.status(404).json({ error: "Transaction not found" });
      return;
    }
    res.json(updated);
  });
  app.delete("/api/transactions/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid transaction ID" });
      return;
    }
    const deleted = await db.deleteTransaction(id);
    if (!deleted) {
      res.status(404).json({ error: "Transaction not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/analytics", async (req, res) => {
    const rawMonth = typeof req.query.month === "string" ? req.query.month : getCurrentMonth();
    const month = rawMonth === "all" || MONTH_RE.test(rawMonth) ? rawMonth : getCurrentMonth();
    const rawRange = Number(req.query.months);
    const rangeMonths = rawRange === 12 ? 12 : 6;
    const [transactions, settings] = await Promise.all([
      db.listTransactions(),
      db.getSettings()
    ]);
    res.json(buildAnalytics(transactions, month, rangeMonths, settings.accounts));
  });
  app.get("/api/budgets", async (req, res) => {
    const rawMonth = typeof req.query.month === "string" ? req.query.month : getCurrentMonth();
    const month = MONTH_RE.test(rawMonth) ? rawMonth : getCurrentMonth();
    const [budgets, transactions] = await Promise.all([
      db.listBudgets(month),
      db.listTransactions()
    ]);
    const spentMap = /* @__PURE__ */ new Map();
    for (const tx of transactions) {
      if (tx.type === "expense" && tx.date.startsWith(month)) {
        spentMap.set(tx.category, (spentMap.get(tx.category) ?? 0) + tx.amount);
      }
    }
    const [y, m] = month.split("-").map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const now = /* @__PURE__ */ new Date();
    const daysRemaining = month === getCurrentMonth() ? Math.max(1, daysInMonth - now.getDate() + 1) : 1;
    const enriched = budgets.map((b) => {
      const spent = spentMap.get(b.category) ?? 0;
      const remaining = b.limit - spent;
      const percent = b.limit > 0 ? spent / b.limit * 100 : 0;
      const dailyAllowance = remaining > 0 ? remaining / daysRemaining : 0;
      return { ...b, spent, remaining, percent, dailyAllowance };
    });
    enriched.sort((a, b) => (b.percent ?? 0) - (a.percent ?? 0));
    res.json({ month, items: enriched, daysRemaining });
  });
  app.post("/api/budgets", async (req, res) => {
    const parsed = budgetUpsertSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid budget data", details: parsed.error.flatten() });
      return;
    }
    const saved = await db.upsertBudget({
      id: makeId2("bdg"),
      category: parsed.data.category,
      limit: Math.round(parsed.data.limit * 100) / 100,
      month: parsed.data.month
    });
    res.status(201).json(saved);
  });
  app.delete("/api/budgets/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid budget ID" });
      return;
    }
    const ok = await db.deleteBudget(id);
    if (!ok) {
      res.status(404).json({ error: "Budget not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/goals", async (_req, res) => {
    const items = await db.listGoals();
    res.json({ items });
  });
  app.post("/api/goals", async (req, res) => {
    const parsed = goalCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid goal data", details: parsed.error.flatten() });
      return;
    }
    const goal = {
      id: makeId2("gol"),
      title: parsed.data.title,
      targetAmount: Math.round(parsed.data.targetAmount * 100) / 100,
      savedAmount: Math.round(parsed.data.savedAmount * 100) / 100,
      deadline: parsed.data.deadline,
      category: parsed.data.category,
      note: parsed.data.note,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const created = await db.createGoal(goal);
    res.status(201).json(created);
  });
  app.patch("/api/goals/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid goal ID" });
      return;
    }
    const parsed = goalUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid goal update", details: parsed.error.flatten() });
      return;
    }
    const goals = await db.listGoals();
    const current = goals.find((g) => g.id === id);
    if (!current) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }
    const { contributeAmount, ...rest } = parsed.data;
    const nextSaved = typeof contributeAmount === "number" ? current.savedAmount + contributeAmount : typeof rest.savedAmount === "number" ? rest.savedAmount : current.savedAmount;
    const updated = await db.updateGoal(id, {
      ...rest,
      savedAmount: Math.round(nextSaved * 100) / 100
    });
    res.json(updated);
  });
  app.delete("/api/goals/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid goal ID" });
      return;
    }
    const ok = await db.deleteGoal(id);
    if (!ok) {
      res.status(404).json({ error: "Goal not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/recurring", async (_req, res) => {
    const items = await db.listRecurring();
    res.json({ items });
  });
  app.post("/api/recurring", async (req, res) => {
    const parsed = recurringCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid recurring bill data", details: parsed.error.flatten() });
      return;
    }
    const rule = {
      id: makeId2("rec"),
      title: parsed.data.title,
      amount: Math.round(parsed.data.amount * 100) / 100,
      type: parsed.data.type,
      category: parsed.data.category,
      account: parsed.data.account,
      frequency: parsed.data.frequency,
      nextDueDate: parsed.data.nextDueDate,
      active: parsed.data.active
    };
    const created = await db.createRecurring(rule);
    res.status(201).json(created);
  });
  app.patch("/api/recurring/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid recurring ID" });
      return;
    }
    const parsed = recurringUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid recurring update", details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateRecurring(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: "Recurring rule not found" });
      return;
    }
    res.json(updated);
  });
  app.post("/api/recurring/:id/record", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid recurring ID" });
      return;
    }
    const rule = await db.getRecurringById(id);
    if (!rule) {
      res.status(404).json({ error: "Recurring rule not found" });
      return;
    }
    const now = /* @__PURE__ */ new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const tx = {
      id: makeId2("tx"),
      title: rule.title,
      amount: rule.amount,
      type: rule.type,
      category: rule.category,
      account: rule.account,
      date: todayStr,
      note: "Recorded from recurring schedule",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };
    await db.createTransaction(tx);
    const updatedRule = await db.updateRecurring(rule.id, {
      lastRecordedAt: todayStr,
      nextDueDate: advanceDate(rule.nextDueDate, rule.frequency)
    });
    res.status(201).json({ transaction: tx, recurring: updatedRule });
  });
  app.delete("/api/recurring/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid recurring ID" });
      return;
    }
    const ok = await db.deleteRecurring(id);
    if (!ok) {
      res.status(404).json({ error: "Recurring rule not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/debts", async (_req, res) => {
    const items = await db.listDebts();
    const totalLent = items.filter((d) => d.direction === "lent").reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    const totalBorrowed = items.filter((d) => d.direction === "borrowed").reduce((s, d) => s + Math.max(0, d.amount - d.paidAmount), 0);
    res.json({ items, totals: { totalLent, totalBorrowed, net: totalLent - totalBorrowed } });
  });
  app.post("/api/debts", async (req, res) => {
    const parsed = debtCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid debt entry", details: parsed.error.flatten() });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const paid = Math.min(parsed.data.amount, parsed.data.paidAmount ?? 0);
    const entry = {
      id: makeId2("dbt"),
      person: parsed.data.person,
      direction: parsed.data.direction,
      amount: Math.round(parsed.data.amount * 100) / 100,
      paidAmount: Math.round(paid * 100) / 100,
      date: parsed.data.date,
      dueDate: parsed.data.dueDate || void 0,
      note: parsed.data.note,
      settled: paid >= parsed.data.amount,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    const created = await db.createDebt(entry);
    res.status(201).json(created);
  });
  app.post("/api/debts/:id/pay", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid debt ID" });
      return;
    }
    const parsed = debtPaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid repayment amount", details: parsed.error.flatten() });
      return;
    }
    const debts = await db.listDebts();
    const target = debts.find((d) => d.id === id);
    if (!target) {
      res.status(404).json({ error: "Debt record not found" });
      return;
    }
    const nextPaid = Math.min(target.amount, target.paidAmount + parsed.data.amount);
    const updated = await db.updateDebt(id, {
      paidAmount: Math.round(nextPaid * 100) / 100,
      settled: nextPaid >= target.amount
    });
    res.json(updated);
  });
  app.delete("/api/debts/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid debt ID" });
      return;
    }
    const ok = await db.deleteDebt(id);
    if (!ok) {
      res.status(404).json({ error: "Debt record not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/shopping", async (_req, res) => {
    const items = await db.listShoppingItems();
    const totalEstimated = items.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    const checkedEstimated = items.filter((i) => i.checked).reduce((s, i) => s + (i.estimatedPrice || 0), 0);
    res.json({ items, totals: { totalEstimated, checkedEstimated, count: items.length } });
  });
  app.post("/api/shopping", async (req, res) => {
    const parsed = shoppingCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid shopping item", details: parsed.error.flatten() });
      return;
    }
    const item = {
      id: makeId2("shp"),
      name: parsed.data.name,
      quantity: parsed.data.quantity,
      estimatedPrice: Math.round(parsed.data.estimatedPrice * 100) / 100,
      checked: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    res.status(201).json(await db.createShoppingItem(item));
  });
  app.patch("/api/shopping/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid shopping item ID" });
      return;
    }
    const parsed = shoppingUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid shopping update", details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateShoppingItem(id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    res.json(updated);
  });
  app.post("/api/shopping/checkout", async (req, res) => {
    const parsed = shoppingCheckoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid checkout data", details: parsed.error.flatten() });
      return;
    }
    const items = await db.listShoppingItems();
    const checkedNames = items.filter((i) => i.checked).map((i) => i.quantity ? `${i.name} (${i.quantity})` : i.name).slice(0, 12).join(", ");
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const tx = {
      id: makeId2("tx"),
      title: parsed.data.title,
      amount: Math.round(parsed.data.totalAmount * 100) / 100,
      type: "expense",
      category: parsed.data.category,
      account: parsed.data.account,
      date: parsed.data.date,
      note: checkedNames.slice(0, 480),
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await db.createTransaction(tx);
    const removed = await db.clearCheckedShoppingItems();
    res.status(201).json({ transaction: tx, removedCount: removed });
  });
  app.delete("/api/shopping/:id", async (req, res) => {
    const { id } = req.params;
    if (!isValidId(id)) {
      res.status(400).json({ error: "Invalid shopping item ID" });
      return;
    }
    const ok = await db.deleteShoppingItem(id);
    if (!ok) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    res.json({ ok: true, id });
  });
  app.get("/api/settings", async (_req, res) => {
    res.json(await db.getSettings());
  });
  app.put("/api/settings", async (req, res) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid settings data", details: parsed.error.flatten() });
      return;
    }
    const updated = await db.updateSettings(parsed.data);
    res.json(updated);
  });
  app.get("/api/export/csv", async (_req, res) => {
    const items = await db.listTransactions();
    const header = ["Date", "Title", "Type", "Category", "Account", "Amount", "Note"];
    const rows = items.map(
      (t) => [t.date, t.title, t.type, t.category, t.account, t.amount.toFixed(2), t.note].map(sanitizeCsvCell).join(",")
    );
    const csv = `\uFEFF${header.map(sanitizeCsvCell).join(",")}
${rows.join("\n")}`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="artho-expenses.csv"');
    res.send(csv);
  });
  app.get("/api/export/json", async (_req, res) => {
    const snapshot = await db.getSnapshot();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="artho-backup.json"');
    res.send(JSON.stringify(snapshot, null, 2));
  });
  app.post("/api/import/json", async (req, res) => {
    const parsed = importSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid backup file format", details: parsed.error.flatten() });
      return;
    }
    const importedTransactions = await applyValidatedSnapshot(parsed.data);
    res.json({ ok: true, importedTransactions });
  });
  app.get("/api/cloud-backup", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const meta = await db.getCloudBackupMeta(authUser.uid);
    res.json({ exists: Boolean(meta), meta });
  });
  app.post("/api/cloud-backup", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required" });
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
    "/api/cloud-backup/restore",
    requireFirebaseAuth,
    async (req, res) => {
      const authUser = req.authUser;
      if (!authUser) {
        res.status(401).json({ error: "Authentication required" });
        return;
      }
      const backup = await db.getCloudBackupSnapshot(authUser.uid);
      if (!backup) {
        res.status(404).json({ error: "No cloud backup found for this account" });
        return;
      }
      const parsed = importSnapshotSchema.safeParse(backup.snapshot);
      if (!parsed.success) {
        res.status(400).json({ error: "Stored cloud backup is invalid" });
        return;
      }
      const importedTransactions = await applyValidatedSnapshot(parsed.data);
      res.json({ ok: true, importedTransactions });
    }
  );
  app.delete("/api/cloud-backup", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    await db.deleteCloudBackup(authUser.uid);
    res.json({ ok: true });
  });
  app.post("/api/data/clear", async (_req, res) => {
    await db.clearRecords();
    res.json({ ok: true });
  });
  app.post("/api/data/seed", async (_req, res) => {
    await db.seedDemo();
    res.json({ ok: true });
  });
  app.get("/api/mirror/status", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const mongoConfigured = db.isMongoConfigured() && db.getBackend() === "mongodb";
    if (!mongoConfigured) {
      res.json({
        mongoConfigured: false,
        backend: db.getBackend(),
        synced: false,
        updatedAt: null,
        sizeBytes: 0,
        counts: null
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
      counts: meta?.counts ?? null
    });
  });
  app.post("/api/mirror/sync", requireFirebaseAuth, async (req, res) => {
    const authUser = req.authUser;
    if (!authUser) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (db.getBackend() !== "mongodb") {
      res.json({ configured: false, synced: false });
      return;
    }
    const parsed = importSnapshotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid snapshot payload" });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const safeSnapshot = {
      transactions: parsed.data.transactions.map((t) => ({
        id: t.id ?? makeId2("tx"),
        title: t.title,
        amount: Math.round(t.amount * 100) / 100,
        type: t.type,
        category: t.type === "transfer" ? "Transfer" : t.category,
        account: t.account,
        ...t.toAccount ? { toAccount: t.toAccount } : {},
        date: t.date,
        note: t.note ?? "",
        createdAt: t.createdAt ?? nowIso,
        updatedAt: t.updatedAt ?? nowIso
      })),
      budgets: (parsed.data.budgets ?? []).map((b) => ({
        id: b.id ?? makeId2("bdg"),
        category: b.category,
        limit: Math.round(b.limit * 100) / 100,
        month: b.month
      })),
      goals: (parsed.data.goals ?? []).map((g) => ({
        id: g.id ?? makeId2("gol"),
        title: g.title,
        targetAmount: Math.round(g.targetAmount * 100) / 100,
        savedAmount: Math.round((g.savedAmount ?? 0) * 100) / 100,
        deadline: g.deadline,
        category: g.category ?? "Savings",
        note: g.note ?? "",
        createdAt: g.createdAt ?? nowIso
      })),
      recurring: (parsed.data.recurring ?? []).map((r) => ({
        id: r.id ?? makeId2("rec"),
        title: r.title,
        amount: Math.round(r.amount * 100) / 100,
        type: r.type,
        category: r.category,
        account: r.account,
        frequency: r.frequency,
        nextDueDate: r.nextDueDate,
        active: r.active ?? true,
        ...r.lastRecordedAt ? { lastRecordedAt: r.lastRecordedAt } : {}
      })),
      debts: (parsed.data.debts ?? []).map((d) => {
        const paid = Math.min(d.amount, d.paidAmount ?? 0);
        return {
          id: d.id ?? makeId2("dbt"),
          person: d.person,
          direction: d.direction,
          amount: Math.round(d.amount * 100) / 100,
          paidAmount: Math.round(paid * 100) / 100,
          date: d.date,
          ...d.dueDate ? { dueDate: d.dueDate } : {},
          note: d.note ?? "",
          settled: d.settled ?? paid >= d.amount,
          createdAt: d.createdAt ?? nowIso,
          updatedAt: d.updatedAt ?? nowIso
        };
      }),
      shoppingList: (parsed.data.shoppingList ?? []).map((s) => ({
        id: s.id ?? makeId2("shp"),
        name: s.name,
        quantity: s.quantity ?? "",
        estimatedPrice: Math.round((s.estimatedPrice ?? 0) * 100) / 100,
        checked: s.checked ?? false,
        createdAt: s.createdAt ?? nowIso
      })),
      settings: {
        ...DEFAULT_SETTINGS,
        ...parsed.data.settings ?? {}
      }
    };
    const meta = await db.saveCloudBackup(
      authUser.uid,
      authUser.email ?? "",
      authUser.name ?? "",
      safeSnapshot
    );
    res.json({ configured: true, synced: true, updatedAt: meta.updatedAt });
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found" });
  });
  app.use((err, req, res, _next) => {
    const errorObj = err instanceof Error ? err : null;
    if (errorObj && (errorObj.name === "MongooseError" || errorObj.name === "MongoNetworkError" || errorObj.message.includes("buffering timed out"))) {
      console.warn("Database offline \u2014 returning fallback response");
      if (req.method === "GET") {
        res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
        return;
      }
      res.status(503).json({ error: "Service temporarily unavailable (database offline)" });
      return;
    }
    console.error("Server error:", err);
    res.status(500).json({ error: "An unexpected server error occurred" });
  });
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path3.resolve(process.cwd(), "dist");
    if (fs3.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path3.resolve(distDir, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Artho Expense Tracker server running on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
