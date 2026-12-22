import { SELF_MEMBER_ID, type IsoDateTime, type UUID } from '../domain/types';
import type { AppDB } from './db';

/** What every repository needs. Injected so tests can pin the clock and ids. */
export interface RepoContext {
  db: AppDB;
  now: () => IsoDateTime;
  newId: () => UUID;
  /** Current member: always "self" until shared ledgers exist. */
  memberId: string;
  /** Display name used for payer snapshots ("我" by default). */
  memberName: () => string;
}

export function createRepoContext(db: AppDB, memberName: () => string): RepoContext {
  return {
    db,
    now: () => new Date().toISOString(),
    newId: () => crypto.randomUUID(),
    memberId: SELF_MEMBER_ID,
    memberName,
  };
}

/** Thrown when a write breaks a domain rule; `problems` lists machine-readable codes. */
export class RepoError extends Error {
  constructor(
    readonly code: string,
    readonly problems: readonly string[] = [],
  ) {
    super(problems.length ? `${code}: ${problems.join(', ')}` : code);
    this.name = 'RepoError';
  }
}
