import type { IsoDateTime, UUID } from '../domain/types';
import type { AppDB } from './db';

/** What every repository needs. Injected so tests can pin the clock and ids. */
export interface RepoContext {
  db: AppDB;
  now: () => IsoDateTime;
  newId: () => UUID;
}

export function createRepoContext(db: AppDB): RepoContext {
  return {
    db,
    now: () => new Date().toISOString(),
    newId: () => crypto.randomUUID(),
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
