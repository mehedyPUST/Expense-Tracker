import type { AppSettings, TransactionType } from '../types';
import { loadCategoryRules, matchCategoryRule, type CategoryRule } from './categoryRules';
import { banglaToEnglishDigits } from './digits';
import { getTodayDate } from './format';

export interface ParsedQuickEntry {
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  account: string;
  toAccount?: string;
  date: string;
  note: string;
}

const normalizeDigits = banglaToEnglishDigits;

const ACCOUNT_KEYWORDS: Array<{ account: string; patterns: string[] }> = [
  { account: 'bKash', patterns: ['bkash', 'বিকাশ', 'বিকাশে'] },
  { account: 'Nagad', patterns: ['nagad', 'নগদ ওয়ালেট', 'নগদে'] },
  { account: 'Card', patterns: ['card', 'debit', 'কার্ড', 'কার্ডে'] },
  { account: 'Bank', patterns: ['bank', 'ব্যাংক', 'ব্যাংকে'] },
  { account: 'Cash', patterns: ['cash', 'নগদ', 'ক্যাশ', 'ক্যাশে'] },
];

const INCOME_KEYWORDS = [
  'salary',
  'বেতন',
  'freelance',
  'ফ্রিল্যান্স',
  'ফ্রিল্যান্সিং',
  'bonus',
  'বোনাস',
  'income',
  'আয়',
  'প্রজেক্ট',
  'client',
  'ক্লায়েন্ট',
  'বিক্রি',
  'ব্যবসা আয়',
  'gift received',
  'উপহার পেলাম',
];

const CATEGORY_KEYWORDS: Array<{ category: string; type: 'expense' | 'income'; patterns: string[] }> = [
  // Income
  { category: 'Salary', type: 'income', patterns: ['salary', 'বেতন', 'মাসিক বেতন', 'পেমেন্ট পেলাম'] },
  { category: 'Freelance', type: 'income', patterns: ['freelance', 'ফ্রিল্যান্স', 'ফ্রিল্যান্সিং', 'upwork', 'fiverr', 'client', 'ক্লায়েন্ট', 'প্রজেক্ট'] },
  { category: 'Bonus', type: 'income', patterns: ['bonus', 'বোনাস', 'ঈদ বোনাস'] },
  { category: 'Business', type: 'income', patterns: ['business', 'ব্যবসা', 'বিক্রি', 'sales', 'দোকান'] },
  { category: 'Gift', type: 'income', patterns: ['gift', 'উপহার', 'ঈদি'] },
  // Expenses
  { category: 'Groceries', type: 'expense', patterns: ['বাজার', 'কাঁচাবাজার', 'গ্রোসারি', 'grocery', 'groceries', 'চাল', 'ডাল', 'ডিম', 'মাছ', 'মাংস', 'সবজি', 'তেল', 'দুধ', 'স্বপ্ন', 'shwapno', 'chaldal', 'চালডাল'] },
  { category: 'Food', type: 'expense', patterns: ['খাবার', 'দুপুরের খাবার', 'রাতের খাবার', 'নাস্তা', 'চা', 'কফি', 'রেস্টুরেন্ট', 'lunch', 'dinner', 'breakfast', 'coffee', 'tea', 'snack', 'food', 'burger', 'pizza', 'biryani', 'বিরিয়ানি', 'ক্যাফে'] },
  { category: 'Transport', type: 'expense', patterns: ['রিকশা', 'rickshaw', 'বাস', 'bus', 'মেট্রো', 'metro', 'উবার', 'uber', 'পাঠাও', 'pathao', 'cng', 'সিএনজি', 'যাতায়াত', 'ভাড়া গাড়ি', 'fuel', 'তেল খরচ', 'পেট্রোল', 'অকটেন'] },
  { category: 'Rent', type: 'expense', patterns: ['বাসা ভাড়া', 'বাড়ি ভাড়া', 'রেন্ট', 'rent', 'হোস্টেল', 'মেস'] },
  { category: 'Utilities', type: 'expense', patterns: ['বিদ্যুৎ', 'গ্যাস', 'পানি', 'ইন্টারনেট', 'ওয়াইফাই', 'wifi', 'রিচার্জ', 'মোবাইল বিল', 'recharge', 'bill', 'বিল', 'electricity', 'gas', 'water', 'internet'] },
  { category: 'Health', type: 'expense', patterns: ['ওষুধ', 'ডাক্তার', 'হাসপাতাল', 'টেস্ট', 'চিকিৎসা', 'medicine', 'doctor', 'pharmacy', 'hospital', 'health'] },
  { category: 'Education', type: 'expense', patterns: ['বই', 'কোর্স', 'টিউশন', 'ফি', 'কলেজ', 'বিশ্ববিদ্যালয়', 'স্কুল', 'book', 'course', 'tuition', 'education', 'exam'] },
  { category: 'Charity', type: 'expense', patterns: ['সদকা', 'দান', 'যাকাত', 'চাঁদা', 'মসজিদ', 'মাদ্রাসা', 'charity', 'sadaqah', 'zakat', 'donate', 'donation'] },
  { category: 'Family', type: 'expense', patterns: ['আম্মু', 'আব্বু', 'মা', 'বাবা', 'পরিবার', 'বাসায় পাঠালাম', 'family', 'home', 'উপহার দিলাম'] },
  { category: 'Shopping', type: 'expense', patterns: ['জামা', 'শার্ট', 'জুতা', 'পাঞ্জাবি', 'কাপড়', 'কেনাকাটা', 'shopping', 'clothes', 'shoes', 'daraz', 'দারাজ', 'গ্যাজেট'] },
];

