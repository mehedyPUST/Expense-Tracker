import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '../../../../../server/db';
import { verifyFirebaseIdToken } from '../../../../../server/auth';
import { DEFAULT_SETTINGS } from '../../../../../server/seed';
import type { StoreSnapshot } from '../../../../types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const ID_RE = /^[a-zA-Z0-9_-]{3,64}$/;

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

const debtCreateSchema = z.object({
  person: z.string().trim().min(1).max(100),
  direction: z.enum(['lent', 'borrowed']),
  amount: z.number().finite().positive().max(1_000_000_000),
  paidAmount: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
  date: z.string().regex(DATE_RE),
  dueDate: z.string().regex(DATE_RE).optional().or(z.literal('')),
  note: z.string().trim().max(300).optional().default(''),
});

const shoppingCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.string().trim().max(40).optional().default(''),
  estimatedPrice: z.number().finite().min(0).max(10_000_000).optional().default(0),
});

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
    .array(budgetUpsertSchema.extend({ id: z.string().regex(ID_RE).optional() }))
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

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  let authUser;
  try {
    authUser = await verifyFirebaseIdToken(authHeader.slice(7).trim());
  } catch {
    return NextResponse.json({ error: 'Invalid or expired authentication token' }, { status: 401 });
  }

  await db.init();
  if (db.getBackend() !== 'mongodb') {
    return NextResponse.json({ configured: false, synced: false });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = importSnapshotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid snapshot payload' }, { status: 400 });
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

  try {
    const meta = await db.saveCloudBackup(
      authUser.uid,
      authUser.email ?? '',
      authUser.name ?? '',
      safeSnapshot
    );
    return NextResponse.json({ configured: true, synced: true, updatedAt: meta.updatedAt });
  } catch {
    return NextResponse.json({ error: 'Mirror sync failed' }, { status: 500 });
  }
}
