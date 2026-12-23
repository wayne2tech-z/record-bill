import type { Minor } from './money';
import { isLive, type Entry } from './types';

/**
 * Newest first: by occurredAt, then createdAt, then id, so the order is total and
 * stable no matter how the records came out of storage.
 */
export function compareEntriesNewestFirst(a: Entry, b: Entry): number {
  return b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

/** The entries that are not deleted, as a new array the caller may sort. */
export function liveEntries(entries: Iterable<Entry>): Entry[] {
  return Array.from(entries).filter(isLive);
}

/**
 * Effect of an entry on income/expense totals: expense negative, income positive,
 * transfers zero (they move money between my own accounts, they are not spending).
 */
export function signedAmount(entry: Pick<Entry, 'type' | 'amountMinor'>): Minor {
  switch (entry.type) {
    case 'expense':
      return -entry.amountMinor;
    case 'income':
      return entry.amountMinor;
    case 'transfer':
      return 0;
  }
}
