import type { Page } from '@playwright/test';

export interface Violation {
  kind: 'small-target' | 'no-name' | 'overflow';
  what: string;
}

/**
 * Checks what is on screen right now (the visible page and any open modal or alert):
 * - every interactive element is at least 44x44pt (Apple HIG),
 * - every interactive element has a name VoiceOver can read,
 * - nothing sticks out past the right edge of the screen.
 */
export async function auditScreen(page: Page): Promise<Violation[]> {
  return page.evaluate(() => {
    const out: { kind: 'small-target' | 'no-name' | 'overflow'; what: string }[] = [];
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') return false;
      return !el.closest('.ion-page-hidden, [aria-hidden="true"], .overlay-hidden');
    };
    const describe = (el: Element) => {
      const text = (el.getAttribute('aria-label') ?? (el as HTMLElement).innerText).trim().replace(/\s+/g, ' ').slice(0, 30);
      const cls =
        typeof el.className === 'string'
          ? el.className
              .split(' ')
              .filter((c) => c && !c.startsWith('ion-') && !c.startsWith('sc-'))
              .slice(0, 2)
              .join('.')
          : '';
      return `<${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}> "${text}"`;
    };
    const nameOf = (el: Element): string => {
      const labelled = el.getAttribute('aria-labelledby');
      if (labelled)
        return labelled
          .split(' ')
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .trim();
      const aria = el.getAttribute('aria-label');
      if (aria) return aria.trim();
      if (el instanceof HTMLInputElement) {
        const label = el.closest('label')?.textContent ?? el.placeholder;
        return (label || el.getAttribute('aria-label') || '').trim();
      }
      return ((el as HTMLElement).innerText || el.getAttribute('title') || '').trim();
    };

    const interactive = [
      'button',
      'a[href]',
      '[role="button"]',
      '[role="tab"]',
      '[role="radio"]',
      'ion-segment-button',
      'ion-item[button]',
      'ion-item[router-link]',
      'ion-back-button',
      'ion-reorder',
      'input:not([type="file"]):not([hidden])',
    ].join(',');

    // Ionic renders some controls twice (host + inner native button): check the outermost.
    const seen = new Set<Element>();
    for (const el of document.querySelectorAll(interactive)) {
      if (!visible(el)) continue;
      const outer = el.parentElement?.closest(interactive);
      if (outer && visible(outer)) continue;
      if (seen.has(el)) continue;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5)
        out.push({ kind: 'small-target', what: `${describe(el)} ${String(Math.round(r.width))}x${String(Math.round(r.height))}` });
      if (!nameOf(el)) out.push({ kind: 'no-name', what: describe(el) });
    }

    const viewport = document.documentElement.clientWidth;
    // A row that scrolls sideways (overflow-x: auto with overflow-y: hidden; a vertical scroller
    // also computes overflow-x to auto, and must not be exempt) holds more than fits on purpose:
    // what lies past the edge is reached by scrolling, so it is fine if the row itself fits.
    const inFittingScroller = (el: Element) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const style = getComputedStyle(a);
        if (['auto', 'scroll'].includes(style.overflowX) && style.overflowY === 'hidden')
          return a.getBoundingClientRect().right <= viewport + 1;
      }
      return false;
    };
    for (const el of document.querySelectorAll('body *')) {
      if (!visible(el) || el.closest('svg') || el.closest('.sr-only') || inFittingScroller(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > viewport + 1 && r.left < viewport) {
        out.push({ kind: 'overflow', what: `${describe(el)} right=${String(Math.round(r.right))} > ${String(viewport)}` });
      }
    }
    // Text can spill out of a box that itself fits (min-width: 0 plus nowrap), so measure the
    // text runs too. Runs cut short on purpose with an ellipsis are fine.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (
        !parent ||
        !node.textContent?.trim() ||
        !visible(parent) ||
        parent.closest('svg, .sr-only, style, script') ||
        inFittingScroller(parent)
      )
        continue;
      let ellipsis = false;
      for (let el: Element | null = parent; el; el = el.parentElement) {
        if (getComputedStyle(el).textOverflow === 'ellipsis') {
          ellipsis = true;
          break;
        }
      }
      if (ellipsis) continue;
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width > 0 && r.right > viewport + 1 && r.left < viewport) {
        out.push({
          kind: 'overflow',
          what: `text "${node.textContent.trim().slice(0, 30)}" in ${describe(parent)} right=${String(Math.round(r.right))} > ${String(viewport)}`,
        });
      }
    }
    // One report per element description is enough.
    return out.filter((v, i, all) => all.findIndex((w) => w.kind === v.kind && w.what === v.what) === i);
  });
}

/** Simulates an iOS Dynamic Type setting by fixing the root font size. */
export async function setTextSize(page: Page, px: number) {
  await page.addStyleTag({ content: `html, html.ios, html.md { font: ${String(px)}px/1.3 -apple-system, sans-serif !important; }` });
}
