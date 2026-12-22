// Click test for design/design-demos/dir-3.html. Run from the project root:
//   node design/tools/click-dir-3.mjs
// Uses the 账单 phone (data-phone="bill"): switches all 4 tabs, opens 记一笔, types 1 2 . 5,
// picks a category, saves, and checks the entry, the day subtotal and the big number.
import { webkit } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const MINUS = '\u2212', NBSP = '\u00A0';
const url = pathToFileURL(resolve('design/design-demos/dir-3.html')).href;
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });

await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForSelector('[data-phone="bill"] [data-screen="bill"]', { timeout: 15000 });
const phone = page.locator('[data-phone="bill"]');
const step = (s) => console.log('ok  ' + s);

// 1. tabs switch
for (const t of ['stats', 'accts', 'settings', 'bill']) {
  await phone.locator(`[data-tab="${t}"]`).click();
  await phone.locator(`[data-screen="${t}"]`).waitFor();
}
step('4 tabs switch (统计, 账户, 设置, 账单)');

// 2. open 记一笔
await phone.locator('[data-action="add"]').click();
await phone.locator('[data-sheet="open"]').waitFor();
assert.equal(await phone.locator('[data-key="save"]').isDisabled(), true, '记下 must be disabled with no amount');
step('记一笔 sheet opens, 记下 disabled while empty');

// 3. keypad rules: leading zero, max 2 decimals, delete
const key = (k) => phone.locator(`[data-key="${k}"]`).click();
const amount = () => phone.locator('[data-amount]').getAttribute('data-amount');
await key('0'); await key('0'); await key('7');
assert.equal(await amount(), '7', 'no leading zeros');
await key('dot'); await key('1'); await key('2'); await key('3');
assert.equal(await amount(), '7.12', 'max 2 decimals');
for (let i = 0; i < 4; i++) await key('del');
assert.equal(await amount(), '', 'delete clears');
step('keypad: no leading zeros, max 2 decimals, delete');

// 4. type 1 2 . 5, switch type round trip, pick a category
await key('1'); await key('2'); await key('dot'); await key('5');
assert.equal(await amount(), '12.5');
await phone.locator('[data-type="in"]').click();
await phone.locator('[data-cat="工资"]').waitFor();
await phone.locator('[data-type="move"]').click();
await phone.locator('[data-type="out"]').click();
await phone.locator('[data-cat="餐饮"]').click();
assert.match(await phone.locator('[data-cat="餐饮"]').getAttribute('class'), /\bon\b/);
assert.equal(await phone.locator('[data-key="save"]').isDisabled(), false, '记下 enabled when amount > 0');
step('typed 12.5, 支出/收入/转账 switch, picked 餐饮');

// 5. save
await phone.locator('[data-key="save"]').click();
await phone.locator('[data-sheet="closed"]').waitFor();
const today = phone.locator('[data-day="今天"]');
const firstAmt = (await today.locator('[data-amt]').first().textContent()).trim();
assert.equal(firstAmt, `${MINUS}RM${NBSP}12.50`, 'new entry is first in today and formatted −RM 12.50');
assert.equal((await today.locator('[data-daysum]').textContent()).trim(), `RM${NBSP}40.00`, 'today subtotal 27.50 + 12.50');
assert.equal((await phone.locator('[data-big]').textContent()).trim(), '3,425.15', 'big number 3,412.65 + 12.50');
step('saved: "−RM 12.50" on top of 今天, subtotal RM 40.00, big number 3,425.15');

// 6. theme toggle switches all phones
await page.locator('[data-theme-btn="dark"]').click();
assert.equal(await page.locator('[data-phone] .jy.dark').count(), 5, 'all 5 phones dark');
await page.locator('[data-theme-btn="light"]').click();
assert.equal(await page.locator('[data-phone] .jy.dark').count(), 0, 'all 5 phones light');
step('light/dark toggle switches all phones');

await browser.close();
assert.equal(errors.length, 0, 'page errors: ' + errors.join(' | '));
console.log('PASS  pageerror: 0');
