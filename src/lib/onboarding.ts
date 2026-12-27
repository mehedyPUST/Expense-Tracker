import type { RecurringFrequency } from '../types';

export interface IncomeSourcePreset {
  key: string;
  labelBn: string;
  labelEn: string;
  hintBn: string;
  hintEn: string;
}

export const BASIC_ADDRESS_SUGGESTIONS = {
  bn: ['ঢাকা', 'চট্টগ্রাম', 'রাজশাহী', 'খুলনা', 'সিলেট', 'রংপুর', 'বরিশাল', 'ময়মনসিংহ'],
  en: ['Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Sylhet', 'Rangpur', 'Barishal', 'Mymensingh'],
} as const;

export const INCOME_SOURCE_PRESETS: IncomeSourcePreset[] = [
  {
    key: 'Salary',
    labelBn: 'বেতন (Salary)',
    labelEn: 'Salary',
    hintBn: 'মাসিক চাকরি বা ফিক্সড আয়',
    hintEn: 'Monthly job or fixed pay',
  },
  {
    key: 'Business',
    labelBn: 'ব্যবসা (Business)',
    labelEn: 'Business',
    hintBn: 'দোকান, ই-কমার্স বা উদ্যোগ',
    hintEn: 'Shop, commerce, or venture',
  },
  {
    key: 'Freelance',
    labelBn: 'ফ্রিল্যান্সিং',
    labelEn: 'Freelance',
    hintBn: 'প্রজেক্ট বা রিমোট কাজ',
    hintEn: 'Client projects or remote work',
  },
  {
    key: 'Tuition',
    labelBn: 'টিউশন / শিক্ষকতা',
    labelEn: 'Tuition / Teaching',
    hintBn: 'পড়ানো বা কোচিং',
    hintEn: 'Tutoring or coaching',
  },
  {
    key: 'Rental',
    labelBn: 'ভাড়া আয়',
    labelEn: 'Rental Income',
    hintBn: 'বাসা, দোকান বা সম্পত্তি ভাড়া',
    hintEn: 'House, shop, or property rent',
  },
  {
    key: 'Remittance',
    labelBn: 'রেমিট্যান্স',
    labelEn: 'Remittance',
    hintBn: 'বিদেশ থেকে পাঠানো অর্থ',
    hintEn: 'Funds received from abroad',
  },
  {
    key: 'Family Support',
    labelBn: 'পারিবারিক সহায়তা',
    labelEn: 'Family Support',
    hintBn: 'পরিবার থেকে পাওয়া হাতখরচ',
    hintEn: 'Allowance or family support',
  },
  {
    key: 'Agriculture',
    labelBn: 'কৃষি আয়',
    labelEn: 'Agriculture',
    hintBn: 'ফসল বা খামার থেকে আয়',
    hintEn: 'Farm or seasonal harvest',
  },
  {
    key: 'Investment',
    labelBn: 'বিনিয়োগ / লভ্যাংশ',
    labelEn: 'Investment / Dividend',
    hintBn: 'হালাল মুনাফা বা ডিভিডেন্ড',
    hintEn: 'Profits or dividends',
  },
  {
    key: 'Bonus',
    labelBn: 'বোনাস',
    labelEn: 'Bonus',
    hintBn: 'ঈদ বা বার্ষিক বোনাস',
    hintEn: 'Festival or annual bonus',
  },
  {
    key: 'Gift',
    labelBn: 'উপহার / হাদিয়া',
    labelEn: 'Gift',
    hintBn: 'উপহার বা অনিয়মিত প্রাপ্তি',
    hintEn: 'Occasional gifts',
  },
  {
    key: 'Other',
    labelBn: 'অন্যান্য',
    labelEn: 'Other',
    hintBn: 'অন্য কোনো সাধারণ উৎস',
    hintEn: 'Any other general source',
  },
];

export interface RecurringPreset {
  key: string;
  titleBn: string;
  titleEn: string;
  category: string;
  frequency: RecurringFrequency;
}

