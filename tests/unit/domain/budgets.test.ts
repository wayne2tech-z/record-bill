import { describe, expect, it } from 'vitest';
import { budgetHints, budgetPace, budgetsForMonth, spentByCategory } from '../../../src/domain/budgets';
import type { Budget } from '../../../src/domain/types';
import { categoryId, entry, LEDGER, TZ } from './fixtures';

const DINING = categoryId('dining');
const GROCERIES = categoryId('groceries');

function budget(month: string, categoryId: string | null, amountMinor: number, ledgerId = LEDGER.id): Budget {
  return { id: `${month}-${categoryId ?? 'all'}`, ledgerId, month, categoryId, amountMinor, createdAt: '', updatedAt: '' };
}

describe('budgetsForMonth', () => {
  it('carries a budget forward until a later month changes it', () => {
    const budgets = [budget('2026-10', null, 300000), budget('2026-12', null, 400000)];
    expect(budgetsForMonth(budgets, LEDGER.id, '2026-09').total).toBeNull();
    expect(budgetsForMonth(budgets, LEDGER.id, '2026-11').total).toBe(300000);
    expect(budgetsForMonth(budgets, LEDGER.id, '2026-12').total).toBe(400000);
    expect(budgetsForMonth(budgets, LEDGER.id, '2027-03').total).toBe(400000);
  });

  it('treats 0 as "no budget from this month on"', () => {
    const budgets = [budget('2026-10', DINING, 80000), budget('2026-12', DINING, 0)];
    expect(budgetsForMonth(budgets, LEDGER.id, '2026-11').byCategory.get(DINING)).toBe(80000);
    expect(budgetsForMonth(budgets, LEDGER.id, '2026-12').byCategory.has(DINING)).toBe(false);
  });

  it('keeps categories apart and ignores other ledgers', () => {
    const budgets = [budget('2026-12', DINING, 80000), budget('2026-12', GROCERIES, 60000), budget('2026-12', null, 9, 'other')];
    const result = budgetsForMonth(budgets, LEDGER.id, '2026-12');
    expect(result.total).toBeNull();
    expect([...result.byCategory]).toEqual([
      [DINING, 80000],
      [GROCERIES, 60000],
    ]);
  });
});

describe('spentByCategory', () => {
  it('sums expenses only', () => {
    const spent = spentByCategory([
      entry('expense', 950, '2026-12-21 12:15', { category: 'dining' }),
      entry('expense', 650, '2026-12-20 09:10', { category: 'dining' }),
      entry('income', 650000, '2026-12-01 09:00', { category: 'salary' }),
      entry('transfer', 5000, '2026-12-02 10:00'),
    ]);
    expect([...spent]).toEqual([[DINING, 1600]]);
  });
});

describe('budgetPace', () => {
  it('counts today among the days left and rounds the daily amount down', () => {
    // RM 3,412.65 of RM 4,000 on 22 December: 10 days left including today.
    expect(budgetPace(341265, 400000, '2026-12', '2026-12-22')).toEqual({ left: 58735, daysLeft: 10, spendablePerDay: 5873, percent: 85 });
  });

  it('has nothing per day when over, or when the month is over', () => {
    expect(budgetPace(421240, 400000, '2026-12', '2026-12-22')).toMatchObject({ left: -21240, spendablePerDay: null, percent: 105 });
    expect(budgetPace(100000, 400000, '2026-11', '2026-12-22')).toMatchObject({ daysLeft: 0, spendablePerDay: null });
  });
});

describe('budgetHints', () => {
  const october = entry('expense', 60000, '2026-10-31 23:30', { category: 'dining' });
  const november = entry('expense', 80000, '2026-11-01 00:30', { category: 'dining' });
  const groceries = entry('expense', 5000, '2026-11-02 10:00', { category: 'groceries' });
  const ALL = [
    october,
    november,
    groceries,
    entry('expense', 99900, '2026-12-02 10:00', { category: 'dining' }),
    entry('expense', 77700, '2026-08-02 10:00', { category: 'dining' }),
  ];

  it('offers last month and the mean since spending began, never this month or older ones', () => {
    expect(budgetHints(ALL, '2026-12', DINING, TZ)).toEqual({ lastMonth: 80000, average: 70000 });
    expect(budgetHints(ALL, '2026-12', null, TZ)).toEqual({ lastMonth: 85000, average: 72500 });
  });

  it('counts a month without spending in the middle, and has no mean of a single month', () => {
    expect(budgetHints([entry('expense', 90000, '2026-09-02 10:00', { category: 'dining' })], '2026-12', DINING, TZ)).toEqual({
      lastMonth: null,
      average: 30000,
    });
    expect(budgetHints(ALL, '2026-12', GROCERIES, TZ)).toEqual({ lastMonth: 5000, average: null });
    expect(budgetHints([], '2026-12', null, TZ)).toEqual({ lastMonth: null, average: null });
  });
});
