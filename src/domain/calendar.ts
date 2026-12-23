import type { Minor } from './money';
import type { DayGroup } from './stats';
import { addDays, daysInMonth, type DateKey, type MonthKey } from './time';

/** The cells of a month laid out in weeks, Monday first; leading and trailing days belong to the months beside it. */
export function monthCells(month: MonthKey): DateKey[] {
  const first: DateKey = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const cells = Math.ceil((lead + daysInMonth(month)) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => addDays(first, i - lead));
}

/** 0 = nothing spent, then three steps of "more than this month's usual day". */
export type SpendLevel = 0 | 1 | 2 | 3;

/**
 * How heavy each day was, against the month's median spending day: a RM 1,500 rent day
 * must not flatten every other day into the same shade.
 */
export function spendLevels(days: readonly DayGroup[]): Map<DateKey, SpendLevel> {
  const spent = days
    .map((d) => d.expense)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  const usual = ((spent[Math.floor((spent.length - 1) / 2)] ?? 0) + (spent[Math.ceil((spent.length - 1) / 2)] ?? 0)) / 2;
  return new Map(days.map((d) => [d.date, d.expense <= 0 ? 0 : d.expense >= usual * 3 ? 3 : d.expense >= usual * 1.5 ? 2 : 1]));
}

export interface CalendarFacts {
  /** Spending per day over the days that count; null when none do. */
  spentPerDay: Minor | null;
  /** The day with the most spending (the later one on a tie); null without spending. */
  topDay: DateKey | null;
  /** Past days without a single entry: maybe forgotten. Today is not over, so it never counts. */
  emptyDays: number;
}

/** Days before the ledger's first entry do not count: bookkeeping had not started yet. */
export function calendarFacts(days: readonly DayGroup[], month: MonthKey, today: DateKey, firstEntryDay: DateKey | null): CalendarFacts {
  const start: DateKey = `${month}-01`;
  const end: DateKey = `${month}-${String(daysInMonth(month)).padStart(2, '0')}`;
  const from = firstEntryDay !== null && firstEntryDay > start ? firstEntryDay : start;
  const to = today < end ? today : end;
  const recorded = new Set(days.map((d) => d.date));

  let counted = 0;
  let emptyDays = 0;
  if (firstEntryDay !== null) {
    for (let date = from; date <= to; date = addDays(date, 1)) {
      counted += 1;
      if (date !== today && !recorded.has(date)) emptyDays += 1;
    }
  }
  const total = days.reduce((sum, d) => sum + d.expense, 0);
  const top = days.reduce<DayGroup | null>(
    (best, d) => (d.expense > 0 && (!best || d.expense > best.expense || (d.expense === best.expense && d.date > best.date)) ? d : best),
    null,
  );
  return { spentPerDay: counted > 0 ? Math.round(total / counted) : null, topDay: top?.date ?? null, emptyDays };
}
