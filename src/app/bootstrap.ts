import type { Ledger } from '../domain/types';
import { createRepoContext, type RepoContext } from '../persistence/context';
import { AppDB } from '../persistence/db';
import { purgeDeletedEntries } from '../persistence/entryRepository';
import { getPersonalLedger } from '../persistence/ledgerRepository';
import { MemoryStorage, PreferenceStore, type KeyValueStorage } from '../persistence/preferences';
import { ensurePersonalSeed } from '../persistence/seeder';

/** Soft-deleted entries older than this are removed for good (spec: 30 days). */
export const PURGE_AFTER_DAYS = 30;

export interface AppServices {
  ctx: RepoContext;
  prefs: PreferenceStore;
  personalLedger: Ledger;
}

function browserStorage(): KeyValueStorage {
  try {
    const probe = '__record-bill-probe__';
    localStorage.setItem(probe, probe);
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    // Private mode or blocked storage: keep working, preferences just won't persist.
    return new MemoryStorage();
  }
}

/** Opens the database and gets it ready: seed on first launch, purge old deletions. */
export async function bootstrap(options: { dbName?: string; storage?: KeyValueStorage } = {}): Promise<AppServices> {
  const prefs = new PreferenceStore(options.storage ?? browserStorage());
  const ctx = createRepoContext(new AppDB(options.dbName), () => prefs.read().displayName);

  performance.mark('rb:boot');
  await ctx.db.open();
  performance.mark('rb:db-open');
  const now = ctx.now();
  const cutoff = new Date(Date.parse(now) - PURGE_AFTER_DAYS * 24 * 3600 * 1000).toISOString();
  // Independent of each other, so they share the wait.
  await Promise.all([ensurePersonalSeed(ctx), purgeDeletedEntries(ctx, cutoff)]);
  performance.mark('rb:seed-purge');
  if (prefs.read().firstLaunchAt === null) prefs.update({ firstLaunchAt: now });

  const personalLedger = await getPersonalLedger(ctx);
  performance.mark('rb:ledger');
  return { ctx, prefs, personalLedger };
}
