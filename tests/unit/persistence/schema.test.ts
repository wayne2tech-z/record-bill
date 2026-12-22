import { describe, expect, it } from 'vitest';
// helpers first: it installs the in-memory IndexedDB that Dexie picks up when it loads.
import { makeContext } from './helpers';
import Dexie from 'dexie';
import { AppDB, SCHEMA_V1 } from '../../../src/persistence/db';

describe('database schema', () => {
  it('is at version 2 with the expected tables and indexes', async () => {
    const { db } = makeContext();
    await db.open();
    expect(db.verno).toBe(2);
    const tables = Object.fromEntries(
      db.tables.map((t) => [t.name, [t.schema.primKey.name, ...t.schema.indexes.map((i) => i.name)].sort()]),
    );
    expect(tables).toEqual({
      accounts: ['id', 'ledgerId'],
      budgets: ['[ledgerId+month]', 'categoryId', 'id', 'ledgerId'],
      categories: ['id', 'ledgerId', 'presetKey'],
      entries: ['[ledgerId+occurredAt]', 'accountId', 'categoryId', 'deletedAt', 'id', 'ledgerId', 'occurredAt', 'toAccountId'],
      ledgers: ['id', 'kind'],
      recurrings: ['accountId', 'categoryId', 'id', 'ledgerId'],
    });
  });

  it('opens a version 1 database with its data intact and adds the recurring bills table', async () => {
    const name = `upgrade-${String(Date.now())}`;
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.table('budgets').add({ id: 'b1', ledgerId: 'l1', month: '2026-12', categoryId: null, amountMinor: 400000 });
    v1.close();

    const db = new AppDB(name);
    await db.open();
    expect(db.verno).toBe(2);
    expect(await db.budgets.get('b1')).toMatchObject({ amountMinor: 400000 });
    expect(await db.recurrings.count()).toBe(0);
    db.close();
    await db.delete();
  });

  it('uses caller-supplied UUIDs as primary keys (no auto-increment)', async () => {
    const { db } = makeContext();
    await db.open();
    for (const table of db.tables) {
      expect(table.schema.primKey.auto, table.name).toBe(false);
      expect(table.schema.primKey.keyPath, table.name).toBe('id');
    }
  });
});
