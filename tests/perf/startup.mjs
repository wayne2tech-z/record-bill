// Measures how long the app takes to show the bills screen, with years of entries in it.
// Build first (npx vite build), then:  node tests/perf/startup.mjs [entryCounts...]
// e.g. node tests/perf/startup.mjs 0 5000 20000
// Prints, per data size, the median of several cold reloads:
//   shell   = tab bar on screen (JS parsed, Ionic up)
//   content = this month's timeline (or the empty state) on screen
import { devices, webkit } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';

const counts = process.argv.slice(2).map(Number);
if (counts.length === 0) counts.push(0, 5000, 20000);
const RUNS = 5;
const port = 4181;
const origin = `http://localhost:${port}/`;
const server = spawn(`npx vite preview --port ${port} --strictPort`, { shell: true, detached: process.platform !== 'win32' });

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
}

// Runs in the page before any app code: note when the shell and the content first appear.
function marks() {
  window.__marks = {};
  const seen = () => {
    const m = window.__marks;
    if (m.react === undefined && document.querySelector('#root > *')) m.react = performance.now();
    if (m.shell === undefined && document.querySelector('ion-tab-bar.hydrated')) m.shell = performance.now();
    if (m.content === undefined && document.querySelector('[data-testid="timeline"] .tl-day, .empty-state, [data-testid="empty-state"]'))
      m.content = performance.now();
  };
  new MutationObserver(seen).observe(document, { subtree: true, childList: true, attributes: true });
}

/** Adds `n` entries spread over the past years, a few a day, as raw records (bypasses the app). */
async function seedEntries(page, n) {
  await page.evaluate(async (n) => {
    const open = () =>
      new Promise((res, rej) => {
        const r = indexedDB.open('record-bill');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    const db = await open();
    const all = (store) =>
      new Promise((res) => {
        const r = db.transaction(store).objectStore(store).getAll();
        r.onsuccess = () => res(r.result);
      });
    const [ledger] = (await all('ledgers')).filter((l) => l.kind === 'personal');
    const account = (await all('accounts')).find((a) => a.ledgerId === ledger.id);
    const cats = (await all('categories')).filter((c) => c.ledgerId === ledger.id);
    const out = cats.filter((c) => c.kind === 'expense');
    const inc = cats.filter((c) => c.kind === 'income');
    const tx = db.transaction('entries', 'readwrite');
    const store = tx.objectStore('entries');
    const now = Date.now();
    for (let i = 0; i < n; i++) {
      const at = new Date(now - i * 3.3 * 3600 * 1000).toISOString(); // ~7 a day, going back
      const income = i % 25 === 0;
      const cat = income ? inc[i % inc.length] : out[i % out.length];
      store.put({
        id: crypto.randomUUID(),
        ledgerId: ledger.id,
        type: income ? 'income' : 'expense',
        amountMinor: 100 + ((i * 7919) % 20000),
        currency: ledger.baseCurrency,
        categoryId: cat.id,
        accountId: account.id,
        accountNameSnapshot: account.name,
        toAccountId: null,
        toAccountNameSnapshot: null,
        payerMemberId: null,
        payerNameSnapshot: null,
        createdByMemberId: null,
        occurredAt: at,
        note: i % 5 === 0 ? `备注 ${i}` : null,
        createdAt: at,
        updatedAt: at,
        deletedAt: null,
        deletedByMemberId: null,
      });
    }
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
  }, n);
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

let browser;
try {
  await waitForServer();
  browser = await webkit.launch();
  console.log('entries   shell(ms)  content(ms)');
  for (const n of counts) {
    const context = await browser.newContext({
      ...devices['iPhone 15'],
      locale: 'zh-CN',
      timezoneId: 'Asia/Kuala_Lumpur',
      storageState: 'tests/e2e/state.json',
    });
    await context.addInitScript(marks);
    const page = await context.newPage();
    await page.goto(origin);
    await page.waitForSelector('ion-tab-bar.hydrated');
    await page.waitForTimeout(500); // let the first launch finish seeding the ledger
    await seedEntries(page, n);
    const shell = [];
    const content = [];
    const extra = {};
    for (let i = 0; i < RUNS; i++) {
      await page.reload();
      await page.waitForFunction(() => window.__marks.content !== undefined, null, { timeout: 60_000 });
      const m = await page.evaluate(() => ({ ...window.__marks, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd, load: performance.getEntriesByType('navigation')[0].loadEventEnd, ...Object.fromEntries(performance.getEntriesByType('mark').map((x) => [x.name.replace('rb:', ''), x.startTime])) }));
      for (const k of ['dcl', 'react', 'db-open', 'seed-purge', 'ledger']) (extra[k] ??= []).push(m[k]);
      shell.push(m.shell);
      content.push(m.content);
    }
    console.log(`${String(n).padStart(7)}   ${median(shell).toFixed(0).padStart(9)}  ${median(content).toFixed(0).padStart(11)}   ${Object.entries(extra).map(([k, v]) => k + '=' + median(v).toFixed(0)).join(' ')}`);
    await context.close();
  }
} finally {
  await browser?.close();
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
  else process.kill(-server.pid);
}
