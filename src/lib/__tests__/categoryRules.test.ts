import { describe, expect, it } from 'vitest';
import {
  isLearnableRuleKeyword,
  matchCategoryRule,
  upsertCategoryRuleInList,
  type CategoryRule,
} from '../categoryRules';

describe('isLearnableRuleKeyword', () => {
  it('rejects short strings, pure numbers, and generic words', () => {
    expect(isLearnableRuleKeyword('ab')).toBe(false);
    expect(isLearnableRuleKeyword('1200')).toBe(false);
    expect(isLearnableRuleKeyword('বিল')).toBe(false);
    expect(isLearnableRuleKeyword('স্বপ্ন সুপারশপ')).toBe(true);
    expect(isLearnableRuleKeyword('DESCO')).toBe(true);
  });
});

describe('upsertCategoryRuleInList & matchCategoryRule', () => {
  it('stores, increments hits, updates category on conflict, and matches most specific keyword', () => {
    let rules: CategoryRule[] = [];
    rules = upsertCategoryRuleInList(rules, {
      keyword: 'স্বপ্ন',
      category: 'Groceries',
      type: 'expense',
    });
    rules = upsertCategoryRuleInList(rules, {
      keyword: 'স্বপ্ন বেকারি',
      category: 'Food',
      type: 'expense',
    });
    rules = upsertCategoryRuleInList(rules, {
      keyword: 'স্বপ্ন',
      category: 'Groceries',
      type: 'expense',
    });

    expect(rules).toHaveLength(2);
    expect(rules.find((r) => r.keyword === 'স্বপ্ন')?.hits).toBe(2);

    const specific = matchCategoryRule('স্বপ্ন বেকারি নাস্তা', 'expense', rules, ['Groceries', 'Food']);
    expect(specific?.category).toBe('Food');

    const general = matchCategoryRule('স্বপ্ন বাজার', 'expense', rules, ['Groceries', 'Food']);
    expect(general?.category).toBe('Groceries');

    const filteredOut = matchCategoryRule('স্বপ্ন বাজার', 'expense', rules, ['Food']);
    expect(filteredOut).toBeNull();
  });
});
