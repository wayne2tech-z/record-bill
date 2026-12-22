/**
 * Moves `id` by `delta` places (-1 up, +1 down) within `ids` and returns the new order.
 * Returns null when the move would leave the list (already first or last) or `id` is absent.
 */
export function moveBy<T>(ids: readonly T[], id: T, delta: number): T[] | null {
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
