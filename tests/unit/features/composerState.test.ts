import { describe, expect, it } from 'vitest';
import type { KeypadKey } from '../../../src/domain/amountInput';
import {
  composerReducer,
  draftFromEntry,
  draftToInput,
  newDraft,
  saveBlocker,
  selectedCategory,
  type ComposerAction,
  type ComposerDraft,
} from '../../../src/features/entries/composerState';
import { capsuleHeight } from '../../../src/shared/capsule';
import { dateLabel, monthLabel, relativeDayLabel, weekdayLabel, whenLabel } from '../../../src/shared/format';
import { ACCOUNTS, CASH, categoryId, CREDIT, DEBIT, DECEMBER, LEDGER, TNG } from '../domain/fixtures';

const NOW = '2026-12-21T04:40:00.000Z'; // 12:40 in UTC+8
const DINING = categoryId('dining');
const SALARY = categoryId('salary');

function run(draft: ComposerDraft, ...actions: ComposerAction[]): ComposerDraft {
  return actions.reduce((d, a) => composerReducer(d, a, 2), draft);
}
const keys = (...ks: KeypadKey[]): ComposerAction[] => ks.map((key) => ({ kind: 'key', key }));

describe('new draft', () => {
  it('starts now in UTC+8, on the last-used account, with no category', () => {
    const draft = newDraft(NOW, ACCOUNTS, TNG.id);
    expect(draft).toMatchObject({ type: 'expense', amountText: '', date: '2026-12-21', time: '12:40', accountId: TNG.id });
    expect(selectedCategory(draft)).toBeNull();
  });

  it('falls back to the first active account when the last one is gone or archived', () => {
    expect(newDraft(NOW, ACCOUNTS, 'deleted').accountId).toBe(CASH.id);
    const archivedCash = ACCOUNTS.map((a) => (a.id === CASH.id ? { ...a, isArchived: true } : a));
    expect(newDraft(NOW, archivedCash, CASH.id).accountId).toBe(DEBIT.id);
    expect(newDraft(NOW, [], null).accountId).toBeNull();
  });
});

describe('the 3-tap path', () => {
  it('cannot save until there is an amount and a category, then produces a valid input', () => {
    let draft = newDraft(NOW, ACCOUNTS, CASH.id);
    expect(saveBlocker(draft, 2)).toBe('amount');
    draft = run(draft, ...keys('1', '2', '.', '5'));
    expect(saveBlocker(draft, 2)).toBe('category');
    draft = run(draft, { kind: 'category', id: DINING });
    expect(saveBlocker(draft, 2)).toBeNull();
    expect(draftToInput(draft, LEDGER.id, 2)).toEqual({
      ledgerId: LEDGER.id,
      type: 'expense',
      amountMinor: 1250,
      categoryId: DINING,
      accountId: CASH.id,
      toAccountId: null,
      occurredAt: NOW.replace('04:40', '04:40'),
      note: '',
    });
  });

  it('treats "0." as no amount yet', () => {
    const draft = run(newDraft(NOW, ACCOUNTS, CASH.id), ...keys('0', '.'), { kind: 'category', id: DINING });
    expect(saveBlocker(draft, 2)).toBe('amount');
  });
});

