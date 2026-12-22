import { liveUniqueEntries } from './entries';
import { addMinor, subtractMinor, type Minor } from './money';
import type { Account, Entry, UUID } from './types';

/**
 * Account balance = initial balance + every live entry that moved money in or out
 * of the account, across ALL ledgers this device can see. A family-ledger entry I
 * paid with my credit card lowers my card balance even though the entry lives in
 * the family ledger. Nothing is stored; this is recomputed from entries each time.
 *
 * Entries in another currency than the account are ignored (multi-currency is
 * out of scope; the repository already refuses to create them).
 */
export function accountBalances(accounts: readonly Account[], entries: Iterable<Entry>): Map<UUID, Minor> {
  const balances = new Map<UUID, Minor>();
  const currencyOf = new Map<UUID, string>();
  for (const account of accounts) {
    balances.set(account.id, account.initialBalanceMinor);
    currencyOf.set(account.id, account.currency);
  }

  const apply = (accountId: UUID | null, currency: string, delta: (balance: Minor) => Minor) => {
    if (accountId === null) return;
    const balance = balances.get(accountId);
    if (balance === undefined || currencyOf.get(accountId) !== currency) return;
    balances.set(accountId, delta(balance));
  };

  for (const entry of liveUniqueEntries(entries)) {
    const amount = entry.amountMinor;
    switch (entry.type) {
      case 'expense':
        apply(entry.accountId, entry.currency, (b) => subtractMinor(b, amount));
        break;
      case 'income':
        apply(entry.accountId, entry.currency, (b) => addMinor(b, amount));
        break;
      case 'transfer':
        apply(entry.accountId, entry.currency, (b) => subtractMinor(b, amount));
        apply(entry.toAccountId, entry.currency, (b) => addMinor(b, amount));
        break;
    }
  }
  return balances;
}

export function accountBalance(account: Account, entries: Iterable<Entry>): Minor {
  return accountBalances([account], entries).get(account.id) ?? account.initialBalanceMinor;
}

/**
 * The initial balance that makes the account's CURRENT balance equal `target`, given
 * its entries. Editing an account asks "how much is in it now?", never "how much was
 * in it when you started"; entries are left untouched.
 */
export function initialBalanceForTarget(account: Account, entries: Iterable<Entry>, target: Minor): Minor {
  const movement = subtractMinor(accountBalance(account, entries), account.initialBalanceMinor);
  return subtractMinor(target, movement);
}

export interface NetWorth {
  /** Sum of positive balances (cash, debit, e-wallet in credit). */
  assets: Minor;
  /** Sum of negative balances as a negative number (credit card debt). */
  liabilities: Minor;
  net: Minor;
}

/** Net worth over the given accounts (pass non-archived ones for the overview). */
export function netWorth(accounts: readonly Account[], balances: ReadonlyMap<UUID, Minor>): NetWorth {
  let assets = 0;
  let liabilities = 0;
  for (const account of accounts) {
    const balance = balances.get(account.id) ?? account.initialBalanceMinor;
    if (balance >= 0) assets = addMinor(assets, balance);
    else liabilities = addMinor(liabilities, balance);
  }
  return { assets, liabilities, net: addMinor(assets, liabilities) };
}
