import { compareEntriesNewestFirst, liveUniqueEntries } from './entries';
import { addMinor, subtractMinor, type Minor } from './money';
import { localDateKey, localMonthKey, monthsEndingAt, type DateKey, type MonthKey } from './time';
import type { Category, CategoryKind, Entry, UUID } from './types';

/**
 * Ledger statistics. Every function takes the entries of ONE ledger (family-ledger
 * stats never touch anyone's account balances) and works on live, de-duplicated
 * entries. Transfers never count as income or expense.
 */

export interface Totals {
  income: Minor;
  expense: Minor;
  /** income - expense */
  net: Minor;
}

function totalsOf(entries: Iterable<Entry>): Totals {
  let income = 0;
  let expense = 0;
  for (const entry of entries) {
    if (entry.type === 'income') income = addMinor(income, entry.amountMinor);
    else if (entry.type === 'expense') expense = addMinor(expense, entry.amountMinor);
  }
  return { income, expense, net: subtractMinor(income, expense) };
}

export function entriesInMonth(entries: Iterable<Entry>, month: MonthKey, timeZone: string): Entry[] {
  return liveUniqueEntries(entries).filter((e) => localMonthKey(e.occurredAt, timeZone) === month);
}

export function monthTotals(entries: Iterable<Entry>, month: MonthKey, timeZone: string): Totals {
  return totalsOf(entriesInMonth(entries, month, timeZone));
}

export interface DayGroup extends Totals {
  date: DateKey;
  /** Newest first. */
  entries: Entry[];
}

/** Entries grouped by local day, newest day first; each day carries its own totals. */
export function groupByDay(entries: Iterable<Entry>, timeZone: string): DayGroup[] {
  const groups = new Map<DateKey, Entry[]>();
  for (const entry of liveUniqueEntries(entries).sort(compareEntriesNewestFirst)) {
    const date = localDateKey(entry.occurredAt, timeZone);
    const list = groups.get(date);
    if (list) list.push(entry);
    else groups.set(date, [entry]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({ date, entries: list, ...totalsOf(list) }));
}

export interface CategoryShare {
  categoryId: UUID;
  total: Minor;
  count: number;
  /** Share of the kind's total in basis points (0–10000), integer, largest-remainder rounded so they sum to 10000. */
  shareBp: number;
}

/**
 * Categories of one kind ranked by total, largest first. Shares are integers that
 * add up to exactly 100.00% so the chart and the list never disagree.
 */
export function categoryRanking(entries: Iterable<Entry>, kind: CategoryKind): CategoryShare[] {
  const byCategory = new Map<UUID, { total: Minor; count: number }>();
  for (const entry of liveUniqueEntries(entries)) {
    if (entry.type !== kind || entry.categoryId === null) continue;
    const current = byCategory.get(entry.categoryId) ?? { total: 0, count: 0 };
    byCategory.set(entry.categoryId, { total: addMinor(current.total, entry.amountMinor), count: current.count + 1 });
  }
  const rows = [...byCategory.entries()]
    .map(([categoryId, { total, count }]) => ({ categoryId, total, count }))
    .sort((a, b) => b.total - a.total || a.categoryId.localeCompare(b.categoryId));

  const sum = rows.reduce((acc, row) => addMinor(acc, row.total), 0);
  if (sum === 0) return rows.map((row) => ({ ...row, shareBp: 0 }));

  // Largest-remainder rounding with BigInt so huge totals stay exact.
  const big = rows.map((row) => {
    const scaled = BigInt(row.total) * 10000n;
    return { floor: Number(scaled / BigInt(sum)), remainder: scaled % BigInt(sum) };
  });
  let missing = 10000 - big.reduce((acc, b) => acc + b.floor, 0);
  const order = big
    .map((b, index) => ({ index, remainder: b.remainder }))
    .sort((a, b) => (a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1));
  const shares = big.map((b) => b.floor);
  for (const { index } of order) {
    if (missing <= 0) break;
    shares[index] = (shares[index] ?? 0) + 1;
    missing -= 1;
  }
  return rows.map((row, i) => ({ ...row, shareBp: shares[i] ?? 0 }));
}

export interface MonthTotals extends Totals {
  month: MonthKey;
}

/** Totals for the `count` months ending with `last`, oldest first; empty months are zeros. */
export function monthlyTrend(entries: Iterable<Entry>, last: MonthKey, count: number, timeZone: string): MonthTotals[] {
  const months = monthsEndingAt(last, count);
  const buckets = new Map<MonthKey, Entry[]>(months.map((m) => [m, []]));
  for (const entry of liveUniqueEntries(entries)) {
    buckets.get(localMonthKey(entry.occurredAt, timeZone))?.push(entry);
  }
  return months.map((month) => ({ month, ...totalsOf(buckets.get(month) ?? []) }));
}

/**
 * Category order for the composer: most recently used first, then the rest in the
 * user's sort order. Hidden categories are left out.
 */
export function categoriesByRecentUse(
  categories: readonly Category[],
  entries: Iterable<Entry>,
  kind: CategoryKind,
): Category[] {
  const lastUsed = new Map<UUID, string>();
  for (const entry of liveUniqueEntries(entries)) {
    if (entry.categoryId === null) continue;
    const stamp = entry.createdAt > entry.occurredAt ? entry.createdAt : entry.occurredAt;
    const previous = lastUsed.get(entry.categoryId);
    if (previous === undefined || stamp > previous) lastUsed.set(entry.categoryId, stamp);
  }
  return categories
    .filter((c) => c.kind === kind && !c.isHidden)
    .sort((a, b) => {
      const ua = lastUsed.get(a.id);
      const ub = lastUsed.get(b.id);
      if (ua !== undefined && ub !== undefined) return ub.localeCompare(ua);
      if (ua !== undefined) return -1;
      if (ub !== undefined) return 1;
      return a.sortOrder - b.sortOrder;
    });
}

/** Spending added up day by day: item 0 is the 1st of the month, for the first `days` days. */
export function cumulativeSpend(entries: Iterable<Entry>, month: MonthKey, days: number, timeZone: string): Minor[] {
  const perDay = Array.from({ length: days }, () => 0);
  for (const entry of entriesInMonth(entries, month, timeZone)) {
    if (entry.type !== 'expense') continue;
    const index = Number(localDateKey(entry.occurredAt, timeZone).slice(8, 10)) - 1;
    const sum = perDay[index];
    if (sum !== undefined) perDay[index] = addMinor(sum, entry.amountMinor);
  }
  let total = 0;
  return perDay.map((spent) => (total = addMinor(total, spent)));
}
