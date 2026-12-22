import { addMinor, subtractMinor, type Minor } from './money';
import { daysInMonth, type DateKey, type MonthKey } from './time';
import type { Budget, Entry, UUID } from './types';

/**
 * Budgets carry forward: a budget set for a month applies to every later month until
 * a later month sets its own. An amount of 0 means "no budget from this month on", so
 * a budget can be removed without touching the months before.
 */
export interface MonthBudgets {
  /** The month's total budget, or null when none applies. */
  total: Minor | null;
  /** Per-category budgets that apply (amount > 0 only). */
  byCategory: ReadonlyMap<UUID, Minor>;
}

export function budgetsForMonth(budgets: readonly Budget[], ledgerId: UUID, month: MonthKey): MonthBudgets {
  // For each key (whole ledger or a category), the latest record at or before `month`.
  const latest = new Map<UUID | null, Budget>();
  for (const budget of budgets) {
    if (budget.ledgerId !== ledgerId || budget.month > month) continue;
    const seen = latest.get(budget.categoryId);
    if (!seen || budget.month > seen.month) latest.set(budget.categoryId, budget);
  }
  const total = latest.get(null)?.amountMinor ?? 0;
  const byCategory = new Map<UUID, Minor>();
  for (const [categoryId, budget] of latest) {
    if (categoryId !== null && budget.amountMinor > 0) byCategory.set(categoryId, budget.amountMinor);
  }
  return { total: total > 0 ? total : null, byCategory };
}

/** Spending per category among `entries` (expenses only; transfers and income never count). */
export function spentByCategory(entries: Iterable<Entry>): Map<UUID, Minor> {
  const spent = new Map<UUID, Minor>();
  for (const entry of entries) {
    if (entry.type !== 'expense' || entry.categoryId === null) continue;
    spent.set(entry.categoryId, addMinor(spent.get(entry.categoryId) ?? 0, entry.amountMinor));
  }
  return spent;
}

export interface BudgetPace {
  /** budget - spent; negative when over. */
  left: Minor;
  /** Days still to go in the month, today included; 0 for a past month. */
  daysLeft: number;
  /** What can be spent per remaining day (whole minor units, rounded down); null when none is left or the month is over. */
  perDay: Minor | null;
  /** Share of the budget spent, in whole percent (may exceed 100). */
  percent: number;
}

/** How a month's spending stands against its budget, seen from `today` (UTC+8 day). */
export function budgetPace(spent: Minor, budget: Minor, month: MonthKey, today: DateKey): BudgetPace {
  const left = subtractMinor(budget, spent);
  const days = daysInMonth(month);
  const daysLeft = today.startsWith(month) ? days - Number(today.slice(8, 10)) + 1 : month > today ? days : 0;
  const perDay = left > 0 && daysLeft > 0 ? Math.floor(left / daysLeft) : null;
  const percent = budget > 0 ? Math.round((spent * 100) / budget) : 0;
  return { left, daysLeft, perDay, percent };
}
