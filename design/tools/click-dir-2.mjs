// Click test for dir-2「红格账簿」. Run from the project root:
//   node design/tools/click-dir-2.mjs
// On the 账单 phone: switch tabs, open 记一笔, type 1 2 . 5, pick a category, save,
// then assert "−RM 12.50" is the first entry of today's group, the subtotal updated, and no pageerror.
import { webkit } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const url = pathToFileURL(resolve('design/design-demos/dir-2.html')).href;
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1100 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const fail = async (msg) => { console.error('FAIL:', msg); await browser.close(); process.exit(1); };
const norm = (s) => (s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();

await page.goto(url, { waitUntil: 'networkidle' });
const phone = page.locator('[data-phone="bill"]');
await phone.locator('[data-tab="bill"]').waitFor({ timeout: 15000 });

// 1. tabs switch
for (const [tab, text] of [['stats', '月结'], ['acct', '净额'], ['set', '导出账本'], ['bill', '十二月']]) {
  await phone.locator(`[data-tab="${tab}"]`).click();
  if (!(await phone.getByText(text, { exact: false }).first().isVisible())) await fail(`tab ${tab} did not show "${text}"`);
}
console.log('ok  tabs switch (统计 / 账户 / 设置 / 账单)');

// 2. open the sheet; save is disabled while amount is empty
await phone.locator('[data-action="open-sheet"]').click();
const sheet = phone.locator('[data-sheet]');
await sheet.waitFor();
if (!(await sheet.locator('[data-action="save"]').isDisabled())) await fail('save should be disabled at 0');
console.log('ok  记一笔 opens, 记下 disabled at 0');

// 3. keypad: 1 2 . 5 (plus rule checks: no 3rd decimal, delete works)
for (const k of ['1', '2', '.', '5', '7', '9']) await sheet.locator(`[data-key="${k}"]`).click();
let shown = norm(await sheet.locator('[data-amount-display]').textContent());
if (!shown.includes('12.57')) await fail(`expected 12.57 after max-2-decimals, got "${shown}"`);
await sheet.locator('[data-key="del"]').click();
shown = norm(await sheet.locator('[data-amount-display]').textContent());
if (!shown.includes('12.50')) await fail(`expected 12.5(0) after delete, got "${shown}"`);
console.log('ok  keypad 1 2 . 5, max 2 decimals, delete:', shown);

// 4. category
await sheet.locator('[data-cat="交通"]').click();
if ((await sheet.locator('[data-cat="交通"]').getAttribute('aria-pressed')) !== 'true') await fail('category not selected');
console.log('ok  category 交通 selected');

// 5. save: seal stamps, sheet closes, entry prepended
if (await sheet.locator('[data-action="save"]').isDisabled()) await fail('save should be enabled');
await sheet.locator('[data-action="save"]').click();
await phone.locator('[data-seal]').waitFor({ timeout: 2000 });
console.log('ok  「记」 seal stamped');
await sheet.waitFor({ state: 'detached', timeout: 4000 });
const today = phone.locator('[data-day="21"]');
const first = norm(await today.locator('[data-entry]').first().textContent());
if (!first.includes('−RM 12.50')) await fail(`first entry of today is "${first}"`);
if (!first.includes('交通')) await fail(`first entry lacks category: "${first}"`);
const sub = norm(await today.locator('[data-subtotal]').textContent());
if (!sub.includes('RM 40.00')) await fail(`today subtotal should be RM 40.00, got "${sub}"`);
const month = norm(await phone.locator('[data-month="支出"]').textContent());
if (!month.includes('RM 3,425.15')) await fail(`month expense should be RM 3,425.15, got "${month}"`);
console.log('ok  entry:', first, '| subtotal:', sub, '| month:', month);

// 6. theme toggle switches all phones
await page.locator('[data-theme-btn="dark"]').click();
const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
if (bg !== 'rgb(19, 17, 14)') await fail(`dark board bg not applied: ${bg}`);
console.log('ok  dark toggle');

await browser.close();
if (errors.length) { console.error('pageerror:', errors); process.exit(1); }
console.log('PASS  pageerror: 0');
