import type { IsoDateTime } from '../../domain/types';

export const REMIND_AFTER_DAYS = 30;
const DAY_MS = 86_400_000;

export interface ReminderInput {
  lastBackupAt: IsoDateTime | null;
  firstLaunchAt: IsoDateTime | null;
  backupReminderDismissedAt: IsoDateTime | null;
}

/**
 * Days since the last backup when the 账单 page should nag, else null.
 *
 * - Nothing to lose yet (no entries): no reminder.
 * - Never backed up: counted from first launch.
 * - Closing the reminder hides it for another 30 days ("一次可关闭"), after which it
 *   comes back if there is still no newer backup.
 */
export function backupReminderDays(prefs: ReminderInput, now: IsoDateTime, hasEntries: boolean): number | null {
  if (!hasEntries) return null;
  const since = prefs.lastBackupAt ?? prefs.firstLaunchAt;
  if (since === null) return null;
  const nowMs = Date.parse(now);
  const days = Math.floor((nowMs - Date.parse(since)) / DAY_MS);
  if (days < REMIND_AFTER_DAYS) return null;
  const dismissed = prefs.backupReminderDismissedAt;
  if (dismissed !== null && nowMs - Date.parse(dismissed) < REMIND_AFTER_DAYS * DAY_MS) return null;
  return days;
}
