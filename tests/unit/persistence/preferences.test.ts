import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, MemoryStorage, parsePreferences, PreferenceStore } from '../../../src/persistence/preferences';

describe('preferences', () => {
  it('starts from defaults', () => {
    expect(new PreferenceStore(new MemoryStorage()).read()).toEqual(DEFAULT_PREFERENCES);
  });

  it('persists partial updates', () => {
    const storage = new MemoryStorage();
    const store = new PreferenceStore(storage);
    store.update({ lastAccountId: 'acc-1', multiAccount: true });
    store.update({ lastBackupAt: '2026-12-21T04:40:00.000Z' });
    expect(new PreferenceStore(storage).read()).toMatchObject({
      lastAccountId: 'acc-1',
      multiAccount: true,
      lastBackupAt: '2026-12-21T04:40:00.000Z',
      firstLaunchNoticeSeen: false,
    });
  });

  it('falls back field by field when stored data is corrupt', () => {
    expect(parsePreferences('not json')).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('[1,2]')).toEqual(DEFAULT_PREFERENCES);
    const parsed = parsePreferences(
      JSON.stringify({ lastBackupAt: false, lastAccountId: 42, sampleDataIds: ['a', 1], firstLaunchNoticeSeen: true }),
    );
    expect(parsed).toEqual({ ...DEFAULT_PREFERENCES, firstLaunchNoticeSeen: true });
  });

  it('ignores settings that no longer exist', () => {
    const old = JSON.stringify({ displayName: '小明', lastLedgerId: 'l', categoryLedgerRules: {}, lastAccountId: 'acc-1' });
    expect(parsePreferences(old)).toEqual({ ...DEFAULT_PREFERENCES, lastAccountId: 'acc-1' });
  });

  it('keeps 使用多个账户 as on, off or automatic (null), and nothing else', () => {
    expect(DEFAULT_PREFERENCES.multiAccount).toBeNull();
    expect(parsePreferences('{"multiAccount":true}').multiAccount).toBe(true);
    expect(parsePreferences('{"multiAccount":false}').multiAccount).toBe(false);
    expect(parsePreferences('{"multiAccount":"yes"}').multiAccount).toBeNull();
  });

  it('notifies subscribers after updates until they unsubscribe', () => {
    const store = new PreferenceStore(new MemoryStorage());
    let calls = 0;
    const stop = store.subscribe(() => {
      calls += 1;
    });
    store.update({ lastAccountId: 'a' });
    stop();
    store.update({ lastAccountId: 'b' });
    expect(calls).toBe(1);
  });

  it('does not share mutable defaults between stores', () => {
    const prefs = new PreferenceStore(new MemoryStorage()).read();
    prefs.sampleDataIds.push('x');
    expect(DEFAULT_PREFERENCES.sampleDataIds).toEqual([]);
  });
});
