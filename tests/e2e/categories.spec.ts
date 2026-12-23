import { expect, test, type Page } from '@playwright/test';
import { appDate, at, composer, openApp, rows, SEED, seed } from './helpers';

async function gotoCategories(page: Page) {
  await page.getByRole('tab', { name: '设置' }).click();
  await page.getByText('分类', { exact: true }).click();
  await expect(page.getByTestId('category-list')).toBeVisible();
}

function catRows(page: Page) {
  return page.getByTestId('category-row');
}

/** The names alone: each row also carries an emoji. */
function catNames(page: Page) {
  return catRows(page).locator('.settings-label');
}

function editor(page: Page) {
  return page.locator('ion-modal.category-editor-modal').filter({ visible: true });
}

async function composerCategories(page: Page): Promise<string[]> {
  await page.getByRole('tab', { name: '账单' }).click();
  await page.getByRole('button', { name: '记一笔' }).click();
  // The sheet renders its categories once the accounts have loaded; read only after that,
  // otherwise allInnerTexts() returns [] and "not.toContain" checks pass vacuously.
  await expect(composer(page).getByRole('radio').first()).toBeVisible();
  const names = await composer(page).getByRole('radio').locator('span:not(.emoji)').allInnerTexts();
  expect(names.length).toBeGreaterThan(5);
  await composer(page).getByRole('button', { name: '取消' }).click();
  await expect(composer(page)).toHaveCount(0);
  return names.map((n) => n.trim());
}

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test('lists the preset expense and income categories in order', async ({ page }) => {
  await gotoCategories(page);
  await expect(catNames(page)).toHaveText(['餐饮', '买菜', '交通', '购物', '住房', '水电燃气', '娱乐', '医疗', '教育', '通讯', '其他']);
  await page.locator('ion-segment-button', { hasText: '收入' }).click();
  await expect(catNames(page)).toHaveText(['工资', '奖金', '理财', '其他']);
});

test('adds a category with an icon, and it can be used to record', async ({ page }) => {
  await gotoCategories(page);
  await page.getByRole('button', { name: '新分类' }).click();
  await editor(page).getByPlaceholder('比如：宠物').fill('宠物');
  await editor(page).getByRole('radio', { name: '爪印' }).click();
  await editor(page).getByRole('button', { name: '保存' }).click();
  await expect(editor(page)).toHaveCount(0);
  await expect(catNames(page).last()).toHaveText('宠物');

  expect(await composerCategories(page)).toContain('宠物');
});

test('refuses an empty or duplicate name', async ({ page }) => {
  await gotoCategories(page);
  await page.getByRole('button', { name: '新分类' }).click();
  const save = editor(page).getByRole('button', { name: '保存' });
  await expect(save).toBeDisabled();
  await editor(page).getByPlaceholder('比如：宠物').fill(' 餐饮 ');
  await expect(save).toBeDisabled();
  await expect(editor(page)).toContainText('已经有叫「餐饮」的分类了');
});

test('renaming shows the new name everywhere, including old entries', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 3500, categoryId: SEED.groceries, occurredAt: at(appDate(), '10:00') }] });
  await gotoCategories(page);
  await catRows(page).filter({ hasText: '买菜' }).click();
  await editor(page).getByPlaceholder('比如：宠物').fill('菜市场');
  await editor(page).getByRole('button', { name: '保存' }).click();
  await expect(catNames(page).nth(1)).toHaveText('菜市场');

  await page.getByRole('tab', { name: '账单' }).click();
  await expect(rows(page).first()).toContainText('菜市场');
});

test('hiding removes a category from the composer but keeps it in the list', async ({ page }) => {
  await gotoCategories(page);
  await catRows(page).filter({ hasText: '教育' }).click();
  await editor(page).locator('ion-toggle').click();
  await editor(page).getByRole('button', { name: '保存' }).click();
  await expect(catRows(page).filter({ hasText: '教育' })).toContainText('已隐藏');

  expect(await composerCategories(page)).not.toContain('教育');
});

test('only unused categories can be deleted', async ({ page }) => {
  await seed(page, { entries: [{ amountMinor: 950, categoryId: SEED.dining, occurredAt: at(appDate(), '12:00') }] });
  await gotoCategories(page);

  await catRows(page).filter({ hasText: '餐饮' }).click();
  await expect(editor(page).getByRole('button', { name: '删除这个分类' })).toBeDisabled();
  await expect(editor(page)).toContainText('用它记过账，不能删除，可以隐藏。');
  await editor(page).getByRole('button', { name: '取消' }).click();

  await catRows(page).filter({ hasText: '医疗' }).click();
  await editor(page).getByRole('button', { name: '删除这个分类' }).click();
  await page.locator('ion-alert').getByRole('button', { name: '删除' }).click();
  await expect(catRows(page)).toHaveCount(10);
  await expect(catRows(page).filter({ hasText: '医疗' })).toHaveCount(0);
});

test('dragging a row reorders categories and the order sticks', async ({ page }) => {
  test.slow(); // a 12-step pointer drag plus a reload; slow when the whole suite runs in parallel
  await gotoCategories(page);
  // Drag a row that is on screen (the 11th row sits below the fold on a 659pt Safari viewport).
  // With six WebKit phones running at once, pointer moves sometimes arrive before the reorder
  // gesture engages and the drop does nothing; retry the whole drag until it lands.
  await expect(async () => {
    const handle = catRows(page).filter({ hasText: '购物' }).locator('ion-reorder');
    const from = await handle.boundingBox();
    const to = await catRows(page).first().boundingBox();
    if (!from || !to) throw new Error('rows not laid out');
    const x = from.x + from.width / 2;
    const y0 = from.y + from.height / 2;
    await page.mouse.move(x, y0);
    await page.mouse.down();
    await page.waitForTimeout(150);
    for (let step = 1; step <= 12; step++) {
      await page.mouse.move(x, y0 + ((to.y + 4 - y0) * step) / 12);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect(catNames(page).first()).toHaveText('购物', { timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  await expect(catNames(page).nth(1)).toHaveText('餐饮');
  await page.reload();
  // On an iPhone a reload opens 账单 again (App.tsx, Router).
  await gotoCategories(page);
  await expect(catNames(page).first()).toHaveText('购物');
});

test('上移 / 下移 in the editor reorder without dragging (VoiceOver path)', async ({ page }) => {
  await gotoCategories(page);
  await catRows(page).filter({ hasText: '买菜' }).click();
  await expect(editor(page).getByText('第 2 个，共 11 个')).toBeVisible();
  await editor(page).getByRole('button', { name: '上移' }).click();
  await expect(editor(page).getByText('第 1 个，共 11 个')).toBeVisible();
  // First place: 上移 is off, 下移 still works.
  await expect(editor(page).getByRole('button', { name: '上移' })).toBeDisabled();
  await editor(page).getByRole('button', { name: '取消' }).click();
  await expect(catNames(page).first()).toHaveText('买菜');
  await expect(catNames(page).nth(1)).toHaveText('餐饮');

  await catRows(page).filter({ hasText: '其他' }).click();
  await expect(editor(page).getByRole('button', { name: '下移' })).toBeDisabled();
  await editor(page).getByRole('button', { name: '上移' }).click();
  await editor(page).getByRole('button', { name: '取消' }).click();
  await expect(catNames(page).nth(9)).toHaveText('其他');
  await expect(catNames(page).last()).toHaveText('通讯');
});
