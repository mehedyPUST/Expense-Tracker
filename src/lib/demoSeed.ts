import type { AppSettings, StoreSnapshot } from '../types';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'bn',
  currency: 'BDT',
  theme: 'light',
  profileName: 'Wafir User',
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

export function makeId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonth(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthDay(now: Date, monthsBack: number, dayOfMonth: number): string {
  const target = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(dayOfMonth, maxDay);
  if (monthsBack === 0 && safeDay > now.getDate()) {
    return formatDate(new Date(target.getFullYear(), target.getMonth(), Math.max(1, now.getDate())));
  }
  return formatDate(new Date(target.getFullYear(), target.getMonth(), safeDay));
}

export function createDemoSeedSnapshot(
  currentSettings: AppSettings,
  now = new Date()
): StoreSnapshot {
  const currentMonth = formatMonth(now);
  const stamp = now.toISOString();

  const txSeeds: Array<{
    title: string;
    amount: number;
    type: 'expense' | 'income' | 'transfer';
    category: string;
    account: string;
    toAccount?: string;
    monthsBack: number;
    day: number;
    note: string;
  }> = [
    { title: 'মাসিক বেতন (Monthly Salary)', amount: 72000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 0, day: 1, note: 'সফটওয়্যার ইঞ্জিনিয়ারিং বেতন' },
    { title: 'ফ্রিল্যান্স ওয়েব প্রজেক্ট', amount: 24500, type: 'income', category: 'Freelance', account: 'Bank', monthsBack: 0, day: 12, note: 'ড্যাশবোর্ড মাইলস্টোন' },
    { title: 'ব্যাংক থেকে বিকাশে ট্রান্সফার', amount: 12000, type: 'transfer', category: 'Transfer', account: 'Bank', toAccount: 'bKash', monthsBack: 0, day: 5, note: 'মাসিক বিল পরিশোধ' },
    { title: 'বাসা ভাড়া ও সার্ভিস চার্জ', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 0, day: 3, note: 'ফ্ল্যাট ভাড়া' },
    { title: 'মাসিক বাজার (Shwapno)', amount: 6850, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 0, day: 4, note: 'চাল, ডাল, তেল ও শাকসবজি' },
    { title: 'বিদ্যুৎ ও গ্যাস বিল', amount: 2940, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 0, day: 6, note: 'মাসিক ইউটিলিটি' },
    { title: 'পরিবারের সাথে ডিনার', amount: 2650, type: 'expense', category: 'Food', account: 'Card', monthsBack: 0, day: 8, note: 'পারিবারিক ভোজ' },
    { title: 'অফিস যাতায়াত ও মেট্রো পাস', amount: 1850, type: 'expense', category: 'Transport', account: 'Nagad', monthsBack: 0, day: 10, note: 'র‍্যাপিড পাস' },
    { title: 'মাসিক বেতন (Monthly Salary)', amount: 72000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 1, day: 1, note: '' },
    { title: 'বাসা ভাড়া ও সার্ভিস চার্জ', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 1, day: 3, note: '' },
  ];

  return {
    transactions: txSeeds.map((seed) => ({
      id: makeId('tx'),
      title: seed.title,
      amount: seed.amount,
      type: seed.type,
      category: seed.category,
      account: seed.account,
      ...(seed.toAccount ? { toAccount: seed.toAccount } : {}),
      date: shiftMonthDay(now, seed.monthsBack, seed.day),
      note: seed.note,
      createdAt: stamp,
      updatedAt: stamp,
    })),
    budgets: [
      { id: makeId('bdg'), category: 'Food', limit: 6000, month: currentMonth },
      { id: makeId('bdg'), category: 'Groceries', limit: 11000, month: currentMonth },
      { id: makeId('bdg'), category: 'Utilities', limit: 5000, month: currentMonth },
    ],
    goals: [
      {
        id: makeId('gol'),
        title: 'ইমার্জেন্সি ফান্ড (6 মাস)',
        targetAmount: 300000,
        savedAmount: 185000,
        deadline: formatDate(new Date(now.getFullYear() + 1, 5, 30)),
        category: 'Safety',
        note: 'নিরাপদ রিজার্ভ',
        createdAt: stamp,
      },
    ],
    recurring: [
      {
        id: makeId('rec'),
        title: 'বাসা ভাড়া ও সার্ভিস চার্জ',
        amount: 18500,
        type: 'expense',
        category: 'Rent',
        account: 'Bank',
        frequency: 'monthly',
        nextDueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 1)),
        active: true,
      },
    ],
    debts: [
      {
        id: makeId('dbt'),
        person: 'রাকিব হাসান',
        direction: 'lent',
        amount: 10000,
        paidAmount: 4000,
        date: shiftMonthDay(now, 0, 8),
        dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 10)),
        note: 'কর্জ হাসানা',
        settled: false,
        createdAt: stamp,
        updatedAt: stamp,
      },
    ],
    shoppingList: [
      { id: makeId('shp'), name: 'মিনিকেট চাল', quantity: '5 কেজি', estimatedPrice: 400, checked: false, createdAt: stamp },
      { id: makeId('shp'), name: 'মসুর ডাল', quantity: '2 কেজি', estimatedPrice: 280, checked: false, createdAt: stamp },
    ],
    settings: { ...currentSettings },
  };
}
