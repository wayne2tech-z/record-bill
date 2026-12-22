import { SEED_PERSONAL_LEDGER_ID } from '../domain/seed';
import type { Ledger, UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';

export async function getLedger(ctx: RepoContext, id: UUID): Promise<Ledger | undefined> {
  return ctx.db.ledgers.get(id);
}

/** The personal ledger always exists after ensurePersonalSeed has run. */
export async function getPersonalLedger(ctx: RepoContext): Promise<Ledger> {
  const ledger = await ctx.db.ledgers.get(SEED_PERSONAL_LEDGER_ID);
  if (!ledger) throw new RepoError('personal-ledger-missing');
  return ledger;
}

export async function listLedgers(ctx: RepoContext): Promise<Ledger[]> {
  const ledgers = await ctx.db.ledgers.toArray();
  // Personal first, then by creation time.
  return ledgers.sort((a, b) =>
    a.kind === b.kind ? a.createdAt.localeCompare(b.createdAt) : a.kind === 'personal' ? -1 : 1,
  );
}
