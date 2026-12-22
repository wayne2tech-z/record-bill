import type { BackupData } from '../domain/backup';
import type { RepoContext } from './context';

/** Everything on the device, including soft-deleted entries (a backup must be complete). */
export async function exportAll(ctx: RepoContext): Promise<BackupData> {
  const { db } = ctx;
  return db.transaction('r', [db.ledgers, db.accounts, db.categories, db.entries, db.budgets, db.recurrings], async () => {
    const [ledgers, accounts, categories, entries, budgets, recurrings] = await Promise.all([
      db.ledgers.toArray(),
      db.accounts.toArray(),
      db.categories.toArray(),
      db.entries.toArray(),
      db.budgets.toArray(),
      db.recurrings.toArray(),
    ]);
    return { ledgers, accounts, categories, entries, budgets, recurrings };
  });
}

export interface RestoreSummary {
  ledgers: number;
  accounts: number;
  categories: number;
  /** Live entries after the restore. */
  entries: number;
  budgets: number;
  /** Local records of the restored ledgers that were not in the backup and were removed. */
  removed: number;
}

/**
 * Makes the ledgers in the backup exactly what the backup says, in one transaction:
 * every record is written by its UUID (so the same file restored twice changes
 * nothing the second time), and records of those ledgers that the backup does not
 * contain are removed. Ledgers that are not in the backup are left alone.
 */
export async function restoreBackup(ctx: RepoContext, data: BackupData): Promise<RestoreSummary> {
  const { db } = ctx;
  return db.transaction('rw', [db.ledgers, db.accounts, db.categories, db.entries, db.budgets, db.recurrings], async () => {
    const ledgerIds = data.ledgers.map((l) => l.id);

    // Records of the restored ledgers that the backup does not contain.
    const staleIds = (existing: { id: string }[], incoming: { id: string }[]) => {
      const keep = new Set(incoming.map((r) => r.id));
      return existing.filter((r) => !keep.has(r.id)).map((r) => r.id);
    };

    await db.ledgers.bulkPut(data.ledgers);

    const staleAccounts = staleIds(await db.accounts.where('ledgerId').anyOf(ledgerIds).toArray(), data.accounts);
    await db.accounts.bulkDelete(staleAccounts);
    await db.accounts.bulkPut(data.accounts);

    const staleCategories = staleIds(await db.categories.where('ledgerId').anyOf(ledgerIds).toArray(), data.categories);
    await db.categories.bulkDelete(staleCategories);
    await db.categories.bulkPut(data.categories);

    const staleEntries = staleIds(await db.entries.where('ledgerId').anyOf(ledgerIds).toArray(), data.entries);
    await db.entries.bulkDelete(staleEntries);
    await db.entries.bulkPut(data.entries);

    const staleBudgets = staleIds(await db.budgets.where('ledgerId').anyOf(ledgerIds).toArray(), data.budgets);
    await db.budgets.bulkDelete(staleBudgets);
    await db.budgets.bulkPut(data.budgets);

    const staleRecurrings = staleIds(await db.recurrings.where('ledgerId').anyOf(ledgerIds).toArray(), data.recurrings);
    await db.recurrings.bulkDelete(staleRecurrings);
    await db.recurrings.bulkPut(data.recurrings);

    const removed = staleAccounts.length + staleCategories.length + staleEntries.length + staleBudgets.length + staleRecurrings.length;
    return {
      ledgers: data.ledgers.length,
      accounts: data.accounts.length,
      categories: data.categories.length,
      entries: data.entries.filter((e) => e.deletedAt === null).length,
      budgets: data.budgets.length,
      removed,
    };
  });
}
