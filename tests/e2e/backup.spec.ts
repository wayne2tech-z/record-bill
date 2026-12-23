import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { appDate, at, openAccounts, openApp, rows, SEED, seed } from './helpers';

const today = appDate(0);
const TNG = 'e2e-acc-tng';

// Take the download path, not the share sheet (which needs a real iPhone).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  await openApp(page);
});

async function seedLedger(page: Page) {
  await seed(page, {
    accounts: [{ id: TNG, name: "Touch 'n Go", type: 'eWallet', initialBalanceMinor: 5000 }],
    entries: [
      { amountMinor: 950, categoryId: SEED.dining, occurredAt: at(today, '12:15'), note: '午餐, "椰浆饭"' },
      {
        amountMinor: 1800,
        categoryId: SEED.transport,
        accountId: TNG,
        accountName: "Touch 'n Go",
        occurredAt: at(today, '08:40'),
        note: 'Grab',
      },
      { type: 'income', amountMinor: 650000, categoryId: SEED.salary, occurredAt: at(today, '09:00'), note: '工资' },
      { type: 'transfer', amountMinor: 2000, toAccountId: TNG, toAccountName: "Touch 'n Go", occurredAt: at(today, '07:00') },
    ],
  });
}

async function gotoSettings(page: Page) {
  await page.getByRole('tab', { name: '设置' }).click();
  await expect(page.getByTestId('export-backup')).toBeVisible();
}

async function exportBackupFile(page: Page, path: string): Promise<string> {
  await gotoSettings(page);
  const download = page.waitForEvent('download');
  await page.getByTestId('export-backup').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^record-bill-backup-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  await file.saveAs(path);
  return readFile(path, 'utf8');
}

async function restoreFrom(page: Page, path: string) {
  await gotoSettings(page);
  await page.getByTestId('restore-input').setInputFiles(path);
  const alert = page.locator('ion-alert').filter({ visible: true });
  await expect(alert).toContainText('用这份备份覆盖现在的数据？');
  await alert.getByRole('button', { name: '覆盖并恢复' }).click();
  await expect(page.locator('ion-toast[message^="已恢复"]')).toHaveCount(1);
  // A tap on a tab while the dialog is still closing can be swallowed.
  await expect(page.locator('ion-alert').filter({ visible: true })).toHaveCount(0);
}

async function readState(page: Page) {
  await openAccounts(page);
  // Wait for the lists to render before reading them (allInnerTexts does not wait).
  await expect(page.getByTestId('account-row').filter({ visible: true }).first()).toBeVisible();
  const netWorth = await page.getByTestId('net-worth').innerText();
  const balances = await page.getByTestId('account-row').filter({ visible: true }).allInnerTexts();
  await page.getByRole('button', { name: '返回设置' }).click();
  await page.getByRole('tab', { name: '账单' }).click();
  await expect(rows(page).first()).toBeVisible();
  const spent = await page.getByTestId('month-spent').innerText();
  const entryTexts = await rows(page).allInnerTexts();
  return { netWorth, balances, spent, entryTexts };
}

test('export marks the backup time and writes a parsable file', async ({ page }, info) => {
  await seedLedger(page);
  const text = await exportBackupFile(page, info.outputPath('backup.json'));
  const json = JSON.parse(text) as { format: string; data: { entries: unknown[]; accounts: unknown[] } };
  expect(json.format).toBe('record-bill-backup');
  expect(json.data.entries).toHaveLength(4);
  expect(json.data.accounts).toHaveLength(2);
  await expect(page.getByTestId('last-backup')).toContainText('上次备份：今天');
});

test('a backup restored on a fresh phone gives back the same balances and entries; twice is the same as once', async ({
  page,
  browser,
}, info) => {
  test.slow(); // two phones, an export and two restores
  await seedLedger(page);
  const before = await readState(page);
  const path = info.outputPath('backup.json');
  await exportBackupFile(page, path);

  // A brand-new phone: new browser context, empty IndexedDB, first-launch seed.
  const context = await browser.newContext({ ...info.project.use });
  const fresh = await context.newPage();
  await fresh.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  });
  await openApp(fresh);
  await restoreFrom(fresh, path);
  expect(await readState(fresh)).toEqual(before);

  await restoreFrom(fresh, path);
  expect(await readState(fresh)).toEqual(before);
  await context.close();
});

test('restoring replaces what is there now', async ({ page }, info) => {
  test.slow(); // export, record, restore, then read every screen
  await seedLedger(page);
  const path = info.outputPath('backup.json');
  await exportBackupFile(page, path);
  const before = await readState(page);

  await page.getByRole('button', { name: '记一笔' }).click();
  for (const key of '99') {
    await page.locator('ion-modal.composer-modal').filter({ visible: true }).getByRole('button', { name: key, exact: true }).click();
  }
  await page.locator('ion-modal.composer-modal').filter({ visible: true }).getByRole('radio', { name: '餐饮' }).click();
  await page
    .locator('ion-modal.composer-modal')
    .filter({ visible: true })
    .getByRole('button', { name: /^记下 RM/ })
    .click();
  await expect(rows(page)).toHaveCount(before.entryTexts.length + 1);

  await restoreFrom(page, path);
  expect(await readState(page)).toEqual(before);
});

test('a broken or foreign file is refused and nothing changes', async ({ page }, info) => {
  await seedLedger(page);
  const before = await readState(page);
  const bad = info.outputPath('bad.json');
  await writeFile(bad, '{"hello": "world"}');
  await gotoSettings(page);
  await page.getByTestId('restore-input').setInputFiles(bad);
  const alert = page.locator('ion-alert').filter({ visible: true });
  await expect(alert).toContainText('这个文件不是「记一笔」的备份。');
  await alert.getByRole('button', { name: '完成' }).click();
  expect(await readState(page)).toEqual(before);
});

test('CSV export has a header row and signed amounts', async ({ page }, info) => {
  await seedLedger(page);
  await gotoSettings(page);
  const download = page.waitForEvent('download');
  await page.getByTestId('export-csv').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  const path = info.outputPath('entries.csv');
  await file.saveAs(path);
  const csv = await readFile(path, 'utf8');
  expect(csv.startsWith('\uFEFF日期,时间,类型,金额')).toBe(true);
  expect(csv).toContain(',支出,-9.50,MYR,餐饮,现金,,"午餐, ""椰浆饭"""');
  expect(csv).toContain(',收入,6500.00,MYR,工资,现金,,工资');
  expect(csv).toContain(",转账,20.00,MYR,,现金,Touch 'n Go,");
  // CSV export is not a backup: the reminder clock does not move.
  await expect(page.getByTestId('last-backup')).toContainText('还没备份过');
});
