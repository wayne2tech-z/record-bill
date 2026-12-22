import { isLive, type Entry, type EntryType, type IsoDateTime, type UUID } from './types';

export interface NoteSuggestion {
  note: string;
  /** The category this note is most often filed under (null for transfers). */
  categoryId: UUID | null;
}

/** A use loses half its weight every 30 days: often and lately both count. */
const HALF_LIFE_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;

/**
 * Notes typed before, for the 记一笔 sheet to offer as one-tap fill-ins.
 *
 * Only entries of the same type count. With a category picked, only notes used with that
 * category; with none picked, notes from any category. A query keeps the notes that contain
 * it (ignoring case) and drops the one it already equals. Ranked by "frecency": each use adds
 * a weight that halves every 30 days, so a note used a lot recently beats one used a lot
 * last year, and one used once yesterday.
 */
export function suggestNotes(
  entries: Iterable<Entry>,
  options: { type: EntryType; categoryId: UUID | null; query: string; now: IsoDateTime; limit?: number },
): NoteSuggestion[] {
  const { type, categoryId, now, limit = 8 } = options;
  const query = options.query.trim().toLowerCase();
  const nowMs = Date.parse(now);
  const byNote = new Map<string, { score: number; perCategory: Map<UUID | null, number> }>();

  for (const entry of entries) {
    if (!isLive(entry) || entry.type !== type) continue;
    const note = entry.note?.trim() ?? '';
    if (note === '') continue;
    if (categoryId !== null && entry.categoryId !== categoryId) continue;
    const ageDays = Math.max(0, (nowMs - Date.parse(entry.occurredAt)) / DAY_MS);
    const weight = 0.5 ** (ageDays / HALF_LIFE_DAYS);
    let stats = byNote.get(note);
    if (!stats) {
      stats = { score: 0, perCategory: new Map() };
      byNote.set(note, stats);
    }
    stats.score += weight;
    stats.perCategory.set(entry.categoryId, (stats.perCategory.get(entry.categoryId) ?? 0) + weight);
  }

  return [...byNote.entries()]
    .filter(([note]) => {
      const lower = note.toLowerCase();
      return query === '' || (lower.includes(query) && lower !== query);
    })
    .sort(([a, x], [b, y]) => y.score - x.score || a.localeCompare(b))
    .slice(0, limit)
    .map(([note, stats]) => ({
      note,
      categoryId: [...stats.perCategory.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null,
    }));
}
