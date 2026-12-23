import { expect, type Page } from '@playwright/test';

/** Fixed ids from src/domain/seed.ts (the app seeds them on first launch). */
export const SEED = {
  ledger: '00000000-0000-4000-8000-000000000001',
  cash: '00000000-0000-4000-8000-000000000101',
  dining: '00000000-0000-4000-8000-000000000201',
  groceries: '00000000-0000-4000-8000-000000000202',
  transport: '00000000-0000-4000-8000-000000000203',
  salary: '00000000-0000-4000-8000-000000000301',
};

/** "2026-12-21" in UTC+8 for `daysAgo` days before now. */
export function appDate(daysAgo = 0): string {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000 - daysAgo * 24 * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** UTC instant for a UTC+8 wall-clock time. */
export function at(date: string, time: string): string {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}

let counter = 0;

export interface SeedEntry {
  type?: 'expense' | 'income' | 'transfer';
  amountMinor: number;
  categoryId?: string | null;
  accountId?: string;
  accountName?: string;
  toAccountId?: string | null;
  toAccountName?: string | null;
  occurredAt: string;
  note?: string | null;
}

/**
 * Writes records straight into the app's IndexedDB (the same store Dexie uses),
 * then reloads so the app reads them. No test hooks inside the app.
 */
export async function seed(
  page: Page,
  data: { entries?: SeedEntry[]; accounts?: { id: string; name: string; type: string; initialBalanceMinor?: number }[] },
) {
  const now = new Date().toISOString();
  const accounts = (data.accounts ?? []).map((a, i) => ({
    id: a.id,
    ledgerId: SEED.ledger,
    name: a.name,
    type: a.type,
    initialBalanceMinor: a.initialBalanceMinor ?? 0,
    currency: 'MYR',
    isArchived: false,
    sortOrder: i + 1,
    createdAt: now,
    updatedAt: now,
  }));
  const entries = (data.entries ?? []).map((e) => {
    counter += 1;
    const type = e.type ?? 'expense';
    return {
      id: `e2e-${String(counter).padStart(6, '0')}-${Math.random().toString(16).slice(2, 10)}`,
      ledgerId: SEED.ledger,
      type,
      amountMinor: e.amountMinor,
      currency: 'MYR',
      categoryId: type === 'transfer' ? null : (e.categoryId ?? SEED.dining),
      accountId: e.accountId ?? SEED.cash,
      accountNameSnapshot: e.accountName ?? '现金',
      toAccountId: e.toAccountId ?? null,
      toAccountNameSnapshot: e.toAccountName ?? null,
      payerMemberId: 'self',
      payerNameSnapshot: '我',
      createdByMemberId: 'self',
      occurredAt: e.occurredAt,
      note: e.note ?? null,
      createdAt: e.occurredAt,
      updatedAt: e.occurredAt,
      deletedAt: null,
      deletedByMemberId: null,
    };
  });
  await page.evaluate(
    async ({ accounts, entries }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('record-bill');
        req.onsuccess = () => {
          resolve(req.result);
        };
        req.onerror = () => {
          reject(req.error ?? new Error('open failed'));
        };
      });
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['accounts', 'entries'], 'readwrite');
        for (const a of accounts) tx.objectStore('accounts').put(a);
        for (const e of entries) tx.objectStore('entries').put(e);
        tx.oncomplete = () => {
          resolve();
        };
        tx.onerror = () => {
          reject(tx.error ?? new Error('write failed'));
        };
      });
      db.close();
    },
    { accounts, entries },
  );
  await page.reload();
  // Works on any tab: the tab bar is there once the app has bootstrapped.
  await expect(page.locator('ion-tab-bar')).toBeVisible();
}

/** Opens the app on a fresh database (first launch seeds it). */
export async function openApp(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('month-spent')).toBeVisible();
}

/** 设置 › 账户. The 设置 tab reopens on 账户 itself if that is where it was left. */
export async function openAccounts(page: Page) {
  await page.getByRole('tab', { name: '设置' }).click();
  const link = page.getByTestId('settings-accounts').filter({ visible: true });
  const worth = page.getByTestId('net-worth').filter({ visible: true });
  await expect(link.or(worth).first()).toBeVisible();
  if (await link.isVisible()) await link.click();
  await expect(worth).toBeVisible();
}

/** The open 记一笔 sheet. Every page that lists entries keeps its own (hidden) one in the DOM. */
export function composer(page: Page) {
  return page.locator('ion-modal.composer-modal').filter({ visible: true });
}

export async function typeAmount(page: Page, keys: string) {
  for (const key of keys) {
    await composer(page)
      .getByRole('button', { name: key === '.' ? '小数点' : key, exact: true })
      .click();
  }
}

/** Entry rows on the visible page (other tabs stay in the DOM, hidden). */
export function rows(page: Page) {
  return page.getByTestId('entry-row').filter({ visible: true });
}
