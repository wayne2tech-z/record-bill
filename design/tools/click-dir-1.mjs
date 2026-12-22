// Click test for design/design-demos/dir-1.html. Run from the project root:
//   node design/tools/click-dir-1.mjs
// On the 账单 phone: switch tabs, open 记一笔, type 1 2 . 5, pick a category, save,
// then check the new entry and the day subtotal. Also checks the keypad rules and that no page error occurred.
import { webkit } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MINUS = '\u2212', NBSP = '\u00A0';
const url = pathToFileURL(resolve('design/design-demos/dir-1.html')).href;
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed++; };

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-phone="bills"] [data-tab="统计"]', { timeout: 20000 });
  const phone = page.locator('[data-phone="bills"]');

  // tabs
  await phone.locator('[data-tab="统计"]').click();
  check(await phone.getByText('分类排行').isVisible(), '统计 tab shows 分类排行');
  await phone.locator('[data-tab="账户"]').click();
  check(await phone.getByText('Maybank 信用卡').isVisible(), '账户 tab shows accounts');
  await phone.locator('[data-tab="账单"]').click();
  check(await phone.locator('[data-action="record"]').isVisible(), '账单 tab shows 记一笔 button');

  // open sheet
  await phone.locator('[data-action="record"]').click();
  const sheet = phone.locator('[data-sheet]');
  await sheet.waitFor({ state: 'visible' });
  const save = sheet.locator('[data-key="save"]');
  check(await save.isDisabled(), '记下 is disabled at amount 0');

  // keypad rules: leading zeros, max 2 decimals, delete
  for (const k of ['0', '0', '1', '2', '.', '5', '5', '5']) await sheet.locator(`[data-key="${k}"]`).click();
  const ro = async () => (await sheet.locator('.ro-dig').innerText()).replace(/\s/g, '');
  check((await ro()) === '12.55', `no leading zeros, max 2 decimals (readout "${await ro()}")`);
  await sheet.locator('[data-key="del"]').click();
  check((await ro()) === '12.5', `delete removes last digit (readout "${await ro()}")`);
  await sheet.locator('[data-key="del"]').click();
  await sheet.locator('[data-key="del"]').click();
  await sheet.locator('[data-key="del"]').click();
  await sheet.locator('[data-key="del"]').click();
  check((await ro()) === '0', 'delete back to 0');

  // the actual entry: 1 2 . 5
  for (const k of ['1', '2', '.', '5']) await sheet.locator(`[data-key="${k}"]`).click();
  check((await ro()) === '12.5', 'typed 12.5');
  check(await save.isEnabled(), '记下 is enabled when amount > 0');
  await sheet.locator('[data-cat="交通"]').click();
  check(await sheet.locator('[data-cat="交通"].on').count() === 1, 'category 交通 selected');
  await save.click();
  await sheet.waitFor({ state: 'detached', timeout: 3000 });
  check(true, 'sheet closed after save');

  const first = phone.locator('[data-entry]').first();
  const firstText = await first.innerText();
  check(firstText.includes(`${MINUS}RM${NBSP}12.50`), `new entry "${MINUS}RM 12.50" is first in 账单 (got "${firstText.replace(/\s+/g, ' ')}")`);
  check(firstText.includes('交通'), 'new entry carries category 交通');
  const subtotal = await phone.locator('.piece.first .sub').innerText();
  check(subtotal.includes(`${MINUS}RM${NBSP}40.00`), `today subtotal updated to −RM 40.00 (got "${subtotal.replace(/\s+/g, ' ')}")`);

  // theme toggle switches every phone
  await page.locator('[data-theme="dark"]').click();
  check(await page.locator('.board.t-dark').count() === 1, 'dark toggle applies to the board');
} catch (err) {
  check(false, `exception: ${err.message}`);
}

check(errors.length === 0, `page errors: ${errors.length}${errors.length ? ' ' + errors.join(' | ') : ''}`);
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
