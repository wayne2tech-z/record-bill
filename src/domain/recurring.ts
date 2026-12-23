import { addMinor, type Minor } from './money';
import { addDays, daysInMonth, type DateKey } from './time';
import type { Recurring } from './types';

/**
 * Recurring bills (固定账单). A recurring bill falls due on its start date and then every week,
 * month or year after it. Monthly and yearly dates keep the start's day, moved back to
 * the month's last day when the month is shorter (a bill on the 31st falls on 30 April,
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
export function occurrence(recurring: Pick<Recurring, 'frequency' | 'startDate'>, n: number): DateKey {
  const [y, m, d] = parts(recurring.startDate);
  if (recurring.frequency === 'weekly') return addDays(recurring.startDate, 7 * n);
  if (recurring.frequency === 'yearly') {
    const year = y + n;
    return key(year, m, Math.min(d, daysInMonth(key(year, m, 1).slice(0, 7))));
  }
  const index = m - 1 + n;
  const year = y + Math.floor(index / 12);
  const month = (index % 12) + 1;
  return key(year, month, Math.min(d, daysInMonth(key(year, month, 1).slice(0, 7))));
}

/** Most due days returned at once: a weekly bill forgotten for years stays a short list. */
export const MAX_DUE = 60;

/** Due days after `handledThrough`, up to and including `today` and the end date; oldest first. */
export function dueOccurrences(
  recurring: Pick<Recurring, 'frequency' | 'startDate' | 'endDate' | 'handledThrough'>,
  today: DateKey,
): DateKey[] {
  const due: DateKey[] = [];
  const last = recurring.endDate !== null && recurring.endDate < today ? recurring.endDate : today;
  for (let n = 0; ; n++) {
    const date = occurrence(recurring, n);
    if (date > last) break;
    if (recurring.handledThrough === null || date > recurring.handledThrough) {
      due.push(date);
      if (due.length >= MAX_DUE) break;
    }
  }
  return due;
}

/** The next due day after today (or after what was handled), or null once the bill has ended. */
export function nextOccurrence(
  recurring: Pick<Recurring, 'frequency' | 'startDate' | 'endDate' | 'handledThrough'>,
  today: DateKey,
): DateKey | null {
  const after = recurring.handledThrough !== null && recurring.handledThrough > today ? recurring.handledThrough : today;
  for (let n = 0; n < 100000; n++) {
    const date = occurrence(recurring, n);
    if (recurring.endDate !== null && date > recurring.endDate) return null;
    if (date > after) return date;
  }
  return null;
}

/** Roughly what the bills cost a month (weekly × 52/12, yearly / 12), in whole minor units. */
export function monthlyCost(recurrings: readonly Pick<Recurring, 'type' | 'amountMinor' | 'frequency'>[]): Minor {
  let total = 0;
  for (const recurring of recurrings) {
    if (recurring.type !== 'expense') continue;
    const monthly =
      recurring.frequency === 'monthly'
        ? recurring.amountMinor
        : recurring.frequency === 'weekly'
          ? Math.round((recurring.amountMinor * 52) / 12)
          : Math.round(recurring.amountMinor / 12);
    total = addMinor(total, monthly);
  }
  return total;
}
