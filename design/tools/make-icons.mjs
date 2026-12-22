// Draws the app icon and the iPhone launch screens, and writes them to public/.
// The mark is the timeline from the bills screen: one rail, a day node, and capsules
// whose height is the amount (orange = spent, mint = in).
// Run from the project root:  node design/tools/make-icons.mjs [--preview]
//   --preview  also writes design/app-shots/icon-preview.png (the icon at several sizes)
import { webkit } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const preview = process.argv.includes('--preview');

const INK = '#0F1A2C'; // inverse block in light mode; the icon's ground
const DARK_BG = '#0E1626';
const LIGHT_BG = '#F2F4F7';

/** The mark on a 1024 grid, centred on x=512. `scale` shrinks it about the centre (maskable / splash). */
function mark({ rail, node, orange, mint, scale = 1, bleed = true }) {
  // The rail runs off the edges: it is a stretch of the timeline, not a glyph standing on its own.
  const [y1, y2] = bleed ? [-40, 1064] : [96, 928];
  return `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <line x1="512" y1="${y1}" x2="512" y2="${y2}" stroke="${rail}" stroke-width="30" stroke-linecap="round"/>
    <circle cx="512" cy="178" r="46" fill="${node}"/>
    <rect x="412" y="268" width="200" height="400" rx="100" fill="${orange}"/>
    <rect x="412" y="716" width="200" height="236" rx="100" fill="${mint}"/>
  </g>`;
}

const iconMark = { rail: '#33476A', node: '#ECEFF5', orange: '#FF9F45', mint: '#5ED6A6' };

function iconSvg({ scale = 1 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
    <rect width="1024" height="1024" fill="${INK}"/>${mark({ ...iconMark, scale })}</svg>`;
}

/** iPhone screens (CSS width x height @ pixel ratio), newest first. */
const SCREENS = [
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [420, 912, 3], // Air
  [430, 932, 3], // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12 / 13 Pro Max, 14 Plus
  [390, 844, 3], // 12, 13, 13 Pro, 14, 16e
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [375, 667, 2], // 8, SE (2nd / 3rd gen)
];

function splashSvg(w, h, scheme) {
  const dark = scheme === 'dark';
  const bg = dark ? DARK_BG : LIGHT_BG;
  const m = dark
    ? { rail: '#2E3E5A', node: '#9AA6BB', orange: '#FF9F45', mint: '#5ED6A6' }
    : { rail: '#C3CCD9', node: '#566377', orange: '#E0640A', mint: '#2FB487' };
  // The mark sits at the centre at about a quarter of the short side, like a system launch screen.
  const size = Math.round(Math.min(w, h) * 0.28);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect width="${w}" height="${h}" fill="${bg}"/>
    <svg x="${(w - size) / 2}" y="${(h - size) / 2}" width="${size}" height="${size}" viewBox="0 0 1024 1024">${mark({ ...m, bleed: false })}</svg></svg>`;
}

const browser = await webkit.launch();
const page = await browser.newPage();

async function render(svg, w, h, path) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(
    `<style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style>${svg}`,
  );
  await page.screenshot({ path, omitBackground: false, clip: { x: 0, y: 0, width: w, height: h } });
}

mkdirSync('public/icons', { recursive: true });
mkdirSync('public/splash', { recursive: true });

writeFileSync('public/icons/icon.svg', iconSvg());
await render(iconSvg(), 180, 180, 'public/icons/apple-touch-icon.png');
await render(iconSvg(), 192, 192, 'public/icons/icon-192.png');
await render(iconSvg(), 512, 512, 'public/icons/icon-512.png');
// Maskable: Android may crop to a circle; keep the mark inside the 80% safe zone.
await render(iconSvg({ scale: 0.78 }), 512, 512, 'public/icons/icon-maskable-512.png');

const links = [];
for (const [cw, ch, r] of SCREENS) {
  const w = cw * r;
  const h = ch * r;
  for (const scheme of ['light', 'dark']) {
    const file = `splash/${w}x${h}-${scheme}.png`;
    await render(splashSvg(w, h, scheme), w, h, `public/${file}`);
    links.push(
      `<link rel="apple-touch-startup-image" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})" href="${file}" />`,
    );
  }
}
writeFileSync('design/tools/splash-links.html', links.join('\n') + '\n');

if (preview) {
  const sizes = [1024, 180, 120, 60, 40];
  const icon = iconSvg().replace('width="1024" height="1024"', 'width="100%" height="100%"');
  const tiles = sizes
    .map((s) => Math.min(s, 400))
    .map((s) => `<div style="flex:none;width:${s}px;height:${s}px;border-radius:22%;overflow:hidden">${icon}</div>`)
    .join('');
  const html = `<div style="display:flex;gap:40px;align-items:center;padding:40px;background:#dfe3ea">${tiles}</div>
    <div style="display:flex;gap:40px;align-items:center;padding:40px;background:#111">${tiles}</div>`;
  await page.setViewportSize({ width: 1000, height: 960 });
  await page.setContent(`<body style="margin:0">${html}</body>`);
  await page.screenshot({ path: 'design/app-shots/icon-preview.png', fullPage: true });
}

await browser.close();
console.log(`icons: 4, splash screens: ${links.length}`);