describe('switching type', () => {
  it('remembers the category picked for each kind', () => {
    const draft = run(
      newDraft(NOW, ACCOUNTS, CASH.id),
      { kind: 'category', id: DINING },
      { kind: 'type', type: 'income', accounts: ACCOUNTS },
    );
    expect(selectedCategory(draft)).toBeNull();
    const back = run(draft, { kind: 'category', id: SALARY }, { kind: 'type', type: 'expense', accounts: ACCOUNTS });
    expect(selectedCategory(back)).toBe(DINING);
  });

  it('picks a different target account for transfers and ignores category taps', () => {
    const draft = run(newDraft(NOW, ACCOUNTS, DEBIT.id), { kind: 'type', type: 'transfer', accounts: ACCOUNTS });
    expect(draft.toAccountId).toBe(CASH.id);
    expect(run(draft, { kind: 'category', id: DINING })).toEqual(draft);
    const ready = run(draft, ...keys('5', '0'));
    expect(saveBlocker(ready, 2)).toBeNull();
    expect(draftToInput(ready, LEDGER.id, 2)).toMatchObject({ type: 'transfer', categoryId: null, accountId: DEBIT.id, toAccountId: CASH.id });
  });

  it('swaps accounts instead of allowing the same account on both sides', () => {
    const draft = run(newDraft(NOW, ACCOUNTS, DEBIT.id), { kind: 'type', type: 'transfer', accounts: ACCOUNTS });
    const swapped = run(draft, { kind: 'toAccount', id: DEBIT.id });
    expect([swapped.accountId, swapped.toAccountId]).toEqual([CASH.id, DEBIT.id]);
    const swappedBack = run(swapped, { kind: 'account', id: DEBIT.id });
    expect([swappedBack.accountId, swappedBack.toAccountId]).toEqual([DEBIT.id, CASH.id]);
  });

  it('drops the transfer target when saving as an expense', () => {
    const draft = run(
      newDraft(NOW, ACCOUNTS, DEBIT.id),
      { kind: 'type', type: 'transfer', accounts: ACCOUNTS },
      { kind: 'type', type: 'expense', accounts: ACCOUNTS },
      { kind: 'category', id: DINING },
      ...keys('9'),
    );
    expect(draftToInput(draft, LEDGER.id, 2).toAccountId).toBeNull();
  });
});

describe('editing', () => {
  it('round-trips an existing entry through the draft', () => {
    const lunch = DECEMBER[0];
    if (!lunch) throw new Error('fixture empty');
    const draft = draftFromEntry(lunch, 2);
    expect(draft).toMatchObject({ amountText: '9.5', date: '2026-12-21', time: '12:15', note: '午餐 椰浆饭' });
    const input = draftToInput(draft, lunch.ledgerId, 2);
    expect(input).toMatchObject({
      amountMinor: lunch.amountMinor,
      categoryId: lunch.categoryId,
      accountId: lunch.accountId,
      occurredAt: lunch.occurredAt,
    });
  });

  it('keeps the time the user picked, in UTC+8', () => {
    const draft = run(newDraft(NOW, ACCOUNTS, CREDIT.id), { kind: 'when', date: '2026-12-20', time: '23:30' });
    expect(draftToInput({ ...draft, amountText: '1' }, LEDGER.id, 2).occurredAt).toBe('2026-12-20T15:30:00.000Z');
  });
});

describe('labels and capsule', () => {
  it('formats days relative to today', () => {
    expect(relativeDayLabel('2026-12-21', '2026-12-21')).toBe('今天');
    expect(relativeDayLabel('2026-12-20', '2026-12-21')).toBe('昨天');
    expect(relativeDayLabel('2026-12-31', '2027-01-01')).toBe('昨天');
    expect(relativeDayLabel('2026-12-19', '2026-12-21')).toBe('12月19日');
    expect(dateLabel('2025-12-19', '2026-12-21')).toBe('2025年12月19日');
    expect(whenLabel('2026-12-21', '12:40', '2026-12-21')).toBe('今天 12:40');
    expect(weekdayLabel('2026-12-21')).toBe('周一');
    expect(monthLabel('2026-12')).toBe('2026年12月');
  });

  it('sizes capsules by the log of the amount, clamped', () => {
    expect(capsuleHeight(650)).toBe(30); // RM 6.50
    expect(capsuleHeight(1800)).toBe(44); // RM 18.00
    expect(capsuleHeight(12900)).toBe(69); // RM 129.00
    expect(capsuleHeight(150000)).toBe(101); // RM 1,500
    expect(capsuleHeight(1)).toBe(6); // tiny amounts never vanish
    expect(capsuleHeight(10 ** 12)).toBe(120);
  });
});
