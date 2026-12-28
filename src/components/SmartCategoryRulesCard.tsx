'use client';

import { useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import type { AppSettings } from '../types';
import { translateCategory } from '../lib/i18n';
import {
  isLearnableRuleKeyword,
  loadCategoryRules,
  removeCategoryRule,
  saveCategoryRule,
  type CategoryRule,
} from '../lib/categoryRules';
import { CategoryIcon } from './CategoryIcon';

interface SmartCategoryRulesCardProps {
  settings: AppSettings;
}

export function SmartCategoryRulesCard({ settings }: SmartCategoryRulesCardProps) {
  const bn = settings.language === 'bn';
  const [rules, setRules] = useState<CategoryRule[]>(() => loadCategoryRules());
  const [ruleType, setRuleType] = useState<'expense' | 'income'>('expense');
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState(
    settings.expenseCategories[0] ?? 'Groceries'
  );
  const [error, setError] = useState('');

  const availableCategories =
    ruleType === 'expense' ? settings.expenseCategories : settings.incomeCategories;

  const handleAdd = () => {
    setError('');
    const trimmed = keyword.trim();
    if (!isLearnableRuleKeyword(trimmed)) {
      setError(
        bn
          ? 'অন্তত ৩ অক্ষরের একটি অর্থপূর্ণ নাম লিখুন (যেমন: স্বপ্ন, DESCO)।'
          : 'Enter a meaningful keyword of at least 3 characters (e.g. Shwapno, DESCO).'
      );
      return;
    }
    const targetCat = availableCategories.includes(category)
      ? category
      : availableCategories[0];
    if (!targetCat) return;
    const next = saveCategoryRule({
      keyword: trimmed,
      category: targetCat,
      type: ruleType,
    });
    setRules(next);
    setKeyword('');
  };

  const handleRemove = (id: string) => {
    setRules(removeCategoryRule(id));
  };

  return (
    <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a] shrink-0 mt-1" />
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {bn ? 'স্মার্ট অটো-ক্যাটাগরি নিয়ম' : 'Smart Auto-Category Rules'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {bn
              ? 'আপনি যখন কোনো লেনদেন যোগ করেন, ওয়াফির সেই নামটি মনে রাখে এবং পরবর্তীতে দ্রুত এন্ট্রিতে নিজেই ক্যাটাগরি বেছে নেয়।'
              : 'Wafir remembers titles from your entries and automatically picks the right category in quick logs and new transactions.'}
          </p>
        </div>
      </div>

      {rules.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-[#0e1318]/50 border border-dashed border-slate-200 dark:border-[#283442] px-4 py-3">
          {bn
            ? 'এখনো কোনো শেখা নিয়ম নেই। নতুন লেনদেন যোগ করলে অথবা নিচে থেকে ম্যানুয়ালি যোগ করলে এখানে দেখাবে।'
            : 'No learned rules yet. Add transactions or create a rule below to auto-categorize future entries.'}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1c2630]/70 border border-slate-200/80 dark:border-[#283442] text-xs"
            >
              <CategoryIcon category={rule.category} size="sm" />
              <span className="font-semibold text-slate-800 dark:text-slate-100 max-w-[140px] truncate">
                {rule.keyword}
              </span>
              <span className="text-slate-400" aria-hidden="true">→</span>
              <span className="text-slate-600 dark:text-slate-300">
                {translateCategory(rule.category, settings.language)}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(rule.id)}
                className="p-0.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                aria-label={bn ? 'নিয়ম মুছুন' : 'Remove rule'}
                title={bn ? 'নিয়ম মুছুন' : 'Remove rule'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_140px_auto] gap-2 pt-2 border-t border-slate-100 dark:border-[#283442]">
        <input
          type="text"
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            if (error) setError('');
          }}
          placeholder={bn ? 'কীওয়ার্ড (যেমন: স্বপ্ন, DESCO)' : 'Keyword (e.g. Shwapno, DESCO)'}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          className="min-w-0 min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
        />
        <select
          value={ruleType}
          onChange={(e) => {
            const nextType = e.target.value as 'expense' | 'income';
            setRuleType(nextType);
            const list = nextType === 'expense' ? settings.expenseCategories : settings.incomeCategories;
            setCategory(list[0] ?? 'Groceries');
          }}
          className="min-h-[40px] px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
        >
          <option value="expense">{bn ? 'খরচ' : 'Expense'}</option>
          <option value="income">{bn ? 'আয়' : 'Income'}</option>
        </select>
        <select
          value={availableCategories.includes(category) ? category : availableCategories[0] ?? ''}
          onChange={(e) => setCategory(e.target.value)}
          className="min-h-[40px] px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
        >
          {availableCategories.map((c) => (
            <option key={c} value={c}>
              {translateCategory(c, settings.language)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 text-sm font-semibold text-emerald-800 dark:text-[#89cbb3] classic:text-[#b4532a] bg-emerald-50 dark:bg-emerald-950/60 classic:bg-orange-50 border border-emerald-200 dark:border-emerald-800 classic:border-orange-200 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {bn ? 'যোগ করুন' : 'Add'}
        </button>
      </div>
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </div>
  );
}
