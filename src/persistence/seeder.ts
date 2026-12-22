import { buildPersonalSeed } from '../domain/seed';
import type { RepoContext } from './context';

export interface SeedResult {
  createdLedger: boolean;
  createdCategories: number;
  createdAccounts: number;
}

/**
 * Creates the personal ledger, preset categories and the cash account on first
 * launch. Safe to run on every start: everything is created only together with
 * the ledger, so presets the user deleted or the cash account they archived are
 * never brought back, and nothing the user renamed is overwritten.
 */
export async function ensurePersonalSeed(ctx: RepoContext): Promise<SeedResult> {
  const { db } = ctx;
  const seed = buildPersonalSeed(ctx.now());
  // Every launch after the first lands here: a read-only look is much cheaper than a
  // read-write transaction (~30 ms on WebKit), and the answer is almost always "seeded".
  if ((await db.ledgers.get(seed.ledger.id)) !== undefined) {
    return { createdLedger: false, createdCategories: 0, createdAccounts: 0 };
  }
  return db.transaction('rw', [db.ledgers, db.categories, db.accounts], async () => {
    // Checked again inside the transaction: another tab may have seeded in between.
    if ((await db.ledgers.get(seed.ledger.id)) !== undefined) {
      return { createdLedger: false, createdCategories: 0, createdAccounts: 0 };
    }
    await db.ledgers.add(seed.ledger);
    await db.categories.bulkAdd(seed.categories);
    await db.accounts.bulkAdd(seed.accounts);
    return { createdLedger: true, createdCategories: seed.categories.length, createdAccounts: seed.accounts.length };
  });
}
