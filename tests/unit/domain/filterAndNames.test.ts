import { describe, expect, it } from 'vitest';
import { liveEntries, signedAmount } from '../../../src/domain/entries';
import { filterEntries, isFilterEmpty } from '../../../src/domain/filter';
import { accountName, categoryName, entryTitle, indexById, toAccountName, UNKNOWN_ACCOUNT_NAME } from '../../../src/domain/names';
import { ACCOUNTS, CASH, CATEGORIES, categoryId, CREDIT, DEBIT, DECEMBER, entry, TNG } from './fixtures';

const live = liveEntries(DECEMBER);

describe('filterEntries', () => {
  it('returns everything for an empty filter', () => {
    expect(isFilterEmpty({ query: '  ' })).toBe(true);
    expect(filterEntries(live, {})).toHaveLength(live.length);
  });

  it('filters by category', () => {
    const dining = filterEntries(live, { categoryIds: [categoryId('dining')] });
    expect(dining).toHaveLength(5);
  });

  it('matches transfers on either account', () => {
    const tng = filterEntries(live, { accountIds: [TNG.id] });
    expect(tng.some((e) => e.type === 'transfer')).toBe(true);
    expect(tng.every((e) => e.accountId === TNG.id || e.toAccountId === TNG.id)).toBe(true);
  });

  it('filters by an inclusive amount range', () => {
    const range = filterEntries(live, { minAmount: 1280, maxAmount: 1800 });
    expect(range.map((e) => e.amountMinor).sort((a, b) => a - b)).toEqual([1280, 1290, 1800]);
  });

  it('searches notes and account names, case-insensitively', () => {
    expect(filterEntries(live, { query: 'grab' }).map((e) => e.note)).toEqual(['Grab 上班']);
    expect(filterEntries(live, { query: '椰浆' })).toHaveLength(1);
    expect(filterEntries(live, { query: "touch 'n" }).length).toBeGreaterThan(0);
  });

  it('combines conditions with AND', () => {
    const result = filterEntries(live, { categoryIds: [categoryId('dining')], accountIds: [CREDIT.id], minAmount: 10000 });
    expect(result.map((e) => e.amountMinor)).toEqual([62540]);
  });
});

describe('display names with snapshot fallback', () => {
  const accounts = indexById(ACCOUNTS);
  const categories = indexById(CATEGORIES);

  it('prefers the live account name, falls back to the snapshot, never blank', () => {
    const e = entry('expense', 100, '2026-12-21 12:00', { accountId: DEBIT.id, accountNameSnapshot: '旧名字' });
    expect(accountName(e, accounts)).toBe('Maybank 借记卡');
    expect(accountName(e, new Map())).toBe('旧名字');
    expect(accountName({ ...e, accountNameSnapshot: '' }, new Map())).toBe(UNKNOWN_ACCOUNT_NAME);
  });

  it('resolves the receiving account of transfers only', () => {
    const transfer = live.find((e) => e.type === 'transfer');
    if (!transfer) throw new Error('no transfer');
    expect(toAccountName(transfer, accounts)).toBe("Touch 'n Go");
    expect(toAccountName(transfer, new Map())).toBe("Touch 'n Go");
    expect(toAccountName(entry('expense', 1, '2026-12-21 12:00', { accountId: CASH.id }), accounts)).toBeNull();
  });

  it('titles a row with the note, else the category, else 转账', () => {
    const withNote = entry('expense', 100, '2026-12-21 12:00', { category: 'dining', note: '午餐' });
    const noNote = entry('expense', 100, '2026-12-21 12:00', { category: 'dining' });
    const transfer = entry('transfer', 100, '2026-12-21 12:00', { toAccountId: TNG.id });
    expect(entryTitle(withNote, categories)).toBe('午餐');
    expect(entryTitle(noNote, categories)).toBe('餐饮');
    expect(entryTitle(transfer, categories)).toBe('转账');
    expect(categoryName(noNote, new Map())).toBe('未分类');
  });
});

describe('entries helpers', () => {
  it('signs amounts by type and gives transfers no direction', () => {
    expect(signedAmount({ type: 'expense', amountMinor: 950 })).toBe(-950);
    expect(signedAmount({ type: 'income', amountMinor: 950 })).toBe(950);
    expect(signedAmount({ type: 'transfer', amountMinor: 950 })).toBe(0);
  });

  it('leaves out deleted entries and returns a new array', () => {
    const kept = entry('expense', 100, '2026-12-21 13:00');
    const deleted = entry('expense', 200, '2026-12-21 13:00', { deletedAt: '2026-12-21T06:00:00.000Z' });
    const input = [kept, deleted];
    const result = liveEntries(input);
    expect(result).toEqual([kept]);
    expect(result).not.toBe(input);
  });
});
