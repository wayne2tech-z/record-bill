import type { Minor } from './money';
import type { Entry, UUID } from './types';

/** List filters: by category, account, amount range and words in the note. Empty fields mean "any". */
export interface EntryFilter {
  categoryIds?: readonly UUID[];
  /** Matches the paying account or, for transfers, the receiving account. */
  accountIds?: readonly UUID[];
  /** Inclusive bounds on the positive stored amount. */
  minAmount?: Minor | null;
  maxAmount?: Minor | null;
  /** Case-insensitive substring of the note or account names. */
  query?: string;
}

export function isFilterEmpty(filter: EntryFilter): boolean {
  return (
    !filter.categoryIds?.length &&
    !filter.accountIds?.length &&
    (filter.minAmount ?? null) === null &&
    (filter.maxAmount ?? null) === null &&
    (filter.query ?? '').trim() === ''
  );
}

export function matchesFilter(entry: Entry, filter: EntryFilter): boolean {
  const { categoryIds, accountIds, minAmount, maxAmount } = filter;
  if (categoryIds?.length && (entry.categoryId === null || !categoryIds.includes(entry.categoryId))) return false;
  if (
    accountIds?.length &&
    !accountIds.includes(entry.accountId) &&
    (entry.toAccountId === null || !accountIds.includes(entry.toAccountId))
  ) {
    return false;
  }
  if (minAmount !== undefined && minAmount !== null && entry.amountMinor < minAmount) return false;
  if (maxAmount !== undefined && maxAmount !== null && entry.amountMinor > maxAmount) return false;

  const query = (filter.query ?? '').trim().toLocaleLowerCase();
  if (query) {
    const haystack = [entry.note, entry.accountNameSnapshot, entry.toAccountNameSnapshot]
      .filter((s): s is string => s !== null)
      .join('\n')
      .toLocaleLowerCase();
    if (!haystack.includes(query)) return false;
  }
  return true;
}

export function filterEntries(entries: readonly Entry[], filter: EntryFilter): Entry[] {
  return isFilterEmpty(filter) ? [...entries] : entries.filter((e) => matchesFilter(e, filter));
}
