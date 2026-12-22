import type { Recurring } from '../../domain/types';
import { weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';

/** 「每月 18 号」「每周四」「每年 3月5日」, from the frequency and the anchor date. */
export function scheduleLabel(rule: Pick<Recurring, 'frequency' | 'startDate'>): string {
  const [, month = 1, day = 1] = rule.startDate.split('-').map(Number);
  if (rule.frequency === 'weekly') return t.recurring.weekly(weekdayLabel(rule.startDate));
  if (rule.frequency === 'yearly') return t.recurring.yearly(month, day);
  return t.recurring.monthly(day);
}
