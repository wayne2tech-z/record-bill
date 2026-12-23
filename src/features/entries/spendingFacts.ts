import { budgetPace } from '../../domain/budgets';
import type { Minor } from '../../domain/money';
import { monthTotals } from '../../domain/stats';
import { APP_TIME_ZONE, daysInMonth, shiftMonth, type MonthKey } from '../../domain/time';
import type { Entry } from '../../domain/types';

/** Spending against the budget, or last month without one: shared by the phone summary and the wide-screen card. */
export function spendingFacts(entries: Entry[], month: MonthKey, today: string, budget: Minor | null) {
  const lastMonth = shiftMonth(month, -1);
  const totals = monthTotals(entries, month, APP_TIME_ZONE);
  const lastTotals = monthTotals(entries, lastMonth, APP_TIME_ZONE);
  const isCurrent = today.startsWith(month);
  const monthDays = daysInMonth(month);
  const dayOfMonth = isCurrent ? Number(today.slice(8, 10)) : monthDays;
  const hasReference = budget !== null || lastTotals.expense > 0;
  return {
    budget,
    pace: budget !== null ? budgetPace(totals.expense, budget, month, today) : null,
    totals,
    lastTotals,
    isCurrent,
    monthDays,
    dayOfMonth,
    lastMonthNumber: Number(lastMonth.slice(5, 7)),
    hasReference,
    spentPercent:
      budget !== null
        ? Math.round((totals.expense * 100) / budget)
        : hasReference
          ? Math.round((totals.expense * 100) / lastTotals.expense)
          : 0,
  };
}
