import type { Account, Category, CategoryKind, IsoDateTime, Ledger, UUID } from './types';

/**
 * First-launch data with FIXED UUIDs.
 *
 * If sync is ever added, two devices that each seeded on first launch will hold
 * the same ids for "the personal ledger", "groceries" and "cash", so merging by
 * UUID collapses them instead of producing two of everything. Do not change these.
 */
function seedId(n: number): UUID {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

export const SEED_PERSONAL_LEDGER_ID = seedId(0x1);
export const SEED_CASH_ACCOUNT_ID = seedId(0x101);

interface PresetCategory {
  presetKey: string;
  kind: CategoryKind;
  name: string;
  icon: string;
  id: UUID;
}

// Order here is the initial sort order. Ids are stable per presetKey, never reuse one.
export const PRESET_CATEGORIES: readonly PresetCategory[] = [
  { presetKey: 'dining', kind: 'expense', name: '餐饮', icon: 'dining', id: seedId(0x201) },
  { presetKey: 'groceries', kind: 'expense', name: '买菜', icon: 'groceries', id: seedId(0x202) },
  { presetKey: 'transport', kind: 'expense', name: '交通', icon: 'transport', id: seedId(0x203) },
  { presetKey: 'shopping', kind: 'expense', name: '购物', icon: 'shopping', id: seedId(0x204) },
  { presetKey: 'housing', kind: 'expense', name: '住房', icon: 'housing', id: seedId(0x205) },
  { presetKey: 'utilities', kind: 'expense', name: '水电燃气', icon: 'utilities', id: seedId(0x206) },
  { presetKey: 'entertainment', kind: 'expense', name: '娱乐', icon: 'entertainment', id: seedId(0x207) },
  { presetKey: 'medical', kind: 'expense', name: '医疗', icon: 'medical', id: seedId(0x208) },
  { presetKey: 'education', kind: 'expense', name: '教育', icon: 'education', id: seedId(0x209) },
  { presetKey: 'telecom', kind: 'expense', name: '通讯', icon: 'telecom', id: seedId(0x20a) },
  { presetKey: 'other-expense', kind: 'expense', name: '其他', icon: 'other', id: seedId(0x20b) },
  { presetKey: 'salary', kind: 'income', name: '工资', icon: 'salary', id: seedId(0x301) },
  { presetKey: 'bonus', kind: 'income', name: '奖金', icon: 'bonus', id: seedId(0x302) },
  { presetKey: 'investment', kind: 'income', name: '理财', icon: 'investment', id: seedId(0x303) },
  { presetKey: 'other-income', kind: 'income', name: '其他', icon: 'other', id: seedId(0x304) },
];

export const DEFAULT_CURRENCY = 'MYR';

export interface PersonalSeed {
  ledger: Ledger;
  categories: Category[];
  accounts: Account[];
}

export function buildPersonalSeed(now: IsoDateTime): PersonalSeed {
  const ledger: Ledger = {
    id: SEED_PERSONAL_LEDGER_ID,
    name: '个人账本',
    kind: 'personal',
    baseCurrency: DEFAULT_CURRENCY,
    themeColor: 'personal',
    createdAt: now,
    updatedAt: now,
  };
  const categories = PRESET_CATEGORIES.map(
    (preset, index): Category => ({
      id: preset.id,
      ledgerId: ledger.id,
      kind: preset.kind,
      presetKey: preset.presetKey,
      name: preset.name,
      icon: preset.icon,
      colorHex: '',
      sortOrder: index,
      isHidden: false,
      createdAt: now,
      updatedAt: now,
    }),
  );
  const cash: Account = {
    id: SEED_CASH_ACCOUNT_ID,
    ledgerId: ledger.id,
    name: '现金',
    type: 'cash',
    initialBalanceMinor: 0,
    currency: DEFAULT_CURRENCY,
    isArchived: false,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  };
  return { ledger, categories, accounts: [cash] };
}
