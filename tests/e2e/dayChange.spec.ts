import { expect, test, type Page } from '@playwright/test';
import { at, openApp, rows, SEED, seed } from './helpers';

// An installed app is rarely closed: it goes to the background and comes back days later without
// starting again. Everything about 「今天」 has to move on by itself.

/** Adds a bill that records itself, straight into the app's database, then reloads. */
async function seedAutoBill(page: Page, startDate: string) {
  await page.evaluate(
    async ({ ledgerId, accountId, categoryId, startDate }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open('record-bill');
        req.onsuccess = () => {
          resolve(req.result);
        };
        req.onerror = () => {
          reject(req.error ?? new Error('open failed'));
        };
      });
      const createdAt = `${startDate}T00:00:00.000Z`;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['recurrings'], 'readwrite');
        tx.objectStore('recurrings').put({
          id: 'e2e-auto-bill',
          ledgerId,
          type: 'expense',
          amountMinor: 150000,
          categoryId,
          accountId,
          name: '房租',
          frequency: 'monthly',
          startDate,
          endDate: null,
          mode: 'auto',
          handledThrough: null,
          createdAt,
          updatedAt: createdAt,
        });
        tx.oncomplete = () => {
          resolve();
        };
        tx.onerror = () => {
          reject(tx.error ?? new Error('write failed'));
        };
      });
      db.close();
    },
    { ledgerId: SEED.ledger, accountId: SEED.cash, categoryId: SEED.dining, startDate },
  );
}

/** The phone was put away; it is picked up again at `time`. */
async function comeBackAt(page: Page, time: string) {
  // Let the screen settle first, or a late render would pick up the new date by chance.
  await page.waitForTimeout(1500);
  await page.clock.setFixedTime(new Date(time));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test('left open overnight: 今天 moves on, and a bill due that day is recorded', async ({ page }) => {
  await page.clock.setFixedTime(new Date(at('2026-12-22', '22:00')));
  await openApp(page);
  await seedAutoBill(page, '2026-12-23');
  await seed(page, { entries: [{ amountMinor: 950, occurredAt: at('2026-12-22', '12:00'), note: '午餐' }] });
  await expect(page.locator('.entry-dayt')).toContainText(['今天']);
  await expect(rows(page)).toHaveCount(1);

  await comeBackAt(page, at('2026-12-23', '09:30'));

  await expect(rows(page).filter({ hasText: '房租' })).toHaveCount(1);
  await expect(page.locator('.entry-dayt')).toContainText([/12月23日[\s\S]*今天/, /12月22日[\s\S]*昨天/]);
});

test('left open over the end of a month: 账单, 统计 and 日历 move to the new month', async ({ page }) => {
  await page.clock.setFixedTime(new Date(at('2026-12-31', '22:00')));
  await openApp(page);
  await page.getByRole('tab', { name: '日历' }).click();
  await expect(page.locator('.calendar .entries-month')).toHaveText('2026年12月');
  await page.getByRole('tab', { name: '统计' }).click();
  await expect(page.getByTestId('stats-month')).toHaveText('2026年12月');
  await page.getByRole('tab', { name: '账单' }).click();
  await expect(page.getByTestId('month-label')).toHaveText(/12月\s*2026/);

  await comeBackAt(page, at('2027-01-01', '09:30'));

  await expect(page.getByTestId('month-label')).toHaveText(/^1月\s*2027/);
  await page.getByRole('tab', { name: '统计' }).click();
  await expect(page.getByTestId('stats-month')).toHaveText('2027年1月');
  await page.getByRole('tab', { name: '日历' }).click();
  await expect(page.locator('.calendar .entries-month')).toHaveText('2027年1月');
});

test('a month picked by hand stays put when the day changes', async ({ page }) => {
  await page.clock.setFixedTime(new Date(at('2026-12-31', '22:00')));
  await openApp(page);
  await page.getByRole('button', { name: '上个月' }).filter({ visible: true }).click();
  await expect(page.getByTestId('month-label')).toHaveText(/^11月/);
  await comeBackAt(page, at('2027-01-01', '09:30'));
  await page.waitForTimeout(500);
  await expect(page.getByTestId('month-label')).toHaveText(/^11月/);
});

test.describe('on a computer', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    isMobile: false,
    hasTouch: false,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
  });

  test('opened on 统计: a bill due today is recorded without visiting 账单', async ({ page }) => {
    await page.clock.setFixedTime(new Date(at('2026-12-23', '09:30')));
    await openApp(page);
    await seedAutoBill(page, '2026-12-23');
    await page.goto('about:blank');
    await page.goto('/#/stats');
    await expect(page.getByTestId('stats-month')).toBeVisible();
    await expect(page.getByTestId('stats-totals')).toContainText('1,500.00');
  });
});
