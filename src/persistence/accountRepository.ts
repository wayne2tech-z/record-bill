import { assertMinor } from '../domain/money';
import type { Account, AccountType, UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';

export interface NewAccountInput {
  ledgerId: UUID;
  name: string;
  type: AccountType;
  initialBalanceMinor: number;
}

export type AccountChanges = Partial<Pick<Account, 'name' | 'type' | 'initialBalanceMinor'>>;

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new RepoError('account-name-empty');
  return trimmed;
}

export async function addAccount(ctx: RepoContext, input: NewAccountInput): Promise<Account> {
  const { db } = ctx;
  return db.transaction('rw', [db.ledgers, db.accounts], async () => {
    const ledger = await db.ledgers.get(input.ledgerId);
    if (!ledger) throw new RepoError('ledger-not-found');
    // Accounts are personal: they decide whose money moved, never who can see it.
    if (ledger.kind !== 'personal') throw new RepoError('accounts-only-in-personal-ledger');
    const siblings = await db.accounts.where('ledgerId').equals(ledger.id).toArray();
    const now = ctx.now();
    const account: Account = {
      id: ctx.newId(),
      ledgerId: ledger.id,
      name: cleanName(input.name),
      type: input.type,
      initialBalanceMinor: assertMinor(input.initialBalanceMinor, 'initial balance'),
      currency: ledger.baseCurrency,
      isArchived: false,
      sortOrder: siblings.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0),
      createdAt: now,
      updatedAt: now,
    };
    await db.accounts.add(account);
    return account;
  });
}

export async function updateAccount(ctx: RepoContext, id: UUID, changes: AccountChanges): Promise<Account> {
  const { db } = ctx;
  return db.transaction('rw', db.accounts, async () => {
    const current = await db.accounts.get(id);
    if (!current) throw new RepoError('account-not-found');
    const updated: Account = {
      ...current,
      name: changes.name !== undefined ? cleanName(changes.name) : current.name,
      type: changes.type ?? current.type,
      initialBalanceMinor:
        changes.initialBalanceMinor !== undefined
          ? assertMinor(changes.initialBalanceMinor, 'initial balance')
          : current.initialBalanceMinor,
      updatedAt: ctx.now(),
    };
    await db.accounts.put(updated);
    return updated;
  });
}

/** Accounts are never deleted (entries reference them by id); archive hides them instead. */
export async function setAccountArchived(ctx: RepoContext, id: UUID, isArchived: boolean): Promise<void> {
  const changed = await ctx.db.accounts.update(id, { isArchived, updatedAt: ctx.now() });
  if (changed === 0) throw new RepoError('account-not-found');
}

export async function reorderAccounts(ctx: RepoContext, orderedIds: readonly UUID[]): Promise<void> {
  const { db } = ctx;
  const now = ctx.now();
  await db.transaction('rw', db.accounts, async () => {
    for (const [index, id] of orderedIds.entries()) {
      await db.accounts.update(id, { sortOrder: index, updatedAt: now });
    }
  });
}

export async function listAccounts(ctx: RepoContext, ledgerId: UUID): Promise<Account[]> {
  const accounts = await ctx.db.accounts.where('ledgerId').equals(ledgerId).toArray();
  return accounts.sort((a, b) => a.sortOrder - b.sortOrder);
}
