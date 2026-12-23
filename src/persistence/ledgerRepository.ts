import { SEED_PERSONAL_LEDGER_ID } from '../domain/seed';
import type { Ledger } from '../domain/types';
import { RepoError, type RepoContext } from './context';

/** The personal ledger always exists after ensurePersonalSeed has run. */
export async function getPersonalLedger(ctx: RepoContext): Promise<Ledger> {
  const ledger = await ctx.db.ledgers.get(SEED_PERSONAL_LEDGER_ID);
  if (!ledger) throw new RepoError('personal-ledger-missing');
  return ledger;
}
