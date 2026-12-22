import Dexie, { type EntityTable } from 'dexie';
import type { Account, Budget, Category, Entry, Ledger } from '../domain/types';

/**
 * IndexedDB schema, versioned.
 *
 * MIGRATIONS: never edit a published version. To change the schema, add
 *   this.version(N + 1).stores({...changed tables...}).upgrade(tx => ...)
 * below the previous one, keep every older version() call, and add a test in
 * tests/unit/persistence/migrations.test.ts that opens a vN database with data
 * and checks it survives the upgrade. Dexie runs upgrades in order on open.
 *
 * Only fields used in queries are indexed. Booleans and nulls cannot be
 * IndexedDB keys, so "not deleted" / "not archived" are filtered in code.
 */
export const SCHEMA_V1 = {
  ledgers: 'id, kind',
  accounts: 'id, ledgerId',
  categories: 'id, ledgerId, presetKey',
  entries: 'id, ledgerId, [ledgerId+occurredAt], occurredAt, accountId, toAccountId, categoryId, deletedAt',
  budgets: 'id, ledgerId, [ledgerId+month], categoryId',
} as const;

export const DB_NAME = 'record-bill';

export class AppDB extends Dexie {
  declare ledgers: EntityTable<Ledger, 'id'>;
  declare accounts: EntityTable<Account, 'id'>;
  declare categories: EntityTable<Category, 'id'>;
  declare entries: EntityTable<Entry, 'id'>;
  declare budgets: EntityTable<Budget, 'id'>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_V1);
  }
}
