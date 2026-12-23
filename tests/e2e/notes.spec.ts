import { expect, test } from '@playwright/test';
import { appDate, at, composer, openApp, rows, SEED, seed, typeAmount } from './helpers';

const today = appDate(0);
const yesterday = appDate(1);

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await seed(page, {
    entries: [
      { amountMinor: 950, occurredAt: at(today, '12:15'), note: '午餐 椰浆饭' },
      { amountMinor: 950, occurredAt: at(yesterday, '12:15'), note: '午餐 椰浆饭' },
      { amountMinor: 1800, categoryId: SEED.transport, occurredAt: at(today, '08:40'), note: 'Grab 上班' },
      { amountMinor: 12640, categoryId: SEED.groceries, occurredAt: at(yesterday, '16:05'), note: "Lotus's 买菜" },
    ],
  });
});

const chips = (page: Parameters<typeof composer>[0]) => composer(page).getByRole('group', { name: '以前写过的备注' }).getByRole('button');

test('offers notes typed before; tapping one fills it in and picks its usual category', async ({ page }) => {
  await page.getByRole('button', { name: '记一笔' }).click();
  // Most used first.
  await expect(chips(page)).toHaveText(['午餐 椰浆饭', 'Grab 上班', "Lotus's 买菜"]);

  await chips(page).filter({ hasText: 'Grab 上班' }).click();
  await expect(composer(page).locator('.composer-note')).toHaveValue('Grab 上班');
  await expect(composer(page).getByRole('radio', { name: '交通' })).toHaveAttribute('aria-checked', 'true');

  await typeAmount(page, '23');
  await composer(page)
    .getByRole('button', { name: /^记下 RM/ })
    .click();
  const saved = rows(page).filter({ hasText: 'RM\u00a023.00' });
  await expect(saved).toContainText('Grab 上班');
  await expect(saved).toContainText('交通');
});

test('a picked category narrows the notes; typing filters them', async ({ page }) => {
  await page.getByRole('button', { name: '记一笔' }).click();
  await composer(page).getByRole('radio', { name: '买菜' }).click();
  await expect(chips(page)).toHaveText(["Lotus's 买菜"]);
  // Tapping a note never changes a category already picked.
  await chips(page).first().click();
  await expect(composer(page).getByRole('radio', { name: '买菜' })).toHaveAttribute('aria-checked', 'true');

  await composer(page).getByRole('radio', { name: '餐饮' }).click();
  await composer(page).locator('.composer-note').fill('');
  await expect(chips(page)).toHaveText(['午餐 椰浆饭']);
  await composer(page).locator('.composer-note').fill('椰');
  await expect(chips(page)).toHaveText(['午餐 椰浆饭']);
  await composer(page).locator('.composer-note').fill('咖啡');
  await expect(chips(page)).toHaveCount(0);
});

test('with notes offered, every category still shows without scrolling', async ({ page }) => {
  await page.getByRole('button', { name: '记一笔' }).click();
  await expect(chips(page).first()).toBeVisible();
  const middle = await composer(page).locator('.composer-middle').boundingBox();
  if (!middle) throw new Error('no category area');
  for (const radio of await composer(page).getByRole('radio').all()) {
    const box = await radio.boundingBox();
    if (!box) throw new Error('category has no box');
    expect(box.y + box.height, await radio.innerText()).toBeLessThanOrEqual(middle.y + middle.height + 1);
  }
});
