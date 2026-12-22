import type { CSSProperties } from 'react';

/**
 * Font size for a big figure that must fit on one line: the design size (which follows
 * Dynamic Type), but never wider than the space it has. Archivo digits at 78% width
 * are about 0.5em wide each, so N characters need about 0.5 * N em.
 *
 *   fitFigure('3,412.65', 'min(calc(56 * var(--u)), 68px)', '100vw - 110px')
 */
export function fitFigure(text: string, designSize: string, available: string): CSSProperties {
  const chars = Math.max(1, text.length);
  return { fontSize: `min(${designSize}, calc((${available}) / ${(chars * 0.5).toFixed(2)}))` };
}
