import { describe, expect, it } from 'vitest';
import { accountBalance, accountBalances, initialBalanceForTarget, netWorth } from '../../../src/domain/balances';
import { ACCOUNTS, CASH, CREDIT, DEBIT, DECEMBER, entry, TNG } from './fixtures';

describe('account balances', () => {
  it('matches the spec balances after December', () => {
    const balances = accountBalances(ACCOUNTS, DECEMBER);
    expect(Object.fromEntries(balances)).toEqual({
      [CASH.id]: 23050, // RM 230.50
      [DEBIT.id]: 482015, // RM 4,820.15
      [CREDIT.id]: -124530, // owes RM 1,245.30
      [TNG.id]: 5680, // RM 56.80
    });
  });

  it('applies transfers to both accounts and ignores deleted entries', () => {
    const transfer = DECEMBER.find((e) => e.type === 'transfer');
    if (!transfer) throw new Error('fixture has no transfer');
    const without = DECEMBER.filter((e) => e !== transfer);
    const before = accountBalances(ACCOUNTS, without);
    const after = accountBalances(ACCOUNTS, DECEMBER);
    expect((before.get(DEBIT.id) ?? 0) - (after.get(DEBIT.id) ?? 0)).toBe(10000);
    expect((after.get(TNG.id) ?? 0) - (before.get(TNG.id) ?? 0)).toBe(10000);
    // The deleted RM 50 dining entry on cash is not applied.
    expect(after.get(CASH.id)).toBe(23050);
  });

  it('counts a family-ledger entry I paid with my credit card', () => {
    const groceriesForFamily = entry('expense', 20000, '2026-12-21 18:00', {
      ledgerId: 'family-ledger',
      categoryId: 'family-groceries',
      accountId: CREDIT.id,
      accountNameSnapshot: '小明的信用卡',
      note: '给家里买菜',
    });
    expect(accountBalance(CREDIT, [...DECEMBER, groceriesForFamily])).toBe(-124530 - 20000);
  });

  it('counts an entry once even if it exists in two ledgers mid-move', () => {
    const lunch = entry('expense', 1200, '2026-12-21 13:00', { category: 'dining', accountId: CASH.id });
    const movedCopy = { ...lunch, ledgerId: 'family-ledger', updatedAt: '2026-12-21T06:00:00.000Z' };
    expect(accountBalance(CASH, [lunch, movedCopy])).toBe(CASH.initialBalanceMinor - 1200);
  });

  it('ignores entries for unknown accounts or in another currency', () => {
    const elsewhere = entry('expense', 999, '2026-12-21 13:00', { accountId: 'someone-elses-card' });
    const yen = entry('expense', 999, '2026-12-21 13:00', { accountId: CASH.id, currency: 'JPY' });
    expect(accountBalance(CASH, [elsewhere, yen])).toBe(CASH.initialBalanceMinor);
  });

  it('finds the initial balance that yields a target current balance', () => {
    // Debit card is RM 4,820.15 after December; the user says it really holds RM 4,800.00.
    const initial = initialBalanceForTarget(DEBIT, DECEMBER, 480000);
    expect(accountBalance({ ...DEBIT, initialBalanceMinor: initial }, DECEMBER)).toBe(480000);
    // Credit card: "I owe RM 1,000.00" is a target of -100000.
    const creditInitial = initialBalanceForTarget(CREDIT, DECEMBER, -100000);
    expect(accountBalance({ ...CREDIT, initialBalanceMinor: creditInitial }, DECEMBER)).toBe(-100000);
    // No entries: the initial balance simply is the target.
    expect(initialBalanceForTarget(CASH, [], 1234)).toBe(1234);
  });

  it('splits net worth into assets and liabilities', () => {
    const balances = accountBalances(ACCOUNTS, DECEMBER);
    expect(netWorth(ACCOUNTS, balances)).toEqual({ assets: 510745, liabilities: -124530, net: 386215 });
  });
});
