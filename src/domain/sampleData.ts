import { addDays, appLocalToIso, localDateKey, type DateKey } from './time';
import type { Account, AccountType, Category, Entry, EntryType, IsoDateTime, UUID } from './types';
import { SELF_MEMBER_ID, SELF_PAYER_NAME } from './types';

/**
 * 「加载示例数据」: about six weeks of a believable Kuala Lumpur month, so the lists
 * and charts have something to show. Deterministic (same input, same data) and
 * built only from categories the ledger still has. Never written automatically.
 */

export interface SampleInput {
  ledgerId: UUID;
  currency: string;
  /** The ledger's categories; presets are matched by presetKey. */
  categories: readonly Category[];
  /** The cash account to use alongside the sample accounts. */
  cashAccount: Account;
  now: IsoDateTime;
  timeZone: string;
  newId: () => UUID;
}

export interface SampleData {
  accounts: Account[];
  entries: Entry[];
}

const SAMPLE_DAYS = 42;

/** Small deterministic generator so amounts vary but tests stay stable. */
function lcg(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function buildSampleData(input: SampleInput): SampleData {
  const { ledgerId, currency, categories, cashAccount, now, timeZone, newId } = input;
  const random = lcg(20261221);
  const pick = (min: number, max: number, step = 10) => min + Math.floor((random() * (max - min)) / step) * step;

  const account = (name: string, type: AccountType, initialBalanceMinor: number, sortOrder: number): Account => ({
    id: newId(),
    ledgerId,
    name,
    type,
    initialBalanceMinor,
    currency,
    isArchived: false,
    sortOrder,
    createdAt: now,
    updatedAt: now,
  });
  const debit = account('（示例）Maybank 借记卡', 'debitCard', 300000, 101);
  const credit = account('（示例）Maybank 信用卡', 'creditCard', 0, 102);
  const wallet = account("（示例）Touch 'n Go", 'eWallet', 5000, 103);
  const accountsById = new Map([cashAccount, debit, credit, wallet].map((a) => [a.id, a]));

  const byPreset = new Map(categories.filter((c) => c.presetKey !== null).map((c) => [c.presetKey, c]));
  const entries: Entry[] = [];
  const today = localDateKey(now, timeZone);

  const add = (
    date: DateKey,
    time: string,
    type: EntryType,
    amountMinor: number,
    presetKey: string | null,
    accountId: UUID,
    note: string | null,
    toAccountId: UUID | null = null,
  ) => {
    const category = presetKey ? byPreset.get(presetKey) : undefined;
    if (type !== 'transfer' && !category) return; // the user deleted that preset: skip
    const occurredAt = appLocalToIso(date, time);
    if (occurredAt > now) return; // nothing in the future
    const from = accountsById.get(accountId);
    const to = toAccountId ? accountsById.get(toAccountId) : undefined;
    entries.push({
      id: newId(),
      ledgerId,
      type,
      amountMinor,
      currency,
      categoryId: type === 'transfer' ? null : (category?.id ?? null),
      accountId,
      accountNameSnapshot: from?.name ?? '',
      toAccountId: to?.id ?? null,
      toAccountNameSnapshot: to?.name ?? null,
      payerMemberId: SELF_MEMBER_ID,
      payerNameSnapshot: SELF_PAYER_NAME,
      createdByMemberId: SELF_MEMBER_ID,
      occurredAt,
      note,
      createdAt: occurredAt,
      updatedAt: occurredAt,
      deletedAt: null,
      deletedByMemberId: null,
    });
  };

  const breakfasts = ['早餐 Roti canai', '早餐 椰浆饭', '早餐 kaya 吐司'];
  const lunches = ['午餐 经济饭', '午餐 云吞面', '午餐 Nasi kandar', '午餐 杂菜饭'];
  for (let back = SAMPLE_DAYS; back >= 0; back--) {
    const date = addDays(today, -back);
    const day = Number(date.slice(8, 10));
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const workday = weekday >= 1 && weekday <= 5;

    if (day === 1) {
      add(date, '09:00', 'income', 650000, 'salary', debit.id, '工资');
      add(date, '10:00', 'expense', 150000, 'housing', debit.id, '房租');
    }
    if (day === 15) add(date, '10:00', 'expense', pick(11000, 16000), 'utilities', debit.id, 'TNB 电费');
    if (day === 18) add(date, '18:00', 'expense', 12900, 'telecom', debit.id, 'Unifi 宽带');
    if (day === 10) add(date, '08:00', 'transfer', 10000, null, debit.id, 'TNG 充值', wallet.id);

    add(date, '08:40', 'expense', pick(550, 900), 'dining', cashAccount.id, breakfasts[back % breakfasts.length] ?? null);
    if (workday) {
      add(date, '12:15', 'expense', pick(900, 1500), 'dining', cashAccount.id, lunches[back % lunches.length] ?? null);
      add(date, '08:10', 'expense', pick(1200, 2200), 'transport', wallet.id, 'Grab 上班');
    }
    if (back % 4 === 0) add(date, '16:05', 'expense', pick(6000, 14000), 'groceries', debit.id, "Lotus's 买菜");
    if (weekday === 6) add(date, '20:00', 'expense', pick(4500, 9500), 'dining', credit.id, '晚餐 火锅');
    if (weekday === 0 && back % 14 === 0) add(date, '19:30', 'expense', 3600, 'entertainment', credit.id, '电影');
    if (back % 9 === 3) add(date, '15:45', 'expense', pick(800, 4500), 'shopping', wallet.id, '7-Eleven 零食');
  }

  return { accounts: [debit, credit, wallet], entries };
}
