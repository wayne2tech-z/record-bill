import { SELF_MEMBER_ID, type Account, type Category, type Entry, type UUID } from './types';

/**
 * Display names for references that may not resolve on this device (an account on
 * another member's phone, a member who left). The live name wins when we have it;
 * otherwise the snapshot saved on the entry; never an empty string.
 */

export const UNKNOWN_ACCOUNT_NAME = '未知账户';
export const UNKNOWN_MEMBER_NAME = '未知成员';
export const UNKNOWN_CATEGORY_NAME = '未分类';

function firstNonEmpty(...candidates: (string | null | undefined)[]): string | undefined {
  return candidates.find((c): c is string => typeof c === 'string' && c.trim() !== '');
}

export function accountName(entry: Entry, accounts: ReadonlyMap<UUID, Account>): string {
  return firstNonEmpty(accounts.get(entry.accountId)?.name, entry.accountNameSnapshot) ?? UNKNOWN_ACCOUNT_NAME;
}

/** Receiving account of a transfer; null for other entry types. */
export function toAccountName(entry: Entry, accounts: ReadonlyMap<UUID, Account>): string | null {
  if (entry.toAccountId === null) return null;
  return firstNonEmpty(accounts.get(entry.toAccountId)?.name, entry.toAccountNameSnapshot) ?? UNKNOWN_ACCOUNT_NAME;
}

/**
 * Payer name. "self" (or my real member id later) shows my current display name;
 * anyone else shows a known member name if we have one, else the snapshot.
 */
export function payerName(
  entry: Entry,
  me: { memberIds: readonly string[]; displayName: string },
  members: ReadonlyMap<string, string> = new Map(),
): string {
  if (entry.payerMemberId === SELF_MEMBER_ID || me.memberIds.includes(entry.payerMemberId)) {
    return firstNonEmpty(me.displayName, entry.payerNameSnapshot) ?? UNKNOWN_MEMBER_NAME;
  }
  return firstNonEmpty(members.get(entry.payerMemberId), entry.payerNameSnapshot) ?? UNKNOWN_MEMBER_NAME;
}

export function categoryName(entry: Entry, categories: ReadonlyMap<UUID, Category>): string | null {
  if (entry.categoryId === null) return null;
  return firstNonEmpty(categories.get(entry.categoryId)?.name) ?? UNKNOWN_CATEGORY_NAME;
}

/** Row title: the note if there is one, otherwise the category (or "转账"). */
export function entryTitle(entry: Entry, categories: ReadonlyMap<UUID, Category>): string {
  if (entry.note) return entry.note;
  if (entry.type === 'transfer') return '转账';
  return categoryName(entry, categories) ?? UNKNOWN_CATEGORY_NAME;
}

export function indexById<T extends { id: UUID }>(items: readonly T[]): Map<UUID, T> {
  return new Map(items.map((item) => [item.id, item]));
}
