import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Sizes the 记一笔 card to what its content needs, so it starts lower on a tall phone
 * instead of reaching the status bar with empty space inside. A fixed CSS height cannot
 * do this: the need depends on the font's line height (PingFang on iPhone, something else
 * on a computer) and on the text size.
 *
 * Need = the sheet's height, plus whatever the shrinkable middle is hiding, minus the gap
 * that opens above the note row when there is room to spare. It is written to the modal
 * as `--composer-fit`; the CSS still caps it at Ionic's own height, so short screens keep
 * scrolling the middle. Until the first touch or key press it follows the content both
 * ways (while the sheet is being presented a measurement can come out too tall); after
 * that it only grows, so the card never jumps shorter under the finger when the note
 * suggestions go away or the type changes.
 */
export function useFitSheetHeight(
  sheet: RefObject<HTMLElement | null>,
  middle: RefObject<HTMLElement | null>,
  meta: RefObject<HTMLElement | null>,
): void {
  const largest = useRef(0);
  const touched = useRef(false);
  const measure = useRef(() => {
    const box = sheet.current;
    const mid = middle.current;
    const row = meta.current;
    const modal = box?.closest('ion-modal');
    // Not laid out yet (the modal is still being presented): the observer calls again.
    if (!box || !mid || !row || !modal || box.clientHeight === 0) return;
    const hidden = mid.scrollHeight - mid.clientHeight;
    const gap = row.getBoundingClientRect().top - mid.getBoundingClientRect().bottom;
    const need = Math.ceil(box.clientHeight + hidden - Math.max(0, gap));
    if (need === largest.current || (touched.current && need < largest.current)) return;
    largest.current = need;
    modal.style.setProperty('--composer-fit', `${String(need)}px`);
  });

  // Content changes (note suggestions arriving, switching to 转账) come with a render.
  useLayoutEffect(() => {
    measure.current();
  });

  // The sheet getting its size once the modal is presented.
  useLayoutEffect(() => {
    const box = sheet.current;
    if (!box) return;
    let frame = 0;
    // Next frame, not inside the callback: resizing the sheet from here would resize what is
    // being observed and trip the browser's "ResizeObserver loop" error.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        measure.current();
      });
    });
    observer.observe(box);
    const touch = () => {
      touched.current = true;
    };
    box.addEventListener('pointerdown', touch, { capture: true, once: true });
    document.addEventListener('keydown', touch, { capture: true, once: true });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      box.removeEventListener('pointerdown', touch, { capture: true });
      document.removeEventListener('keydown', touch, { capture: true });
    };
  }, [sheet]);
}
