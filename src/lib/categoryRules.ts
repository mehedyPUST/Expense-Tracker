import { normalizeLooseKey, normalizeText } from './duplicates';

export interface CategoryRule {
  id: string;
  keyword: string;
  category: string;
  type: 'expense' | 'income';
  hits: number;
  updatedAt: string;
}

const STORAGE_KEY = 'wafir_category_rules_v1';
const MAX_RULES = 120;

const IGNORED_KEYWORDS = new Set([
  'transfer',
  'ওয়ালেট ট্রান্সফার',
  'opening balance',
  'balance adjustment',
  'ব্যালেন্স অ্যাডজাস্টমেন্ট',
  'expense',
  'income',
  'bill',
  'বিল',
  'খরচ',
  'আয়',
]);

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function normalizeRuleKeyword(raw: string): string {
  const cleaned = normalizeText(raw).replace(/^[\s\-:,।!?/\\]+|[\s\-:,।!?/\\]+$/g, '');
  return cleaned;
}

export function isLearnableRuleKeyword(raw: string): boolean {
  const kw = normalizeRuleKeyword(raw);
  if (kw.length < 3 || kw.length > 48) return false;
  if (/^\d+([.,]\d+)?$/.test(kw)) return false;
  if (IGNORED_KEYWORDS.has(kw)) return false;
  return normalizeLooseKey(kw).length >= 3;
}

export function loadCategoryRules(): CategoryRule[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (r): r is CategoryRule =>
          Boolean(r) &&
          typeof r.id === 'string' &&
          typeof r.keyword === 'string' &&
          typeof r.category === 'string' &&
          (r.type === 'expense' || r.type === 'income')
      )
      .slice(0, MAX_RULES);
  } catch {
    return [];
  }
}

export function persistCategoryRules(rules: CategoryRule[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rules.slice(0, MAX_RULES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertCategoryRuleInList(
  rules: CategoryRule[],
  input: { keyword: string; category: string; type: 'expense' | 'income' }
): CategoryRule[] {
  const keyword = normalizeRuleKeyword(input.keyword);
  if (!isLearnableRuleKeyword(keyword)) return rules;
  const key = normalizeLooseKey(keyword);
  const now = new Date().toISOString();

  const existingIdx = rules.findIndex(
    (r) => r.type === input.type && normalizeLooseKey(r.keyword) === key
  );

  let next: CategoryRule[];
  if (existingIdx !== -1) {
    const existing = rules[existingIdx];
    const updated: CategoryRule = {
      ...existing,
      keyword,
      category: input.category,
      hits: existing.category === input.category ? existing.hits + 1 : 1,
      updatedAt: now,
    };
    next = [updated, ...rules.filter((_, i) => i !== existingIdx)];
  } else {
    const created: CategoryRule = {
      id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      keyword,
      category: input.category,
      type: input.type,
      hits: 1,
      updatedAt: now,
    };
    next = [created, ...rules];
  }

  return next.slice(0, MAX_RULES);
}

export function saveCategoryRule(input: {
  keyword: string;
  category: string;
  type: 'expense' | 'income';
}): CategoryRule[] {
  const current = loadCategoryRules();
  const next = upsertCategoryRuleInList(current, input);
  if (next !== current) {
    persistCategoryRules(next);
  }
  return next;
}

export function removeCategoryRule(id: string): CategoryRule[] {
  const next = loadCategoryRules().filter((r) => r.id !== id);
  persistCategoryRules(next);
  return next;
}

export function matchCategoryRule(
  text: string,
  type: 'expense' | 'income',
  rules: CategoryRule[],
  validCategories?: string[]
): CategoryRule | null {
  const normalized = normalizeText(text);
  const looseInput = normalizeLooseKey(text);
  if (!normalized || !looseInput || rules.length === 0) return null;

  const candidates = rules.filter((r) => {
    if (r.type !== type) return false;
    if (validCategories && !validCategories.includes(r.category)) return false;
    const rNorm = normalizeRuleKeyword(r.keyword);
    const rLoose = normalizeLooseKey(r.keyword);
    if (!rNorm || !rLoose) return false;
    return normalized.includes(rNorm) || looseInput.includes(rLoose);
  });

  if (candidates.length === 0) return null;

  // Prefer the most specific (longest) matching keyword, then highest hit count
  candidates.sort((a, b) => {
    const lenDiff = normalizeLooseKey(b.keyword).length - normalizeLooseKey(a.keyword).length;
    if (lenDiff !== 0) return lenDiff;
    return b.hits - a.hits;
  });

  return candidates[0];
}
