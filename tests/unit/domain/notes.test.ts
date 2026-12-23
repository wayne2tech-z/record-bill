import { describe, expect, it } from 'vitest';
import { suggestNotes } from '../../../src/domain/notes';
import { categoryId, entry } from './fixtures';

const NOW = '2026-12-21T04:40:00.000Z';
const dining = categoryId('dining');
const transport = categoryId('transport');
const salary = categoryId('salary');

const lunch = (when: string, note: string | null = '午餐') => entry('expense', 950, when, { category: 'dining', note });
const grab = (when: string) => entry('expense', 1800, when, { category: 'transport', note: 'Grab 上班' });

const ask = (entries: ReturnType<typeof entry>[], options: Partial<Parameters<typeof suggestNotes>[1]> = {}) =>
  suggestNotes(entries, { type: 'expense', categoryId: null, query: '', now: NOW, ...options }).map((s) => s.note);

describe('suggestNotes', () => {
  it('offers notes typed before, once each, trimmed, skipping empty ones', () => {
    const entries = [
      lunch('2026-12-20 12:00'),
      lunch('2026-12-19 12:00', '  午餐 '),
      lunch('2026-12-18 12:00', null),
      lunch('2026-12-17 12:00', '   '),
    ];
    expect(ask(entries)).toEqual(['午餐']);
  });

  it('with a category picked, offers only notes used with it', () => {
    const entries = [lunch('2026-12-20 12:00'), grab('2026-12-20 08:40')];
    expect(ask(entries, { categoryId: dining })).toEqual(['午餐']);
    expect(ask(entries, { categoryId: transport })).toEqual(['Grab 上班']);
    expect(ask(entries)).toHaveLength(2);
  });

  it('keeps types apart and ignores deleted entries', () => {
    const pay = entry('income', 650000, '2026-12-20 09:00', { category: 'salary', note: '工资' });
    const gone = { ...lunch('2026-12-20 12:00', '删掉的'), deletedAt: NOW };
    expect(ask([pay, gone])).toEqual([]);
    expect(suggestNotes([pay], { type: 'income', categoryId: salary, query: '', now: NOW })).toEqual([
      { note: '工资', categoryId: salary },
    ]);
  });

  it('ranks by use, with recent use weighing more than old use', () => {
    // Grab: 3 uses this week. 午餐: 5 uses half a year ago. 椰浆饭: once, yesterday.
    const entries = [
      ...['2026-12-18', '2026-12-19', '2026-12-20'].map((d) => grab(`${d} 08:40`)),
      ...['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05'].map((d) => lunch(`${d} 12:00`)),
      lunch('2026-12-20 12:00', '椰浆饭'),
    ];
    expect(ask(entries)).toEqual(['Grab 上班', '椰浆饭', '午餐']);
  });

  it('filters by what is typed, ignoring case, and drops an exact match', () => {
    const entries = [grab('2026-12-20 08:40'), lunch('2026-12-20 12:00'), lunch('2026-12-19 12:00', 'grab 回家')];
    expect(ask(entries, { query: 'GRAB' })).toEqual(['Grab 上班', 'grab 回家']);
    expect(ask(entries, { query: '午餐' })).toEqual([]);
  });

  it('names the category a note is filed under most, so tapping it can pick that too', () => {
    const entries = [
      grab('2026-12-20 08:40'),
      grab('2026-12-19 08:40'),
      entry('expense', 500, '2026-12-18 08:40', { category: 'other-expense', note: 'Grab 上班' }),
    ];
    expect(suggestNotes(entries, { type: 'expense', categoryId: null, query: '', now: NOW })).toEqual([
      { note: 'Grab 上班', categoryId: transport },
    ]);
  });

  it('stops at the limit', () => {
    const entries = Array.from({ length: 12 }, (_, i) => lunch(`2026-12-${String(i + 1).padStart(2, '0')} 12:00`, `备注 ${String(i)}`));
    expect(ask(entries)).toHaveLength(8);
    expect(ask(entries, { limit: 3 })).toEqual(['备注 11', '备注 10', '备注 9']);
  });
});
