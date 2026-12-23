import { useState, useSyncExternalStore } from 'react';
import { APP_TIME_ZONE, localDateKey, monthOfDate, type DateKey, type MonthKey } from '../domain/time';
import { useServices } from './services';

/**
 * Fires when the day may have changed. An installed app is rarely restarted: it comes back
 * from the background days later, or stays open on a computer past midnight. Timers stand
 * still in the background, so coming back to the front is checked as well as the clock.
 */
function onDayMayChange(check: () => void): () => void {
  const timer = setInterval(check, 30_000);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('pageshow', check);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('pageshow', check);
  };
}

/**
 * Today's date in UTC+8; the component re-renders when it changes. Always use this for
 * 「今天」 on screen: a date worked out from ctx.now() while rendering goes stale overnight.
 */
export function useToday(): DateKey {
  const { ctx } = useServices();
  return useSyncExternalStore(onDayMayChange, () => localDateKey(ctx.now(), APP_TIME_ZONE));
}

/**
 * The month a page shows. Until another one is picked it is the current month, and it moves
 * on with the calendar; a month picked by hand stays. The setter takes a month, or a function
 * of the one shown, so that two quick taps on an arrow move two months.
 */
export function useShownMonth(today: DateKey): [MonthKey, (next: MonthKey | ((shown: MonthKey) => MonthKey)) => void] {
  const [picked, setPicked] = useState<MonthKey | null>(null);
  const current = monthOfDate(today);
  return [
    picked ?? current,
    (next) => {
      setPicked((old) => {
        const month = typeof next === 'function' ? next(old ?? current) : next;
        return month === current ? null : month;
      });
    },
  ];
}
