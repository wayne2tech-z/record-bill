import { describe, expect, it } from 'vitest';
import type { Account } from '../../../src/domain/types';
import { accountsEnabled } from '../../../src/features/accounts/accountsEnabled';

const account = (id: string, isArchived = false) => ({ id, isArchived }) as Account;

describe('accountsEnabled (使用多个账户)', () => {
  it('on automatic, shows accounts only once there is more than one active account', () => {
    expect(accountsEnabled(null, [])).toBe(false);
    expect(accountsEnabled(null, [account('cash')])).toBe(false);
    expect(accountsEnabled(null, [account('cash'), account('card', true)])).toBe(false);
    expect(accountsEnabled(null, [account('cash'), account('card')])).toBe(true);
  });

  it('follows an explicit choice either way', () => {
    expect(accountsEnabled(true, [account('cash')])).toBe(true);
    expect(accountsEnabled(false, [account('cash'), account('card')])).toBe(false);
  });
});
