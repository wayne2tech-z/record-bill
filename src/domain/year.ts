import { liveUniqueEntries } from './entries';
import { addMinor, subtractMinor, type Minor } from './money';
import { categoryRanking, monthlyTrend, type CategoryShare, type MonthTotals, type Totals } from './stats';
import { localDateKey, type DateKey, type MonthKey } from './time';
import type { Entry, Recurring } from './types';

/** One year of a ledger (统计 › 年). Transfers count only towards days with a record. */
export interface YearReview extends Totals {
  /** January to December; months without entries are zeros. */
  months: MonthTotals[];
  ranking: CategoryShare[];
  /** Mean monthly spending since the year's first recorded month; null with nothing recorded. */
  monthlyAverage: Minor | null;
  /** Null unless at least two months have spending to compare. */
  highest: MonthTotals | null;
  /** Among finished months only: the current one is low just because it is not over. */
  lowest: MonthTotals | null;
  /** Largest expense that is not one of the recurring bills. */
  biggest: Entry | null;
  daysRecorded: number;
  /** Days of the year so far (all of them for a past year). */
  daysElapsed: number;
}

function dayOfYear(date: DateKey): number {
  const start = Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`);
  return Math.round((Date.parse(`${date}T00:00:00Z`) - start) / 86_400_000) + 1;
}

export function yearReview(
  entries: Iterable<Entry>,
  recurring: readonly Pick<Recurring, 'name' | 'categoryId'>[],
  year: number,
  today: DateKey,
  timeZone: string,
): YearReview {
  const prefix = `${String(year)}-`;
  const inYear: Entry[] = [];
  const days = new Set<DateKey>();
  let firstMonth: MonthKey | null = null;
  for (const entry of liveUniqueEntries(entries)) {
    const date = localDateKey(entry.occurredAt, timeZone);
    if (!date.startsWith(prefix)) continue;
    inYear.push(entry);
    days.add(date);
    const month = date.slice(0, 7);
    if (firstMonth === null || month < firstMonth) firstMonth = month;
  }

  const months = monthlyTrend(inYear, `${prefix}12`, 12, timeZone);
  const income = months.reduce((sum, m) => addMinor(sum, m.income), 0);
  const expense = months.reduce((sum, m) => addMinor(sum, m.expense), 0);

  const thisMonth = today.slice(0, 7);
  const isCurrent = today.startsWith(prefix);
  const lastMonthNo = isCurrent ? Number(today.slice(5, 7)) : 12;
  // An entry dated ahead of today can make the first month later than this one.
  const counted = firstMonth === null ? 0 : Math.max(1, lastMonthNo - Number(firstMonth.slice(5, 7)) + 1);

  const spending = months.filter((m) => m.expense > 0);
  const finished = spending.filter((m) => m.month < thisMonth);
  const highest = spending.length > 1 ? spending.reduce((a, b) => (b.expense > a.expense ? b : a)) : null;
  const lowest = finished.length > 1 ? finished.reduce((a, b) => (b.expense < a.expense ? b : a)) : null;

  // Entries carry no link to the bill that made them; the bill's name and category identify them.
  const bills = new Set(recurring.map((r) => `${r.categoryId}\n${r.name}`));
  let biggest: Entry | null = null;
  for (const entry of inYear) {
    if (entry.type !== 'expense' || bills.has(`${entry.categoryId ?? ''}\n${entry.note ?? ''}`)) continue;
    if (!biggest || entry.amountMinor > biggest.amountMinor) biggest = entry;
  }

  return {
    income,
    expense,
    net: subtractMinor(income, expense),
    months,
    ranking: categoryRanking(inYear, 'expense'),
    monthlyAverage: counted > 0 ? Math.round(expense / counted) : null,
    highest,
    lowest: lowest && lowest.month !== highest?.month ? lowest : null,
    biggest,
    daysRecorded: days.size,
    daysElapsed: dayOfYear(isCurrent ? today : `${prefix}12-31`),
  };
}

/** The earliest year with a live entry, or null. Bounds the 上一年 arrow. */
export function firstYear(entries: Iterable<Entry>, timeZone: string): number | null {
  let first: string | null = null;
  for (const entry of liveUniqueEntries(entries)) {
    if (first === null || entry.occurredAt < first) first = entry.occurredAt;
  }
  return first === null ? null : Number(localDateKey(first, timeZone).slice(0, 4));
}
