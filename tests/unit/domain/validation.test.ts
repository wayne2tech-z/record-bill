import { describe, expect, it } from 'vitest';
import { buildPersonalSeed } from '../../../src/domain/seed';
import type { Account, Ledger } from '../../../src/domain/types';
import { validateEntryDraft, type EntryContext, type EntryDraft } from '../../../src/domain/validation';

const seed = buildPersonalSeed('2026-12-21T04:40:00.000Z');
const ledger = seed.ledger;
const cash = seed.accounts[0] as Account;
const card: Account = { ...cash, id: 'card', name: '信用卡', type: 'creditCard' };
const dining = seed.categories.find((c) => c.presetKey === 'dining');
const salary = seed.categories.find((c) => c.presetKey === 'salary');
const family: Ledger = { ...ledger, id: 'family', kind: 'family', name: '家庭账本' };

function ctx(overrides: Partial<EntryContext> = {}): EntryContext {
  return { ledger, account: cash, toAccount: undefined, category: dining, allowArchivedAccounts: false, ...overrides };
}

function draft(overrides: Partial<EntryDraft> = {}): EntryDraft {
  return {
    ledgerId: ledger.id,
    type: 'expense',
    amountMinor: 950,
    categoryId: dining?.id ?? null,
    accountId: cash.id,
    toAccountId: null,
    ...overrides,
  };
}

describe('validateEntryDraft', () => {
  it('accepts a normal expense', () => {
    expect(validateEntryDraft(draft(), ctx())).toEqual([]);
  });

  it('requires a positive integer amount', () => {
    expect(validateEntryDraft(draft({ amountMinor: 0 }), ctx())).toContain('amount-not-positive');
    expect(validateEntryDraft(draft({ amountMinor: -5 }), ctx())).toContain('amount-not-positive');
    expect(validateEntryDraft(draft({ amountMinor: 9.5 }), ctx())).toContain('amount-not-integer');
  });

  it('requires a category of the matching kind', () => {
    expect(validateEntryDraft(draft({ categoryId: null }), ctx())).toContain('category-required');
    expect(validateEntryDraft(draft(), ctx({ category: undefined }))).toContain('category-missing');
    expect(validateEntryDraft(draft({ categoryId: salary?.id ?? null }), ctx({ category: salary }))).toContain(
      'category-wrong-kind',
    );
    expect(
      validateEntryDraft(draft({ type: 'income', categoryId: salary?.id ?? null }), ctx({ category: salary })),
    ).toEqual([]);
  });

  it('rejects archived accounts for new entries but allows keeping them on edit', () => {
    const archived = { ...cash, isArchived: true };
    expect(validateEntryDraft(draft(), ctx({ account: archived }))).toContain('account-archived');
    expect(validateEntryDraft(draft(), ctx({ account: archived, allowArchivedAccounts: true }))).toEqual([]);
  });

  it('checks transfers', () => {
    const transfer = draft({ type: 'transfer', categoryId: null, toAccountId: card.id });
    expect(validateEntryDraft(transfer, ctx({ category: undefined, toAccount: card }))).toEqual([]);
    expect(validateEntryDraft({ ...transfer, toAccountId: null }, ctx({ category: undefined }))).toContain(
      'transfer-needs-target',
    );
    expect(validateEntryDraft({ ...transfer, toAccountId: cash.id }, ctx({ category: undefined, toAccount: cash }))).toContain(
      'transfer-same-account',
    );
    expect(validateEntryDraft({ ...transfer, categoryId: 'x' }, ctx({ toAccount: card }))).toContain('category-not-allowed');
  });

  it('never allows transfers in a family ledger', () => {
    const transfer = draft({ ledgerId: family.id, type: 'transfer', categoryId: null, toAccountId: card.id });
    expect(validateEntryDraft(transfer, ctx({ ledger: family, toAccount: card, category: undefined }))).toContain(
      'transfer-not-in-family-ledger',
    );
  });

  it('lets a family-ledger entry use my personal account', () => {
    const familyDining = dining ? { ...dining, ledgerId: family.id } : undefined;
    const problems = validateEntryDraft(draft({ ledgerId: family.id }), ctx({ ledger: family, category: familyDining }));
    expect(problems).toEqual([]);
  });

  it('rejects a personal entry using an account from another ledger', () => {
    const otherAccount = { ...cash, ledgerId: 'someone-else' };
    expect(validateEntryDraft(draft(), ctx({ account: otherAccount }))).toContain('account-other-ledger');
  });

  it('rejects a target account on non-transfers', () => {
    expect(validateEntryDraft(draft({ toAccountId: card.id }), ctx())).toContain('target-not-allowed');
  });
});
