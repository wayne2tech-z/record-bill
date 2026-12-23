import { addMinor, type Minor } from './money';
import { addDays, daysInMonth, type DateKey } from './time';
import type { Recurring } from './types';

/**
 * Recurring bills (固定账单). A rule falls due on its start date and then every week,
 * month or year after it. Monthly and yearly dates keep the start's day, moved back to
 * the month's last day when the month is shorter (a rule on the 31st falls on 30 April,
 * then on 31 May again; 29 February falls on the 28th in other years).
 *
 * The app has no server, so nothing happens "on the day": when the app opens it looks
 * for due days after `handledThrough` up to today and records (auto) or offers
 * (confirm) them. Days missed while the app was closed are caught up, oldest first.
 */

function parts(date: DateKey): [number, number, number] {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return [y, m, d];
}

function key(y: number, m: number, d: number): DateKey {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** The n-th due day (n = 0 is the start date). */
export function occurrence(rule: Pick<Recurring, 'frequency' | 'startDate'>, n: number): DateKey {
  const [y, m, d] = parts(rule.startDate);
  if (rule.frequency === 'weekly') return addDays(rule.startDate, 7 * n);
  if (rule.frequency === 'yearly') {
    const year = y + n;
    return key(year, m, Math.min(d, daysInMonth(key(year, m, 1).slice(0, 7))));
  }
  const index = m - 1 + n;
  const year = y + Math.floor(index / 12);
  const month = (index % 12) + 1;
  return key(year, month, Math.min(d, daysInMonth(key(year, month, 1).slice(0, 7))));
}

/** Most due days returned at once: a weekly rule forgotten for years stays a short list. */
export const MAX_DUE = 60;

/** Due days after `handledThrough`, up to and including `today` and the end date; oldest first. */
export function dueOccurrences(rule: Pick<Recurring, 'frequency' | 'startDate' | 'endDate' | 'handledThrough'>, today: DateKey): DateKey[] {
  const due: DateKey[] = [];
  const last = rule.endDate !== null && rule.endDate < today ? rule.endDate : today;
  for (let n = 0; ; n++) {
    const date = occurrence(rule, n);
    if (date > last) break;
    if (rule.handledThrough === null || date > rule.handledThrough) {
      due.push(date);
      if (due.length >= MAX_DUE) break;
    }
  }
  return due;
}

/** The next due day after today (or after what was handled), or null once the rule has ended. */
export function nextOccurrence(
  rule: Pick<Recurring, 'frequency' | 'startDate' | 'endDate' | 'handledThrough'>,
  today: DateKey,
): DateKey | null {
  const after = rule.handledThrough !== null && rule.handledThrough > today ? rule.handledThrough : today;
  for (let n = 0; n < 100000; n++) {
    const date = occurrence(rule, n);
    if (rule.endDate !== null && date > rule.endDate) return null;
    if (date > after) return date;
  }
  return null;
}

/** Roughly what the rules cost a month (weekly × 52/12, yearly / 12), in whole minor units. */
export function monthlyCost(rules: readonly Pick<Recurring, 'type' | 'amountMinor' | 'frequency'>[]): Minor {
  let total = 0;
  for (const rule of rules) {
    if (rule.type !== 'expense') continue;
    const monthly =
      rule.frequency === 'monthly'
        ? rule.amountMinor
        : rule.frequency === 'weekly'
          ? Math.round((rule.amountMinor * 52) / 12)
          : Math.round(rule.amountMinor / 12);
    total = addMinor(total, monthly);
  }
  return total;
}
