import { useSyncExternalStore } from 'react';

/**
 * A computer or a landscape iPad: room for the bill list and the month calendar side by
 * side. Keep in step with the 1024px media queries in entries.css and theme.css.
 */
export const WIDE_QUERY = '(min-width: 1024px)';

function subscribe(query: string, onChange: () => void): () => void {
  const list = window.matchMedia(query);
  list.addEventListener('change', onChange);
  return () => {
    list.removeEventListener('change', onChange);
  };
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => subscribe(query, onChange),
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export function useWide(): boolean {
  return useMediaQuery(WIDE_QUERY);
}