export function parseQuickEntry(
  rawInput: string,
  settings: AppSettings,
  learnedRules?: CategoryRule[]
): ParsedQuickEntry | null {
  const raw = rawInput.trim();
  if (!raw) return null;

  const normalized = normalizeDigits(raw);
  const lower = normalized.toLowerCase();

  // Extract amount (supports 500, 1,200, 120.50, 1.5k, 2k)
  const amountMatch = normalized.match(/(?:৳|\$|€|£|₹|tk|bdt)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k)?/i);
  if (!amountMatch) return null;

  const baseNum = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(baseNum) || baseNum <= 0) return null;
  const amount = Math.round((amountMatch[2] ? baseNum * 1000 : baseNum) * 100) / 100;

  // Detect accounts present in text (prefer longest matching token per account so "বিকাশে" beats "বিকাশ")
  const matchedAccounts: Array<{ account: string; index: number; token: string }> = [];
  for (const entry of ACCOUNT_KEYWORDS) {
    if (!settings.accounts.includes(entry.account)) continue;
    const sortedPatterns = [...entry.patterns].sort((a, b) => b.length - a.length);
    for (const pattern of sortedPatterns) {
      const idx = lower.indexOf(pattern.toLowerCase());
      if (idx !== -1 && !matchedAccounts.some((m) => m.account === entry.account)) {
        matchedAccounts.push({ account: entry.account, index: idx, token: pattern });
        break;
      }
    }
  }
  matchedAccounts.sort((a, b) => a.index - b.index);

  const isTransfer =
    matchedAccounts.length >= 2 &&
    /(?:to|থেকে|ট্রান্সফার|transfer|পাঠালাম|->|→)/i.test(lower);

  const isIncome = !isTransfer && INCOME_KEYWORDS.some((kw) => lower.includes(kw.toLowerCase()));
  const type: TransactionType = isTransfer ? 'transfer' : isIncome ? 'income' : 'expense';

  const account = matchedAccounts[0]?.account ?? settings.accounts[0] ?? 'Cash';
  const toAccount = isTransfer ? matchedAccounts[1]?.account : undefined;

  // Detect category
  let category =
    type === 'transfer'
      ? 'Transfer'
      : type === 'income'
        ? settings.incomeCategories[0] ?? 'Salary'
        : settings.expenseCategories[0] ?? 'Food';

  if (type !== 'transfer') {
    const pool = type === 'income' ? settings.incomeCategories : settings.expenseCategories;
    const activeRules = learnedRules ?? loadCategoryRules();
    const learnedMatch = matchCategoryRule(normalized, type, activeRules, pool);
    if (learnedMatch) {
      category = learnedMatch.category;
    } else {
      for (const rule of CATEGORY_KEYWORDS) {
        if (rule.type !== type) continue;
        if (!pool.includes(rule.category)) continue;
        if (rule.patterns.some((p) => lower.includes(p.toLowerCase()))) {
          category = rule.category;
          break;
        }
      }
    }
  }

  // Clean title by removing matched wallet tokens, amount, and filler words (Unicode-safe)
  let title = normalized.replace(amountMatch[0], ' ');

  for (const m of matchedAccounts) {
    const escaped = m.token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    title = title.replace(new RegExp(escaped, 'gi'), ' ');
  }

  const FILLER_TOKENS = new Set([
    'tk', 'bdt', 'taka', 'on', 'via', 'by', 'with', 'in', 'from', 'to', 'transfer',
    'টাকা', 'টাকায়', 'দিয়ে', 'থেকে', 'করে', 'ইন', 'ট্রান্সফার', 'পাঠালাম', 'ে', 'য়',
  ]);
  title = title
    .split(/\s+/)
    .map((w) => w.replace(/^[\s\-:,।→]+|[\s\-:,।→]+$/g, ''))
    .filter((w) => w && !FILLER_TOKENS.has(w.toLowerCase()))
    .join(' ')
    .trim();

  if (!title) {
    if (type === 'transfer') {
      title = settings.language === 'bn' ? 'ওয়ালেট ট্রান্সফার' : 'Wallet Transfer';
    } else {
      title = category;
    }
  }

  return {
    title,
    amount,
    type,
    category,
    account,
    ...(toAccount ? { toAccount } : {}),
    date: getTodayDate(),
    note: '',
  };
}
