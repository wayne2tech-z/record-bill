import { buildSampleData } from '../domain/sampleData';
import { SEED_CASH_ACCOUNT_ID } from '../domain/seed';
import { APP_TIME_ZONE } from '../domain/time';
import type { UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';

/**
 * Writes the sample accounts and entries into a ledger and returns every id it
 * created (and how many entries), so 「清除示例数据」 can remove exactly those records.
 */
export async function loadSampleData(ctx: RepoContext, ledgerId: UUID): Promise<{ ids: UUID[]; entries: number }> {
  const { db } = ctx;
  return db.transaction('rw', [db.ledgers, db.accounts, db.categories, db.entries], async () => {
    const ledger = await db.ledgers.get(ledgerId);
    if (!ledger) throw new RepoError('ledger-not-found');
    const accounts = await db.accounts.where('ledgerId').equals(ledgerId).toArray();
    const cash = accounts.find((a) => a.id === SEED_CASH_ACCOUNT_ID && !a.isArchived) ?? accounts.find((a) => !a.isArchived);
    if (!cash) throw new RepoError('no-active-account');
    const sample = buildSampleData({
      ledgerId,
      currency: ledger.baseCurrency,
      categories: await db.categories.where('ledgerId').equals(ledgerId).toArray(),
      cashAccount: cash,
      now: ctx.now(),
      timeZone: APP_TIME_ZONE,
      newId: ctx.newId,
    });
    await db.accounts.bulkAdd(sample.accounts);
    await db.entries.bulkAdd(sample.entries);
    return { ids: [...sample.accounts.map((a) => a.id), ...sample.entries.map((e) => e.id)], entries: sample.entries.length };
  });
}

export interface ClearSummary {
  entries: number;
  accounts: number;
  /** Sample accounts kept because the user recorded real entries on them. */
  keptAccounts: UUID[];
}

/**
 * Physically removes the sample records (soft delete would leave them in backups).
 * A sample account that a non-sample entry uses is kept, so no entry is orphaned.
 */
export async function clearSampleData(ctx: RepoContext, ids: readonly UUID[]): Promise<ClearSummary> {
  const { db } = ctx;
  const sampleIds = new Set(ids);
  return db.transaction('rw', [db.accounts, db.entries], async () => {
    // As few requests as possible: per-key reads of ~140 ids took seconds in WebKit.
    // The sample accounts are found among the (few) accounts; every other id is an
    // entry, removed in one bulk delete (ids that are already gone are ignored).
    const accountIds = (await db.accounts.toArray()).map((a) => a.id).filter((id) => sampleIds.has(id));
    const entryIds = [...sampleIds].filter((id) => !accountIds.includes(id));
    await db.entries.bulkDelete(entryIds);

    const kept: UUID[] = [];
    const removable: UUID[] = [];
    for (const id of accountIds) {
      const used =

        (await db.entries.where('accountId').equals(id).count()) + (await db.entries.where('toAccountId').equals(id).count());
      if (used > 0) kept.push(id);
      else removable.push(id);
    }
    await db.accounts.bulkDelete(removable);
    return { entries: entryIds.length, accounts: removable.length, keptAccounts: kept };
  });
}
