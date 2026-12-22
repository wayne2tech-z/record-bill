import { describe, expect, it } from 'vitest';
import {
  buildPersonalSeed,
  PRESET_CATEGORIES,
  SEED_CASH_ACCOUNT_ID,
  SEED_PERSONAL_LEDGER_ID,
} from '../../../src/domain/seed';

const NOW = '2026-12-21T04:40:00.000Z';

describe('personal seed', () => {
  it('uses fixed ids so two devices seed identical records', () => {
    const a = buildPersonalSeed(NOW);
    const b = buildPersonalSeed('2027-01-01T00:00:00.000Z');
    expect(a.ledger.id).toBe(SEED_PERSONAL_LEDGER_ID);
    expect(b.ledger.id).toBe(a.ledger.id);
    expect(b.categories.map((c) => c.id)).toEqual(a.categories.map((c) => c.id));
    expect(a.accounts.map((x) => x.id)).toEqual([SEED_CASH_ACCOUNT_ID]);
  });

  it('pins the seed ids so nobody changes them by accident', () => {
    expect(SEED_PERSONAL_LEDGER_ID).toBe('00000000-0000-4000-8000-000000000001');
    expect(SEED_CASH_ACCOUNT_ID).toBe('00000000-0000-4000-8000-000000000101');
    expect(PRESET_CATEGORIES.find((c) => c.presetKey === 'groceries')?.id).toBe('00000000-0000-4000-8000-000000000202');
  });

  it('has unique ids and preset keys', () => {
    const ids = PRESET_CATEGORIES.map((c) => c.id);
    const keys = PRESET_CATEGORIES.map((c) => c.presetKey);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(keys).size).toBe(keys.length);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('creates the preset categories from the spec in order', () => {
    const { categories } = buildPersonalSeed(NOW);
    const names = (kind: string) => categories.filter((c) => c.kind === kind).map((c) => c.name);
    expect(names('expense')).toEqual(['餐饮', '买菜', '交通', '购物', '住房', '水电燃气', '娱乐', '医疗', '教育', '通讯', '其他']);
    expect(names('income')).toEqual(['工资', '奖金', '理财', '其他']);
    expect(categories.map((c) => c.sortOrder)).toEqual(categories.map((_, i) => i));
    expect(categories.every((c) => c.ledgerId === SEED_PERSONAL_LEDGER_ID && !c.isHidden)).toBe(true);
  });

  it('creates a personal MYR ledger and a zero-balance cash account', () => {
    const { ledger, accounts } = buildPersonalSeed(NOW);
    expect(ledger).toMatchObject({ kind: 'personal', baseCurrency: 'MYR', createdAt: NOW });
    expect(accounts[0]).toMatchObject({ name: '现金', type: 'cash', initialBalanceMinor: 0, currency: 'MYR', isArchived: false });
  });
});