export const RECURRING_EXPENSE_PRESETS: RecurringPreset[] = [
  {
    key: 'rent',
    titleBn: 'বাসা ভাড়া',
    titleEn: 'House Rent',
    category: 'Rent',
    frequency: 'monthly',
  },
  {
    key: 'service_charge',
    titleBn: 'সার্ভিস চার্জ',
    titleEn: 'Service Charge',
    category: 'Rent',
    frequency: 'monthly',
  },
  {
    key: 'electricity',
    titleBn: 'বিদ্যুৎ বিল',
    titleEn: 'Electricity Bill',
    category: 'Utilities',
    frequency: 'monthly',
  },
  {
    key: 'gas',
    titleBn: 'গ্যাস বিল',
    titleEn: 'Gas Bill',
    category: 'Utilities',
    frequency: 'monthly',
  },
  {
    key: 'water',
    titleBn: 'পানির বিল',
    titleEn: 'Water Bill',
    category: 'Utilities',
    frequency: 'monthly',
  },
  {
    key: 'internet',
    titleBn: 'ওয়াইফাই / ইন্টারনেট বিল',
    titleEn: 'Wi-Fi / Internet Bill',
    category: 'Utilities',
    frequency: 'monthly',
  },
  {
    key: 'mobile',
    titleBn: 'মোবাইল রিচার্জ ও ডেটা',
    titleEn: 'Mobile & Data Plan',
    category: 'Utilities',
    frequency: 'monthly',
  },
  {
    key: 'family',
    titleBn: 'পরিবারের খরচ',
    titleEn: 'Family Support',
    category: 'Family',
    frequency: 'monthly',
  },
  {
    key: 'education',
    titleBn: 'স্কুল / টিউশন ফি',
    titleEn: 'School / Tuition Fee',
    category: 'Education',
    frequency: 'monthly',
  },
  {
    key: 'transport',
    titleBn: 'অফিস যাতায়াত পাস',
    titleEn: 'Transport Pass',
    category: 'Transport',
    frequency: 'monthly',
  },
  {
    key: 'maid',
    titleBn: 'সহায়তাকারীর বেতন',
    titleEn: 'Household Help',
    category: 'Family',
    frequency: 'monthly',
  },
  {
    key: 'subscription',
    titleBn: 'সাবস্ক্রিপশন',
    titleEn: 'Subscription',
    category: 'Utilities',
    frequency: 'monthly',
  },
];

export const ONBOARDING_STORAGE_KEY_PREFIX = 'wafir_onboarding_done_';
export const PROFILE_META_KEY_PREFIX = 'wafir_profile_meta_';

export interface LocalProfileMeta {
  basicAddress?: string;
  onboardingCompleted?: boolean;
}

export function readLocalProfileMeta(uid: string | undefined | null): LocalProfileMeta {
  if (!uid || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${PROFILE_META_KEY_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalProfileMeta;
      return {
        ...(typeof parsed.basicAddress === 'string'
          ? { basicAddress: parsed.basicAddress.trim().slice(0, 160) }
          : {}),
        ...(typeof parsed.onboardingCompleted === 'boolean'
          ? { onboardingCompleted: parsed.onboardingCompleted }
          : {}),
      };
    }
    const legacyDone = window.localStorage.getItem(`${ONBOARDING_STORAGE_KEY_PREFIX}${uid}`) === 'true';
    return legacyDone ? { onboardingCompleted: true } : {};
  } catch {
    return {};
  }
}

export function writeLocalProfileMeta(
  uid: string | undefined | null,
  patch: LocalProfileMeta
): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const current = readLocalProfileMeta(uid);
    const next: LocalProfileMeta = {
      ...current,
      ...(typeof patch.basicAddress === 'string'
        ? { basicAddress: patch.basicAddress.trim().slice(0, 160) }
        : {}),
      ...(typeof patch.onboardingCompleted === 'boolean'
        ? { onboardingCompleted: patch.onboardingCompleted }
        : {}),
    };
    window.localStorage.setItem(`${PROFILE_META_KEY_PREFIX}${uid}`, JSON.stringify(next));
    if (next.onboardingCompleted) {
      window.localStorage.setItem(`${ONBOARDING_STORAGE_KEY_PREFIX}${uid}`, 'true');
    }
  } catch {
    // ignore storage failures
  }
}

export function readLocalOnboardingDone(uid: string | undefined | null): boolean {
  return Boolean(readLocalProfileMeta(uid).onboardingCompleted);
}

export function writeLocalOnboardingDone(uid: string | undefined | null): void {
  writeLocalProfileMeta(uid, { onboardingCompleted: true });
}

export function getDefaultNextMonthFirstDate(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
}

export function computeMonthlyEquivalent(
  amount: number,
  frequency: RecurringFrequency
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (frequency === 'weekly') return amount * 4.333;
  if (frequency === 'yearly') return amount / 12;
  return amount;
}
