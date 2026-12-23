import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import type { Ledger } from '../../../src/domain/types';
import type { RepoContext } from '../../../src/persistence/context';
import { AppDB } from '../../../src/persistence/db';

const openDbs: AppDB[] = [];
let dbCounter = 0;

afterEach(async () => {
  for (const db of openDbs.splice(0)) {
    db.close();
    await db.delete();
  }
});

export interface TestContext extends RepoContext {
  /** Moves the fake clock forward. */
  advance(ms: number): void;
}

/** Fresh database, a clock that ticks 1s per read, and predictable ids. */
export function makeContext(start = '2026-12-21T04:40:00.000Z'): TestContext {
  const db = new AppDB(`test-${String(++dbCounter)}-${String(Date.now())}`);
  openDbs.push(db);
  let clock = Date.parse(start);
  let idCounter = 0;
  return {
    db,
    now: () => {
      const iso = new Date(clock).toISOString();
      clock += 1000;
      return iso;
    },
    advance: (ms) => {
      clock += ms;
    },
    newId: () => `aaaaaaaa-0000-4000-8000-${(++idCounter).toString(16).padStart(12, '0')}`,
  };
}

/** A second ledger, for the tests that check writes stay inside one. */
export function otherLedger(id = 'ffffffff-0000-4000-8000-000000000001'): Ledger {
  return {
    id,
    name: '另一个账本',
    kind: 'personal',
    baseCurrency: 'MYR',
    themeColor: 'personal',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}
