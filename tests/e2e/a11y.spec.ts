import { expect, test, type Page } from '@playwright/test';
import { auditScreen, setTextSize, type Violation } from './audit';
import { appDate, at, composer, openAccounts, openApp, SEED, seed } from './helpers';

const today = appDate(0);
const TNG = 'e2e-acc-tng';

async function seedSome(page: Page) {
  await seed(page, {
    accounts: [{ id: TNG, name: "Touch 'n Go 电子钱包（日常）", type: 'eWallet', initialBalanceMinor: 123456789 }],
    entries: [
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐 椰浆饭 加蛋加江鱼仔 外带两份' },
      {
        amountMinor: 150000,
        categoryId: SEED.groceries,
        accountId: TNG,
        accountName: "Touch 'n Go",
        occurredAt: at(today, '10:00'),
        note: "Lotus's",
      },
      { type: 'income', amountMinor: 99999999, categoryId: SEED.salary, occurredAt: at(today, '09:00'), note: '工资' },
      { type: 'transfer', amountMinor: 5000, toAccountId: TNG, toAccountName: "Touch 'n Go", occurredAt: at(today, '07:00') },
    ],
  });
}

/** Visits every screen and sheet, auditing each; returns all violations labelled by screen. */
async function auditEverything(page: Page): Promise<string[]> {
  const found: string[] = [];
  const check = async (screen: string) => {
    await page.waitForTimeout(350); // let sheets finish animating
    // Page pushes slide in for ~0.5s; audit only once every visible page sits at x = 0.
    // (With a card sheet open the page behind is scaled back on purpose, so skip that case.)
    await page.waitForFunction(
      () => {
        const sheetOpen = [...document.querySelectorAll('ion-modal')].some(
          (m) => m.getBoundingClientRect().height > 0 && !m.classList.contains('overlay-hidden'),
        );
        if (sheetOpen) return true;
        return [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')]
          .map((p) => p.getBoundingClientRect())
          .filter((r) => r.width > 0)
          .every((r) => Math.abs(r.left) < 1);
      },
      undefined,
      { timeout: 15_000 },
    );
    // ...and until the visible content stops moving (the slide decelerates for a while).
    await page.waitForFunction(
      () =>
        new Promise<boolean>((resolve) => {
          const edge = () =>
            Math.max(
              0,
              ...[...document.querySelectorAll('ion-content')].map((c) =>
                c.closest('.ion-page-hidden') ? 0 : c.getBoundingClientRect().right,
              ),
            );
          const first = edge();
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              resolve(Math.abs(edge() - first) < 0.5);
            }),
          );
        }),
      undefined,
      { timeout: 15_000, polling: 100 },
    );
    const violations: Violation[] = await auditScreen(page);
    for (const v of violations) found.push(`[${screen}] ${v.kind}: ${v.what}`);
  };

  await check('账单');
  await page.getByRole('button', { name: '记一笔' }).click();
  await expect(composer(page).getByRole('radio').first()).toBeVisible();
  await check('记一笔');
  await composer(page).locator('ion-segment-button', { hasText: '转账' }).click();
  await check('记一笔·转账');
  await composer(page).getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '筛选' }).click();
  await check('筛选');
  await page.locator('ion-modal.filter-modal').filter({ visible: true }).getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '设预算' }).click();
  await expect(page.getByRole('button', { name: '设总预算' })).toBeVisible();
  await check('预算');
  await page.getByRole('button', { name: '设总预算' }).click();
  await expect(page.getByTestId('budget-amount')).toBeVisible();
  await check('预算·设金额');
  await page.locator('ion-modal.budget-modal').getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '返回账单' }).click();

  await page.getByRole('tab', { name: '统计' }).click();
  await check('统计');
  await page.getByRole('radio', { name: '年', exact: true }).click();
  await expect(page.getByTestId('year-facts')).toBeVisible();
  await check('统计·年');
  await page.getByRole('radio', { name: '月', exact: true }).click();
  await page.getByTestId('ranking-row').first().click();
  await check('统计·下钻');
  await page.getByRole('tab', { name: '日历' }).click();
  await expect(page.getByTestId('calendar-day').first()).toBeVisible();
  await check('日历');
  await openAccounts(page);
  await check('账户');
  await page.getByTestId('account-row').filter({ visible: true }).last().click();
  await check('账户·详情');
  await page.getByRole('button', { name: '编辑' }).click();
  await check('账户·编辑');
  await page.locator('ion-modal.account-editor-modal').filter({ visible: true }).getByRole('button', { name: '取消' }).click();

  await page.getByRole('button', { name: '返回账户' }).click();
  await page.getByRole('button', { name: '返回设置' }).click();
  await check('设置');
  await page.getByText('固定账单', { exact: true }).click();
  await expect(page.getByRole('heading', { name: '还没有固定账单' })).toBeVisible();
  await check('固定账单');
  await page.getByRole('button', { name: '加一笔固定账单' }).first().click();
  const recEditor = page.locator('ion-modal.recurring-editor-modal').filter({ visible: true });
  await expect(recEditor.getByRole('radio').first()).toBeVisible();
  await check('固定账单·编辑');
  await recEditor.getByRole('button', { name: '取消' }).click();
  await page.getByRole('button', { name: '返回设置' }).click();
  await page.getByText('分类', { exact: true }).click();
  await check('分类');
  await page.getByTestId('category-row').first().click();
  await check('分类·编辑');
  return found;
}

for (const size of [14, 17, 23, 33]) {
  test(`every screen passes the audit at ${String(size)}pt text`, async ({ page }) => {
    test.slow();
    // No transitions: layout is audited at rest, not mid-slide.
    await page.addInitScript(() => {
      (window as unknown as { Ionic: unknown }).Ionic = { config: { animated: false } };
    });
    await openApp(page);
    await seedSome(page);
    await setTextSize(page, size);
    const problems = await auditEverything(page);
    expect(problems, problems.join('\n')).toEqual([]);
  });
}
