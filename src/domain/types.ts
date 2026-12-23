import type { Minor } from './money';

/**
 * Domain records. These are plain values: the persistence layer stores them as-is
 * in IndexedDB, and backups serialise them as JSON.
 *
 * Three independent dimensions describe every entry:
 *   Ledger  = who can see it, Account = where the money came from, Member = who paid / recorded.
 * References that may cross ledgers (account, category) are UUIDs plus a display-name
 * snapshot, never object links, so a missing target can always fall back to the snapshot.
 *
 * Timestamps are ISO-8601 UTC strings (e.g. "2026-12-21T04:40:00.000Z").
 */
export type UUID = string;
export type IsoDateTime = string;

export type AccountType = 'cash' | 'debitCard' | 'creditCard' | 'eWallet';
export type CategoryKind = 'expense' | 'income';
export type EntryType = 'expense' | 'income' | 'transfer';

/**
 * Payer and creator saved on every entry. The app has one user; the fields stay so
 * that existing data and backups keep their shape.
 */
export const SELF_MEMBER_ID = 'self';
export const SELF_PAYER_NAME = '我';

export interface Ledger {
  id: UUID;
  name: string;
  kind: 'personal';
  baseCurrency: string;
  themeColor: string;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface Account {
  id: UUID;
  ledgerId: UUID;
  name: string;
  type: AccountType;
  initialBalanceMinor: Minor;
  currency: string;
  /** Accounts are archived, never deleted, so entries can always resolve them. */
  isArchived: boolean;
  sortOrder: number;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface Category {
  id: UUID;
  ledgerId: UUID;
  kind: CategoryKind;
  /** Stable key for preset categories ("groceries"); null for user-made ones. */
  presetKey: string | null;
  name: string;
  /** Icon key from the app's icon set. */
  icon: string;
  /** Empty string = let the UI pick (the chosen design shades categories by rank). */
  colorHex: string;
  sortOrder: number;
  isHidden: boolean;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface Entry {
  id: UUID;
  ledgerId: UUID;
  type: EntryType;
  /** Always positive; the direction comes from `type`. */
  amountMinor: Minor;
  currency: string;
  /** Null for transfers. */
  categoryId: UUID | null;
  accountId: UUID;
  accountNameSnapshot: string;
  /** Transfers only. */
  toAccountId: UUID | null;
  toAccountNameSnapshot: string | null;
  payerMemberId: string;
  payerNameSnapshot: string;
  createdByMemberId: string;
  occurredAt: IsoDateTime;
  note: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  /** Soft delete: set instead of removing the record. */
  deletedAt: IsoDateTime | null;
  deletedByMemberId: string | null;
}

export interface Budget {
  id: UUID;
  ledgerId: UUID;
  /** "2026-12" */
  month: string;
  /** Null = whole-ledger budget. */
  categoryId: UUID | null;
  amountMinor: Minor;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export type RecurringFrequency = 'weekly' | 'monthly' | 'yearly';
/** auto: recorded on the day. confirm: waits on the 账单 page until 记下 or skipped. */
export type RecurringMode = 'auto' | 'confirm';

/** A bill that repeats (rent, broadband, salary): see domain/recurring.ts. */
export interface Recurring {
  id: UUID;
  ledgerId: UUID;
  type: 'expense' | 'income';
  amountMinor: Minor;
  categoryId: UUID;
  accountId: UUID;
  /** The bill's name; also the note of every entry it makes. */
  name: string;
  frequency: RecurringFrequency;
  /** First due day (UTC+8 date). Also fixes the weekday, day of month or day of year. */
  startDate: string;
  /** Last day it may fall on; null = repeats for ever. */
  endDate: string | null;
  mode: RecurringMode;
  /** Latest due day already recorded or skipped; null before the first. */
  handledThrough: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export function isLive(entry: Pick<Entry, 'deletedAt'>): boolean {
  return entry.deletedAt === null;
}
