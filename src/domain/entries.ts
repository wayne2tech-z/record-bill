import type { Minor } from './money';
import { isLive, type Entry } from './types';

/**
 * Newest first: by occurredAt, then createdAt, then id, so the order is total and
 * stable no matter how the records came out of storage.
 */
export function compareEntriesNewestFirst(a: Entry, b: Entry): number {
  return (
    b.occurredAt.localeCompare(a.occurredAt) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)
  );
}

/**
 * Live entries with at most one record per id.
 *
 * Without unique constraints, the same entry id can briefly exist twice: moving an
 * entry between ledgers writes the copy before soft-deleting the original, and a
 * sync could import a duplicate. Every total is computed from this, so a
 * duplicate is never counted twice. The most recently updated copy wins (the
 * moved copy is written after the original); ties fall back to ledgerId so the
 * result does not depend on input order.
 */
export function liveUniqueEntries(entries: Iterable<Entry>): Entry[] {
  const byId = new Map<string, Entry>();
  for (const entry of entries) {
    if (!isLive(entry)) continue;
    const existing = byId.get(entry.id);
    if (
      !existing ||
      entry.updatedAt > existing.updatedAt ||
      (entry.updatedAt === existing.updatedAt && entry.ledgerId > existing.ledgerId)
    ) {
      byId.set(entry.id, entry);
    }
  }
  return [...byId.values()];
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
