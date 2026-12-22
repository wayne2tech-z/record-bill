import type { IsoDateTime, UUID } from '../domain/types';

/**
 * Device-local preferences (spec 4.1 "本地偏好"). Never synced, never in backups.
 * Stored in localStorage under one versioned key; unknown or corrupt values fall
 * back to defaults instead of breaking the app.
 */
export interface Preferences {
  /** Shown as the payer name; "我" until the user sets one. */
  displayName: string;
  lastLedgerId: UUID | null;
  lastAccountId: UUID | null;
  /** presetKey -> ledgerId: which ledger a category defaults to (used once family ledgers exist). */
  categoryLedgerRules: Record<string, UUID>;
  firstLaunchAt: IsoDateTime | null;
  lastBackupAt: IsoDateTime | null;
  /** When the user last closed the "you haven't backed up" reminder. */
  backupReminderDismissedAt: IsoDateTime | null;
  firstLaunchNoticeSeen: boolean;
  /** Ids of records created by "加载示例数据", so they can be removed exactly. */
  sampleDataIds: UUID[];
  /**
   * 「使用多个账户」: show the 账户 tab, the account picker and 转账. null = automatic: on
   * once the ledger has more than one active account (sample data, a restored backup).
   */
  multiAccount: boolean | null;
}

export const DEFAULT_PREFERENCES: Preferences = {
  displayName: '我',
  lastLedgerId: null,
  lastAccountId: null,
  categoryLedgerRules: {},
  firstLaunchAt: null,
  lastBackupAt: null,
  backupReminderDismissedAt: null,
  firstLaunchNoticeSeen: false,
  sampleDataIds: [],
  multiAccount: null,
};

const STORAGE_KEY = 'record-bill.preferences.v1';

/** A fresh copy, so callers can never mutate the shared defaults. */
function defaults(): Preferences {
  return structuredClone(DEFAULT_PREFERENCES);
}

/** The subset of the Web Storage API we use; tests pass an in-memory one. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick<K extends keyof Preferences>(
  raw: Record<string, unknown>,
  key: K,
  valid: (v: unknown) => boolean,
): Preferences[K] {
  const value = raw[key];
  return valid(value) ? (value as Preferences[K]) : defaults()[key];
}

const isString = (v: unknown) => typeof v === 'string';
const isStringOrNull = (v: unknown) => v === null || typeof v === 'string';

export function parsePreferences(json: string | null): Preferences {
  if (json === null) return defaults();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return defaults();
  }
  if (!isRecord(raw)) return defaults();
  return {
    displayName: pick(raw, 'displayName', (v) => isString(v) && v.trim() !== ''),
    lastLedgerId: pick(raw, 'lastLedgerId', isStringOrNull),
    lastAccountId: pick(raw, 'lastAccountId', isStringOrNull),
    categoryLedgerRules: pick(
      raw,
      'categoryLedgerRules',
      (v) => isRecord(v) && Object.values(v).every(isString),
    ),
    firstLaunchAt: pick(raw, 'firstLaunchAt', isStringOrNull),
    lastBackupAt: pick(raw, 'lastBackupAt', isStringOrNull),
    backupReminderDismissedAt: pick(raw, 'backupReminderDismissedAt', isStringOrNull),
    firstLaunchNoticeSeen: pick(raw, 'firstLaunchNoticeSeen', (v) => typeof v === 'boolean'),
    sampleDataIds: pick(raw, 'sampleDataIds', (v) => Array.isArray(v) && v.every(isString)),
    multiAccount: pick(raw, 'multiAccount', (v) => v === null || typeof v === 'boolean'),
  };
}

export class PreferenceStore {
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: KeyValueStorage) {}

  read(): Preferences {
    return parsePreferences(this.storage.getItem(STORAGE_KEY));
  }

  update(changes: Partial<Preferences>): Preferences {
    const next = { ...this.read(), ...changes };
    this.storage.setItem(STORAGE_KEY, JSON.stringify(next));
    for (const listener of this.listeners) listener();
    return next;
  }

  /** Called after every update; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

/** In-memory storage for tests and for browsers that block localStorage. */
export class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}
