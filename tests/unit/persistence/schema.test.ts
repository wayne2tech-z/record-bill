import { describe, expect, it } from 'vitest';
import { makeContext } from './helpers';

describe('database schema', () => {
  it('is at version 1 with the expected tables and indexes', async () => {
    const { db } = makeContext();
    await db.open();
    expect(db.verno).toBe(1);
    const tables = Object.fromEntries(
      db.tables.map((t) => [t.name, [t.schema.primKey.name, ...t.schema.indexes.map((i) => i.name)].sort()]),
    );
    expect(tables).toEqual({
      accounts: ['id', 'ledgerId'],
      budgets: ['[ledgerId+month]', 'categoryId', 'id', 'ledgerId'],
      categories: ['id', 'ledgerId', 'presetKey'],
      entries: ['[ledgerId+occurredAt]', 'accountId', 'categoryId', 'deletedAt', 'id', 'ledgerId', 'occurredAt', 'toAccountId'],
      ledgers: ['id', 'kind'],
    });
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
