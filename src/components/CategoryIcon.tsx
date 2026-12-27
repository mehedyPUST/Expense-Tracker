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
  Food: { icon: Utensils, bg: 'bg-orange-50 dark:bg-orange-950/50', fg: 'text-orange-600 dark:text-orange-400' },
  Groceries: { icon: ShoppingBasket, bg: 'bg-emerald-50 dark:bg-emerald-950/50', fg: 'text-emerald-600 dark:text-emerald-400' },
  Rent: { icon: Home, bg: 'bg-indigo-50 dark:bg-indigo-950/50', fg: 'text-indigo-600 dark:text-indigo-400' },
  Transport: { icon: Car, bg: 'bg-sky-50 dark:bg-sky-950/50', fg: 'text-sky-600 dark:text-sky-400' },
  Utilities: { icon: Zap, bg: 'bg-amber-50 dark:bg-amber-950/50', fg: 'text-amber-600 dark:text-amber-400' },
  Health: { icon: Stethoscope, bg: 'bg-rose-50 dark:bg-rose-950/50', fg: 'text-rose-600 dark:text-rose-400' },
  Shopping: { icon: ShoppingBag, bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/50', fg: 'text-fuchsia-600 dark:text-fuchsia-400' },
  Education: { icon: BookOpen, bg: 'bg-blue-50 dark:bg-blue-950/50', fg: 'text-blue-600 dark:text-blue-400' },
  Charity: { icon: HeartHandshake, bg: 'bg-teal-50 dark:bg-teal-950/50', fg: 'text-teal-700 dark:text-teal-400' },
  Family: { icon: Users, bg: 'bg-violet-50 dark:bg-violet-950/50', fg: 'text-violet-600 dark:text-violet-400' },
  Salary: { icon: Briefcase, bg: 'bg-emerald-50 dark:bg-emerald-950/50', fg: 'text-emerald-700 dark:text-emerald-400' },
  Freelance: { icon: Laptop, bg: 'bg-cyan-50 dark:bg-cyan-950/50', fg: 'text-cyan-700 dark:text-cyan-400' },
  Business: { icon: Banknote, bg: 'bg-teal-50 dark:bg-teal-950/50', fg: 'text-teal-700 dark:text-teal-400' },
  Gift: { icon: Gift, bg: 'bg-pink-50 dark:bg-pink-950/50', fg: 'text-pink-600 dark:text-pink-400' },
  Bonus: { icon: Sparkles, bg: 'bg-amber-50 dark:bg-amber-950/50', fg: 'text-amber-600 dark:text-amber-400' },
  Other: { icon: Wallet, bg: 'bg-slate-100 dark:bg-slate-800', fg: 'text-slate-600 dark:text-slate-300' },
  Savings: { icon: ShieldCheck, bg: 'bg-teal-50 dark:bg-teal-950/50', fg: 'text-teal-700 dark:text-teal-400' },
  Safety: { icon: ShieldCheck, bg: 'bg-emerald-50 dark:bg-emerald-950/50', fg: 'text-emerald-700 dark:text-emerald-400' },
  Tech: { icon: Laptop, bg: 'bg-blue-50 dark:bg-blue-950/50', fg: 'text-blue-600 dark:text-blue-400' },
  Travel: { icon: Plane, bg: 'bg-sky-50 dark:bg-sky-950/50', fg: 'text-sky-600 dark:text-sky-400' },
  Transfer: { icon: ArrowLeftRight, bg: 'bg-slate-100 dark:bg-slate-800', fg: 'text-teal-700 dark:text-teal-400' },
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
