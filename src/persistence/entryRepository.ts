import { assertPositiveMinor } from '../domain/money';
import { isLive, type Entry, type EntryType, type IsoDateTime, type UUID } from '../domain/types';
import { validateEntryDraft, type EntryDraft } from '../domain/validation';
import { RepoError, type RepoContext } from './context';

export interface NewEntryInput {
  ledgerId: UUID;
  type: EntryType;
  amountMinor: number;
  categoryId: UUID | null;
  accountId: UUID;
  toAccountId?: UUID | null;
  occurredAt: IsoDateTime;
  note?: string | null;
}

export type EntryChanges = Partial<Omit<NewEntryInput, 'ledgerId'>>;

function cleanNote(note: string | null | undefined): string | null {
  const trimmed = note?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Looks up everything a draft refers to and runs the domain rules; throws on problems. */
async function checkDraft(ctx: RepoContext, draft: EntryDraft, allowArchivedAccounts: boolean) {
  const { db } = ctx;
  const [ledger, account, toAccount, category] = await Promise.all([
    db.ledgers.get(draft.ledgerId),
    db.accounts.get(draft.accountId),
    draft.toAccountId === null ? Promise.resolve(undefined) : db.accounts.get(draft.toAccountId),
    draft.categoryId === null ? Promise.resolve(undefined) : db.categories.get(draft.categoryId),
  ]);
  const problems = validateEntryDraft(draft, { ledger, account, toAccount, category, allowArchivedAccounts });
  if (problems.length) throw new RepoError('invalid-entry', problems);
  // validateEntryDraft guarantees these exist when there are no problems.
  if (!ledger || !account) throw new RepoError('invalid-entry');
  return { ledger, account, toAccount };
}

export async function addEntry(ctx: RepoContext, input: NewEntryInput): Promise<Entry> {
  const { db } = ctx;
  const draft: EntryDraft = {
    ledgerId: input.ledgerId,
    type: input.type,
    amountMinor: input.amountMinor,
    // The composer may still hold the category picked before switching to 转账; drop it.
    // A stray toAccountId on a non-transfer is passed through so validation reports it.
    categoryId: input.type === 'transfer' ? null : input.categoryId,
    accountId: input.accountId,
    toAccountId: input.toAccountId ?? null,
  };
  return db.transaction('rw', [db.ledgers, db.accounts, db.categories, db.entries], async () => {
    const { ledger, account, toAccount } = await checkDraft(ctx, draft, false);
    const now = ctx.now();
    const entry: Entry = {
      id: ctx.newId(),
      ledgerId: ledger.id,
      type: draft.type,
      amountMinor: assertPositiveMinor(draft.amountMinor),
      currency: ledger.baseCurrency,
      categoryId: draft.categoryId,
      accountId: account.id,
      accountNameSnapshot: account.name,
      toAccountId: toAccount?.id ?? null,
      toAccountNameSnapshot: toAccount?.name ?? null,
      payerMemberId: ctx.memberId,
      payerNameSnapshot: ctx.memberName(),
      createdByMemberId: ctx.memberId,
      occurredAt: input.occurredAt,
      note: cleanNote(input.note),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletedByMemberId: null,
    };
    await db.entries.add(entry);
    return entry;
  });
}

export async function updateEntry(ctx: RepoContext, id: UUID, changes: EntryChanges): Promise<Entry> {
  const { db } = ctx;
  return db.transaction('rw', [db.ledgers, db.accounts, db.categories, db.entries], async () => {
    const current = await db.entries.get(id);
    if (!current || !isLive(current)) throw new RepoError('entry-not-found');
    const type = changes.type ?? current.type;
    const draft: EntryDraft = {
      ledgerId: current.ledgerId,
      type,
      amountMinor: changes.amountMinor ?? current.amountMinor,
      categoryId: type === 'transfer' ? null : changes.categoryId !== undefined ? changes.categoryId : current.categoryId,
      accountId: changes.accountId ?? current.accountId,
      toAccountId:
        type === 'transfer' ? (changes.toAccountId !== undefined ? changes.toAccountId : current.toAccountId) : null,
    };
    // Keeping an archived account that the entry already used is fine; switching to one is not.
    const keepsArchived = draft.accountId === current.accountId && draft.toAccountId === current.toAccountId;
    const { account, toAccount } = await checkDraft(ctx, draft, keepsArchived);
    const updated: Entry = {
      ...current,
      type,
      amountMinor: draft.amountMinor,
      categoryId: draft.categoryId,
      accountId: account.id,
      accountNameSnapshot: account.name,
      toAccountId: toAccount?.id ?? null,
      toAccountNameSnapshot: toAccount?.name ?? null,
      occurredAt: changes.occurredAt ?? current.occurredAt,
      note: changes.note !== undefined ? cleanNote(changes.note) : current.note,
      updatedAt: ctx.now(),
    };
    await db.entries.put(updated);
    return updated;
  });
}

/** Soft delete: the record stays so it can be undone (and, later, synced as a tombstone). */
export async function softDeleteEntry(ctx: RepoContext, id: UUID): Promise<void> {
  const { db } = ctx;
  await db.transaction('rw', db.entries, async () => {
    const current = await db.entries.get(id);
    if (!current) throw new RepoError('entry-not-found');
    if (!isLive(current)) return; // already deleted: deleting again is a no-op
    const now = ctx.now();
    await db.entries.update(id, { deletedAt: now, deletedByMemberId: ctx.memberId, updatedAt: now });
  });
}

/** Undo of softDeleteEntry. */
export async function restoreEntry(ctx: RepoContext, id: UUID): Promise<void> {
  const { db } = ctx;
  await db.transaction('rw', db.entries, async () => {
    const current = await db.entries.get(id);
    if (!current) throw new RepoError('entry-not-found');
    if (isLive(current)) return;
    await db.entries.update(id, { deletedAt: null, deletedByMemberId: null, updatedAt: ctx.now() });
  });
}

/** Physically removes entries soft-deleted before `cutoff`. Returns how many were removed. */
export async function purgeDeletedEntries(ctx: RepoContext, cutoff: IsoDateTime): Promise<number> {
  const { db } = ctx;
  // Only non-null deletedAt values are in the index, so this never touches live entries.
  const expired = () => db.entries.where('deletedAt').below(cutoff).primaryKeys();
  // Runs at every launch and usually finds nothing: look first, read-only (cheap), and open
  // a read-write transaction only when there is something to remove.
  if ((await expired()).length === 0) return 0;
  return db.transaction('rw', db.entries, async () => {
    const ids = await expired();
    await db.entries.bulkDelete(ids);
    return ids.length;
  });
}

/**
 * Live entries of a ledger, newest first: all of them, or only those at or after `since`.
 * Stored times are ISO UTC strings, which sort as text in time order (backup import enforces
 * the format), so `since` works as an index bound.
 */
export async function listLiveEntries(ctx: RepoContext, ledgerId: UUID, since: IsoDateTime | null = null): Promise<Entry[]> {
  const entries = await ctx.db.entries
    .where('[ledgerId+occurredAt]')
    .between([ledgerId, since ?? ''], [ledgerId, '\uffff'], true, true)
    .toArray();
  // Read oldest-first and flip in memory: one bulk read, where Dexie's .reverse() would
  // walk a cursor record by record. Same order, ties included.
  return entries.reverse().filter(isLive);
}

/** When the ledger's oldest live entry happened, or null without entries; reads only as far as that one. */
export async function firstLiveEntryAt(ctx: RepoContext, ledgerId: UUID): Promise<IsoDateTime | null> {
  const first = await ctx.db.entries
    .where('[ledgerId+occurredAt]')
    .between([ledgerId, ''], [ledgerId, '\uffff'], true, true)
    .filter(isLive)
    .first();
  return first?.occurredAt ?? null;
}

/** Every live entry the device can see, across ledgers (account balances need all of them). */
export async function listAllLiveEntries(ctx: RepoContext): Promise<Entry[]> {
  return (await ctx.db.entries.toArray()).filter(isLive);
}
