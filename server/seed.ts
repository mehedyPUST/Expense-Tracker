import crypto from 'node:crypto';
import type { AppSettings, StoreSnapshot } from '../src/types';

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'bn',
  currency: 'BDT',
  theme: 'light',
  profileName: 'তানভীর আহমেদ',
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

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatMonth(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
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

export function createSeedSnapshot(now = new Date()): StoreSnapshot {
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
    // Current month income
    { title: 'মাসিক বেতন (Monthly Salary)', amount: 72000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 0, day: 1, note: 'সফটওয়্যার ইঞ্জিনিয়ারিং বেতন' },
    { title: 'ফ্রিল্যান্স ওয়েব প্রজেক্ট', amount: 24500, type: 'income', category: 'Freelance', account: 'Bank', monthsBack: 0, day: 12, note: 'ই-কমার্স ড্যাশবোর্ড মাইলস্টোন' },
    { title: 'টিউশনি ও মেন্টরিং ফি', amount: 3200, type: 'income', category: 'Other', account: 'bKash', monthsBack: 0, day: 19, note: 'প্রোগ্রামিং সেশন' },
    { title: 'ব্যাংক থেকে বিকাশে ট্রান্সফার', amount: 12000, type: 'transfer', category: 'Transfer', account: 'Bank', toAccount: 'bKash', monthsBack: 0, day: 5, note: 'মাসিক বিল পরিশোধের জন্য' },
    { title: 'এটিএম থেকে ক্যাশ উত্তোলন', amount: 5000, type: 'transfer', category: 'Transfer', account: 'Bank', toAccount: 'Cash', monthsBack: 0, day: 13, note: 'দৈনন্দিন খরচ ও বাজার' },

    // Current month expenses
    { title: 'বাসা ভাড়া ও সার্ভিস চার্জ', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 0, day: 3, note: 'ধানমন্ডি ফ্ল্যাট ভাড়া' },
    { title: 'মাসিক বাজার (Shwapno)', amount: 6850, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 0, day: 4, note: 'চাল, ডাল, তেল ও শাকসবজি' },
    { title: 'বিদ্যুৎ ও গ্যাস বিল', amount: 2940, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 0, day: 6, note: 'ডেসকো প্রিপেইড ও তিতাস' },
    { title: 'ইন্টারনেট ব্রডব্যান্ড বিল', amount: 1200, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 0, day: 7, note: 'ফাইবার ৩০ এমবিপিএস' },
    { title: 'পরিবারের সাথে ডিনার', amount: 2650, type: 'expense', category: 'Food', account: 'Card', monthsBack: 0, day: 8, note: 'সাপ্তাহিক পারিবারিক ভোজ' },
    { title: 'অফিস যাতায়াত ও মেট্রো পাস', amount: 1850, type: 'expense', category: 'Transport', account: 'Nagad', monthsBack: 0, day: 10, note: 'র‍্যাপিড পাস ও রিকশা' },
    { title: 'অনলাইন কোর্স ও বই', amount: 3400, type: 'expense', category: 'Education', account: 'Card', monthsBack: 0, day: 11, note: 'সিস্টেম ডিজাইন হ্যান্ডবুক' },
    { title: 'ফার্মেসি ও চেকআপ', amount: 1620, type: 'expense', category: 'Health', account: 'bKash', monthsBack: 0, day: 14, note: 'ভিটামিন ও রুটিন টেস্ট' },
    { title: 'কাঁচাবাজার ও ফলমূল', amount: 2480, type: 'expense', category: 'Groceries', account: 'Cash', monthsBack: 0, day: 16, note: 'মাছ, মাংস ও মৌসুমি ফল' },
    { title: 'বাবা-মায়ের জন্য উপহার', amount: 5500, type: 'expense', category: 'Family', account: 'Nagad', monthsBack: 0, day: 17, note: 'মাসিক সহায়তা' },
    { title: 'ক্যাফে ও লাঞ্চ', amount: 980, type: 'expense', category: 'Food', account: 'bKash', monthsBack: 0, day: 20, note: 'টিম মিটিং কফি ও স্যান্ডউইচ' },
    { title: 'উইন্টার জ্যাকেট কেনাকাটা', amount: 4200, type: 'expense', category: 'Shopping', account: 'Card', monthsBack: 0, day: 21, note: 'মৌসুমি পোশাক' },
    { title: 'মাসিক দান ও সদকা', amount: 1500, type: 'expense', category: 'Charity', account: 'bKash', monthsBack: 0, day: 23, note: 'মসজিদ ও অসহায় সহায়তা' },

    // Last month (monthsBack: 1)
    { title: 'মাসিক বেতন (Monthly Salary)', amount: 72000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 1, day: 1, note: 'সফটওয়্যার ইঞ্জিনিয়ারিং বেতন' },
    { title: 'ফ্রিল্যান্স কনসাল্টিং', amount: 16000, type: 'income', category: 'Freelance', account: 'Bank', monthsBack: 1, day: 15, note: 'এপিআই আর্কিটেকচার রিভিউ' },
    { title: 'বাসা ভাড়া ও সার্ভিস চার্জ', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 1, day: 3, note: 'ফ্ল্যাট ভাড়া' },
    { title: 'মাসিক বাজার', amount: 8400, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 1, day: 5, note: 'সুপারশপ ও কাঁচাবাজার' },
    { title: 'বিদ্যুৎ, গ্যাস ও ইন্টারনেট', amount: 4380, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 1, day: 8, note: 'সব ইউটিলিটি বিল' },
    { title: 'রেস্তোরাঁ ও ফুড ডেলিভারি', amount: 4650, type: 'expense', category: 'Food', account: 'bKash', monthsBack: 1, day: 14, note: 'বন্ধুদের আড্ডা ও ডিনার' },
    { title: 'যাতায়াত ও রাইড শেয়ার', amount: 2790, type: 'expense', category: 'Transport', account: 'Nagad', monthsBack: 1, day: 18, note: 'অফিস ও জরুরি ভ্রমণ' },
    { title: 'পরিবার সহায়তা', amount: 6000, type: 'expense', category: 'Family', account: 'Nagad', monthsBack: 1, day: 20, note: 'বাড়িতে পাঠানো' },
    { title: 'ডাক্তার ও ওষুধ', amount: 2800, type: 'expense', category: 'Health', account: 'Cash', monthsBack: 1, day: 22, note: 'ডেন্টাল চেকআপ' },
    { title: 'ইলেকট্রনিক এক্সেসরিজ', amount: 5400, type: 'expense', category: 'Shopping', account: 'Card', monthsBack: 1, day: 25, note: 'ওয়্যারলেস মাউস ও হাব' },

    // 2 months ago
    { title: 'মাসিক বেতন', amount: 70000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 2, day: 1, note: '' },
    { title: 'ফ্রিল্যান্স ডিজাইন', amount: 14000, type: 'income', category: 'Freelance', account: 'bKash', monthsBack: 2, day: 18, note: '' },
    { title: 'বাসা ভাড়া', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 2, day: 3, note: '' },
    { title: 'মাসিক বাজার', amount: 9100, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 2, day: 9, note: '' },
    { title: 'খাবার ও ক্যাফে', amount: 4200, type: 'expense', category: 'Food', account: 'bKash', monthsBack: 2, day: 14, note: '' },
    { title: 'ইউটিলিটি বিল', amount: 4100, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 2, day: 11, note: '' },
    { title: 'যাতায়াত', amount: 3100, type: 'expense', category: 'Transport', account: 'Cash', monthsBack: 2, day: 20, note: '' },
    { title: 'পরিবার ও উপহার', amount: 6500, type: 'expense', category: 'Family', account: 'Nagad', monthsBack: 2, day: 22, note: '' },

    // 3 months ago
    { title: 'মাসিক বেতন', amount: 70000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 3, day: 1, note: '' },
    { title: 'বাসা ভাড়া', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 3, day: 3, note: '' },
    { title: 'মাসিক বাজার', amount: 7900, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 3, day: 8, note: '' },
    { title: 'খাবার ও ডেলিভারি', amount: 3900, type: 'expense', category: 'Food', account: 'bKash', monthsBack: 3, day: 15, note: '' },
    { title: 'ইউটিলিটি বিল', amount: 4550, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 3, day: 12, note: '' },
    { title: 'যাতায়াত', amount: 2650, type: 'expense', category: 'Transport', account: 'Cash', monthsBack: 3, day: 19, note: '' },
    { title: 'কেনাকাটা', amount: 6800, type: 'expense', category: 'Shopping', account: 'Card', monthsBack: 3, day: 24, note: '' },

    // 4 months ago
    { title: 'মাসিক বেতন', amount: 70000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 4, day: 1, note: '' },
    { title: 'ফেস্টিভাল বোনাস', amount: 28000, type: 'income', category: 'Bonus', account: 'Bank', monthsBack: 4, day: 10, note: '' },
    { title: 'বাসা ভাড়া', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 4, day: 3, note: '' },
    { title: 'বাজার ও উৎসব খরচ', amount: 12800, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 4, day: 11, note: '' },
    { title: 'পরিবার ও উপহার', amount: 14500, type: 'expense', category: 'Family', account: 'Nagad', monthsBack: 4, day: 14, note: '' },
    { title: 'ভ্রমণ ও যাতায়াত', amount: 5600, type: 'expense', category: 'Transport', account: 'bKash', monthsBack: 4, day: 21, note: '' },
    { title: 'ইউটিলিটি বিল', amount: 4200, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 4, day: 9, note: '' },

    // 5 months ago
    { title: 'মাসিক বেতন', amount: 68000, type: 'income', category: 'Salary', account: 'Bank', monthsBack: 5, day: 1, note: '' },
    { title: 'ফ্রিল্যান্সিং', amount: 11500, type: 'income', category: 'Freelance', account: 'bKash', monthsBack: 5, day: 20, note: '' },
    { title: 'বাসা ভাড়া', amount: 18500, type: 'expense', category: 'Rent', account: 'Bank', monthsBack: 5, day: 3, note: '' },
    { title: 'মাসিক বাজার', amount: 8200, type: 'expense', category: 'Groceries', account: 'Card', monthsBack: 5, day: 7, note: '' },
    { title: 'খাবার', amount: 3450, type: 'expense', category: 'Food', account: 'bKash', monthsBack: 5, day: 13, note: '' },
    { title: 'ইউটিলিটি', amount: 3980, type: 'expense', category: 'Utilities', account: 'bKash', monthsBack: 5, day: 10, note: '' },
    { title: 'শিক্ষা ও কোর্স', amount: 4800, type: 'expense', category: 'Education', account: 'Card', monthsBack: 5, day: 18, note: '' },
  ];

  const transactions = txSeeds.map((seed) => {
    const date = shiftMonthDay(now, seed.monthsBack, seed.day);
    return {
      id: makeId('tx'),
      title: seed.title,
      amount: seed.amount,
      type: seed.type,
      category: seed.category,
      account: seed.account,
      ...(seed.toAccount ? { toAccount: seed.toAccount } : {}),
      date,
      note: seed.note,
      createdAt: stamp,
      updatedAt: stamp,
    };
  });

  const budgets = [
    { id: makeId('bdg'), category: 'Food', limit: 6000, month: currentMonth },
    { id: makeId('bdg'), category: 'Groceries', limit: 11000, month: currentMonth },
    { id: makeId('bdg'), category: 'Utilities', limit: 5000, month: currentMonth },
    { id: makeId('bdg'), category: 'Shopping', limit: 5000, month: currentMonth },
    { id: makeId('bdg'), category: 'Transport', limit: 3500, month: currentMonth },
    { id: makeId('bdg'), category: 'Charity', limit: 2500, month: currentMonth },
  ];

  const goals = [
    {
      id: makeId('gol'),
      title: 'ইমার্জেন্সি ফান্ড (৬ মাস)',
      targetAmount: 300000,
      savedAmount: 185000,
      deadline: formatDate(new Date(now.getFullYear() + 1, 5, 30)),
      category: 'Safety',
      note: 'অপ্রত্যাশিত পরিস্থিতির জন্য নিরাপদ রিজার্ভ',
      createdAt: stamp,
    },
    {
      id: makeId('gol'),
      title: 'নতুন ম্যাকবুক / ওয়ার্কস্টেশন',
      targetAmount: 165000,
      savedAmount: 98000,
      deadline: formatDate(new Date(now.getFullYear() + 1, 2, 15)),
      category: 'Tech',
      note: 'ডেভেলপমেন্ট কাজের আপগ্রেড',
      createdAt: stamp,
    },
    {
      id: makeId('gol'),
      title: 'কক্সবাজার ও সিলেট ভ্রমণ',
      targetAmount: 60000,
      savedAmount: 42500,
      deadline: formatDate(new Date(now.getFullYear() + 1, 1, 20)),
      category: 'Travel',
      note: 'পরিবারের সাথে শীতকালীন ট্যুর',
      createdAt: stamp,
    },
  ];

  const nextMonthStart = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const nextMonthFive = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 5));
  const nextMonthSeven = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 7));
  const nextMonthTwelve = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 12));

  const recurring = [
    {
      id: makeId('rec'),
      title: 'মাসিক বেতন (Monthly Salary)',
      amount: 72000,
      type: 'income' as const,
      category: 'Salary',
      account: 'Bank',
      frequency: 'monthly' as const,
      nextDueDate: nextMonthStart,
      active: true,
    },
    {
      id: makeId('rec'),
      title: 'বাসা ভাড়া ও সার্ভিস চার্জ',
      amount: 18500,
      type: 'expense' as const,
      category: 'Rent',
      account: 'Bank',
      frequency: 'monthly' as const,
      nextDueDate: nextMonthStart,
      active: true,
    },
    {
      id: makeId('rec'),
      title: 'ইন্টারনেট ব্রডব্যান্ড বিল',
      amount: 1200,
      type: 'expense' as const,
      category: 'Utilities',
      account: 'bKash',
      frequency: 'monthly' as const,
      nextDueDate: nextMonthSeven,
      active: true,
    },
    {
      id: makeId('rec'),
      title: 'বিদ্যুৎ ও গ্যাস বিল (আনুমানিক)',
      amount: 3000,
      type: 'expense' as const,
      category: 'Utilities',
      account: 'bKash',
      frequency: 'monthly' as const,
      nextDueDate: nextMonthFive,
      active: true,
    },
    {
      id: makeId('rec'),
      title: 'মোবাইল রিচার্জ ও ডাটা প্যাক',
      amount: 600,
      type: 'expense' as const,
      category: 'Utilities',
      account: 'bKash',
      frequency: 'monthly' as const,
      nextDueDate: nextMonthTwelve,
      active: true,
    },
  ];

  const debts = [
    {
      id: makeId('dbt'),
      person: 'রাকিব হাসান',
      direction: 'lent' as const,
      amount: 10000,
      paidAmount: 4000,
      date: shiftMonthDay(now, 0, 8),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 10)),
      note: 'কর্জ হাসানা (সুদমুক্ত ধার)',
      settled: false,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId('dbt'),
      person: 'সাকিবুল ইসলাম',
      direction: 'lent' as const,
      amount: 3500,
      paidAmount: 0,
      date: shiftMonthDay(now, 0, 18),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 2)),
      note: 'ট্যুরের খরচের অংশ',
      settled: false,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: makeId('dbt'),
      person: 'মাহমুদ ভাই',
      direction: 'borrowed' as const,
      amount: 5000,
      paidAmount: 2000,
      date: shiftMonthDay(now, 1, 21),
      dueDate: formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 5)),
      note: 'জরুরি প্রয়োজনে নেওয়া (সুদমুক্ত)',
      settled: false,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];

  const shoppingList = [
    { id: makeId('shp'), name: 'মিনিকেট চাল', quantity: '৫ কেজি', estimatedPrice: 400, checked: true, createdAt: stamp },
    { id: makeId('shp'), name: 'মসুর ডাল', quantity: '২ কেজি', estimatedPrice: 280, checked: false, createdAt: stamp },
    { id: makeId('shp'), name: 'সয়াবিন / সরিষার তেল', quantity: '২ লিটার', estimatedPrice: 380, checked: false, createdAt: stamp },
    { id: makeId('shp'), name: 'ডিম', quantity: '১ ডজন', estimatedPrice: 165, checked: false, createdAt: stamp },
    { id: makeId('shp'), name: 'শাকসবজি ও পেঁয়াজ', quantity: 'মিশ্র', estimatedPrice: 320, checked: false, createdAt: stamp },
  ];

  return {
    transactions,
    budgets,
    goals,
    recurring,
    debts,
    shoppingList,
    settings: { ...DEFAULT_SETTINGS },
  };
}
