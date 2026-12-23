// Checks a build made for GitHub Pages, where the app lives under /<repo>/ rather than /.
// Build first:  APP_BASE=/record-bill/ npx vite build   (Git Bash: prefix MSYS_NO_PATHCONV=1)
// Then:         node tests/deploy/subpath-smoke.mjs /record-bill/
// Serves dist/ under that path, opens it as an iPhone, and checks icons, manifest,
// launch screens and that the app still opens offline after the first visit.
import { devices, webkit } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';

const base = process.argv[2] ?? '/record-bill/';
const port = 4179;
const origin = `http://localhost:${port}`;
const env = { ...process.env, APP_BASE: base };
const server = spawn(`npx vite preview --port ${port} --strictPort`, { env, shell: true, detached: process.platform !== 'win32' });

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin + base)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
}

let browser;
try {
  await waitForServer();
  browser = await webkit.launch();
  const context = await browser.newContext({ ...devices['iPhone 15'], locale: 'zh-CN', timezoneId: 'Asia/Kuala_Lumpur' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(origin + base);
  await page.waitForSelector('ion-tab-bar', { timeout: 15_000 });
  check(true, `app opens at ${base}`);

  const head = await page.evaluate(() => ({
    touch: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href'),
    splash: [...document.querySelectorAll('link[rel="apple-touch-startup-image"]')].map((l) => l.getAttribute('href')),
  }));
  const get = (path) => page.request.get(new URL(path, origin + base).href);

  check(head.touch?.startsWith(base) && (await get(head.touch)).ok(), `apple-touch-icon served (${head.touch})`);
  check(head.splash.length === 11, `11 launch screens linked (found ${head.splash.length})`);
  let splashOk = true;
  for (const href of head.splash) splashOk &&= href.startsWith(base) && (await get(href)).ok();
  check(splashOk, 'every launch screen is served');

  const manifestRes = await get(head.manifest);
  const manifest = await manifestRes.json();
  check(manifest.display === 'standalone', 'manifest display is standalone');
  let iconsOk = manifest.icons.length === 3;
  for (const icon of manifest.icons) iconsOk &&= (await get(new URL(icon.src, manifestRes.url()).href)).ok();
  check(iconsOk, 'manifest icons resolve and are served');

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 }).catch(() => undefined);
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload();
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.scope);
  check(scope === origin + base, `service worker scope is ${base} (got ${scope})`);

  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('ion-tab-bar', { timeout: 15_000 });
  check(true, 'opens offline after the first visit');
  await context.setOffline(false);

  check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
} catch (e) {
  check(false, String(e));
} finally {
  await browser?.close();
  // The server runs under a shell; on Windows only taskkill /T reaches the vite process itself.
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
  else process.kill(-server.pid); // the whole process group: the shell and vite under it
}

console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nall checks passed');
process.exit(failures.length ? 1 : 0);
