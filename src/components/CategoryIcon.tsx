import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Briefcase,
  Car,
  Gift,
  HeartHandshake,
  Home,
  Laptop,
  Plane,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  ShoppingBasket,
  Sparkles,
  Stethoscope,
  Users,
  Utensils,
  Wallet,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface CategoryStyle {
  icon: LucideIcon;
  bg: string;
  fg: string;
}

const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Food: { icon: Utensils, bg: 'bg-orange-50/70 dark:bg-orange-950/35', fg: 'text-orange-700/85 dark:text-orange-300/85' },
  Groceries: { icon: ShoppingBasket, bg: 'bg-emerald-50 dark:bg-emerald-950/45', fg: 'text-emerald-700 dark:text-emerald-300' },
  Rent: { icon: Home, bg: 'bg-indigo-50 dark:bg-indigo-950/45', fg: 'text-indigo-700 dark:text-indigo-300' },
  Transport: { icon: Car, bg: 'bg-sky-50 dark:bg-sky-950/45', fg: 'text-sky-700 dark:text-sky-300' },
  Utilities: { icon: Zap, bg: 'bg-amber-50 dark:bg-amber-950/45', fg: 'text-amber-700 dark:text-amber-300' },
  Health: { icon: Stethoscope, bg: 'bg-rose-50 dark:bg-rose-950/45', fg: 'text-rose-700 dark:text-rose-300' },
  Shopping: { icon: ShoppingBag, bg: 'bg-slate-100/90 dark:bg-slate-800/80', fg: 'text-slate-700 dark:text-slate-300' },
  Education: { icon: BookOpen, bg: 'bg-sky-50 dark:bg-sky-950/45', fg: 'text-sky-700 dark:text-sky-300' },
  Charity: { icon: HeartHandshake, bg: 'bg-teal-50 dark:bg-teal-950/45', fg: 'text-teal-700 dark:text-teal-300' },
  Family: { icon: Users, bg: 'bg-indigo-50 dark:bg-indigo-950/45', fg: 'text-indigo-700 dark:text-indigo-300' },
  Salary: { icon: Briefcase, bg: 'bg-emerald-50 dark:bg-emerald-950/45', fg: 'text-emerald-700 dark:text-emerald-300' },
  Freelance: { icon: Laptop, bg: 'bg-teal-50 dark:bg-teal-950/45', fg: 'text-teal-700 dark:text-teal-300' },
  Business: { icon: Banknote, bg: 'bg-teal-50 dark:bg-teal-950/45', fg: 'text-teal-700 dark:text-teal-300' },
  Gift: { icon: Gift, bg: 'bg-rose-50 dark:bg-rose-950/45', fg: 'text-rose-700 dark:text-rose-300' },
  Bonus: { icon: Sparkles, bg: 'bg-amber-50 dark:bg-amber-950/45', fg: 'text-amber-700 dark:text-amber-300' },
  Other: { icon: Wallet, bg: 'bg-slate-100 dark:bg-slate-800', fg: 'text-slate-600 dark:text-slate-300' },
  Savings: { icon: ShieldCheck, bg: 'bg-teal-50 dark:bg-teal-950/45', fg: 'text-teal-700 dark:text-teal-300' },
  Safety: { icon: ShieldCheck, bg: 'bg-emerald-50 dark:bg-emerald-950/45', fg: 'text-emerald-700 dark:text-emerald-300' },
  Tech: { icon: Laptop, bg: 'bg-sky-50 dark:bg-sky-950/45', fg: 'text-sky-700 dark:text-sky-300' },
  Travel: { icon: Plane, bg: 'bg-sky-50 dark:bg-sky-950/45', fg: 'text-sky-700 dark:text-sky-300' },
  Transfer: { icon: ArrowLeftRight, bg: 'bg-slate-100 dark:bg-slate-800', fg: 'text-teal-700 dark:text-teal-300' },
  'Transfer Charge': { icon: Receipt, bg: 'bg-amber-50 dark:bg-amber-950/45', fg: 'text-amber-700 dark:text-amber-300' },
};

const DEFAULT_STYLE: CategoryStyle = {
  icon: Wallet,
  bg: 'bg-slate-100 dark:bg-slate-800',
  fg: 'text-slate-600 dark:text-slate-300',
};

interface CategoryIconProps {
  category: string;
  size?: 'sm' | 'md';
}

export function CategoryIcon({ category, size = 'md' }: CategoryIconProps) {
  const style = CATEGORY_STYLES[category] ?? DEFAULT_STYLE;
  const Icon = style.icon;
  const boxClass = size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl';
  const iconClass = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <span
      className={`${boxClass} ${style.bg} ${style.fg} inline-flex items-center justify-center shrink-0 ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06]`}
      aria-hidden="true"
    >
      <Icon className={iconClass} />
    </span>
  );
}
