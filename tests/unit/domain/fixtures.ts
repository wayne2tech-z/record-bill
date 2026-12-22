import { buildPersonalSeed } from '../../../src/domain/seed';
import { APP_TIME_ZONE } from '../../../src/domain/time';
import type { Account, AccountType, Category, Entry, EntryType } from '../../../src/domain/types';

/**
 * The December 2026 ledger from design/spec.md, rebuilt as records, so tests check
 * the exact numbers the UI will show. App time zone: UTC+8.
 */
export const TZ = APP_TIME_ZONE;
const NOW = '2026-12-21T04:40:00.000Z';

const seed = buildPersonalSeed('2026-12-01T00:00:00.000Z');
export const LEDGER = seed.ledger;
export const CATEGORIES: Category[] = seed.categories;

export function categoryId(presetKey: string): string {
  const category = CATEGORIES.find((c) => c.presetKey === presetKey);
  if (!category) throw new Error(`no preset ${presetKey}`);
  return category.id;
}

function account(id: string, name: string, type: AccountType, initialBalanceMinor: number, sortOrder: number): Account {
  return {
    id,
    ledgerId: LEDGER.id,
    name,
    type,
    initialBalanceMinor,
    currency: 'MYR',
    isArchived: false,
    sortOrder,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
}

// Initial balances chosen so that after December the balances match the spec.
export const CASH = account('acc-cash', '现金', 'cash', 24650, 0);
export const DEBIT = account('acc-debit', 'Maybank 借记卡', 'debitCard', 37770, 1);
export const CREDIT = account('acc-credit', 'Maybank 信用卡', 'creditCard', -29990, 2);
export const TNG = account('acc-tng', "Touch 'n Go", 'eWallet', 15050, 3);
export const ACCOUNTS = [CASH, DEBIT, CREDIT, TNG];

let counter = 0;

/** Builds an entry; `localTime` is Malaysia local time "2026-12-21 12:15". */
export function entry(
  type: EntryType,
  amountMinor: number,
  localTime: string,
  options: Partial<Entry> & { category?: string } = {},
): Entry {
  const { category, ...rest } = options;
  const occurredAt = new Date(`${localTime.replace(' ', 'T')}:00+08:00`).toISOString();
  counter += 1;
  const acc = ACCOUNTS.find((a) => a.id === (rest.accountId ?? CASH.id));
  return {
    id: `entry-${String(counter).padStart(4, '0')}`,
    ledgerId: LEDGER.id,
    type,
    amountMinor,
    currency: 'MYR',
    categoryId: type === 'transfer' ? null : category ? categoryId(category) : null,
    accountId: CASH.id,
    accountNameSnapshot: acc?.name ?? '',
    toAccountId: null,
    toAccountNameSnapshot: null,
    payerMemberId: 'self',
    payerNameSnapshot: '我',
    createdByMemberId: 'self',
    occurredAt,
    note: null,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    deletedAt: null,
    deletedByMemberId: null,
    ...rest,
  };
}

const at = (accountId: string, note: string | null = null) => ({ accountId, note });

export const DECEMBER: Entry[] = [
  // Listed on the 账单 screen (spec).
  entry('expense', 950, '2026-12-21 12:15', { category: 'dining', ...at(CASH.id, '午餐 椰浆饭') }),
  entry('expense', 1800, '2026-12-21 08:40', { category: 'transport', ...at(TNG.id, 'Grab 上班') }),
  entry('expense', 3600, '2026-12-20 19:30', { category: 'entertainment', ...at(CREDIT.id, '电影《长夜》') }),
  entry('expense', 12640, '2026-12-20 16:05', { category: 'groceries', ...at(DEBIT.id, "Lotus's 买菜") }),
  entry('expense', 650, '2026-12-20 09:10', { category: 'dining', ...at(CASH.id, '早餐 Roti canai') }),
  entry('expense', 8800, '2026-12-19 20:20', { category: 'dining', ...at(CREDIT.id, '晚餐 火锅') }),
  entry('expense', 1280, '2026-12-19 15:45', { category: 'shopping', ...at(TNG.id, '7-Eleven 零食') }),
  entry('expense', 12900, '2026-12-18 18:00', { category: 'telecom', ...at(DEBIT.id, 'Unifi 宽带') }),
  entry('expense', 1290, '2026-12-18 08:30', { category: 'dining', ...at(TNG.id, '咖啡') }),
  // The rest of the month, one record per category so category totals match the spec.
  entry('expense', 62540, '2026-12-10 13:00', { category: 'dining', ...at(CREDIT.id) }),
  entry('expense', 15000, '2026-12-09 09:00', { category: 'transport', ...at(TNG.id) }),
  entry('expense', 10000, '2026-12-08 21:00', { category: 'entertainment', ...at(CREDIT.id) }),
  entry('expense', 35980, '2026-12-07 11:00', { category: 'groceries', ...at(DEBIT.id) }),
  entry('expense', 9600, '2026-12-06 15:00', { category: 'shopping', ...at(CREDIT.id) }),
  entry('expense', 150000, '2026-12-01 10:00', { category: 'housing', ...at(DEBIT.id, '房租') }),
  entry('expense', 14235, '2026-12-15 10:00', { category: 'utilities', ...at(DEBIT.id, 'TNB 电费') }),
  entry('income', 650000, '2026-12-01 09:00', { category: 'salary', ...at(DEBIT.id, '工资') }),
  entry('income', 30000, '2026-12-12 09:00', { category: 'investment', ...at(DEBIT.id, '定存利息') }),
  // A top-up: moves money between my accounts, never counts as spending.
  entry('transfer', 10000, '2026-12-10 08:00', {
    accountId: DEBIT.id,
    accountNameSnapshot: DEBIT.name,
    toAccountId: TNG.id,
    toAccountNameSnapshot: TNG.name,
    note: 'TNG 充值',
  }),
  // Deleted today; must not count anywhere.
  entry('expense', 5000, '2026-12-21 10:00', {
    category: 'dining',
    deletedAt: NOW,
    deletedByMemberId: 'self',
    note: '记错了',
  }),
];
