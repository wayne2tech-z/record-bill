import { IonContent, IonIcon, IonPage } from '@ionic/react';
import { add, chevronBack, chevronForward } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import { useShownMonth, useToday } from '../../app/today';
import { calendarFacts, monthCells, spendLevels } from '../../domain/calendar';
import { indexById } from '../../domain/names';
import { entriesInMonth, groupByDay } from '../../domain/stats';
import { APP_TIME_ZONE, localDateKey, monthOfDate, shiftMonth, type DateKey } from '../../domain/time';
import type { Entry } from '../../domain/types';
import { useAccounts, useCategories, useLedgerEntries } from '../../shared/data';
import { dateLabel, formatRoughly, monthLabel, weekdayLabel } from '../../shared/format';
import { t } from '../../shared/i18n';
import { useAccountsEnabled } from '../accounts/accountsEnabled';
import { compactAmount, dayCellLabel, WEEK } from '../entries/calendarText';
import { EntryList } from '../entries/EntryList';
import { useNewEntry } from '../entries/NewEntry';
import { useEntryActions } from '../entries/useEntryActions';
import '../entries/entries.css';
import './calendar.css';

/**
 * 日历 (phone tab): the month as a calendar, darker where more was spent, with the picked
 * day's entries below. An empty past day offers to fill it in. A computer has the same
 * month beside its bill list instead (MonthCalendar).
 */
export function CalendarPage() {
  const { ctx, personalLedger: ledger } = useServices();
  const entries = useLedgerEntries(ctx, ledger.id);
  const categories = useCategories(ctx, ledger.id);
  const accounts = useAccounts(ctx, ledger.id);
  const accountsOn = useAccountsEnabled();
  const [page, setPage] = useState<HTMLElement | null>(null);

  const today = useToday();
  const currentMonth = monthOfDate(today);
  const [month, setMonth] = useShownMonth(today);
  // Null while on today, so the calendar moves on with the day.
  const [picked, setPicked] = useState<DateKey | null>(null);
  const pick = (date: DateKey) => {
    setPicked(date === today ? null : date);
  };
  const [freshId, setFreshId] = useState<string | null>(null);

  const showSaved = (saved: Entry, isNew: boolean) => {
    const date = localDateKey(saved.occurredAt, APP_TIME_ZONE);
    if (isNew) setFreshId(saved.id);
    setMonth(monthOfDate(date));
    pick(date);
  };
  const actions = useEntryActions({ page, onSaved: showSaved });
  // Added with the plus while looking at the calendar: go to its day. From another tab, stay put.
  const { lastAdded } = useNewEntry();
  const [seenAdded, setSeenAdded] = useState(lastAdded);
  if (lastAdded !== seenAdded) {
    setSeenAdded(lastAdded);
    if (lastAdded?.on === '/calendar') showSaved(lastAdded.entry, true);
  }

  const currency = ledger.baseCurrency;
  const ready = entries !== undefined && categories !== undefined && accounts !== undefined;
  const days = groupByDay(entriesInMonth(entries ?? [], month, APP_TIME_ZONE), APP_TIME_ZONE);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const levels = spendLevels(days);
  const firstEntryDay = groupByDay(entries ?? [], APP_TIME_ZONE).at(-1)?.date ?? null;
  const facts = calendarFacts(days, month, today, firstEntryDay);
  // Opens on today; an earlier month waits for a tap.
  const selected = picked?.startsWith(month) ? picked : month === currentMonth ? today : null;
  const day = selected ? byDate.get(selected) : undefined;

  const changeMonth = (delta: number) => {
    setMonth((m) => shiftMonth(m, delta));
    setPicked(null);
  };

  return (
    <IonPage ref={setPage}>
      <IonContent fullscreen>
        <div className="cday">
          <div className="bill-monthnav cday-nav">
            <button
              type="button"
              className="bill-iconbtn"
              aria-label={t.entries.prevMonth}
              onClick={() => {
                changeMonth(-1);
              }}
            >
              <IonIcon icon={chevronBack} aria-hidden="true" />
            </button>
            <h1 className="bill-month">{monthLabel(month)}</h1>
            <button
              type="button"
              className="bill-iconbtn"
              aria-label={t.entries.nextMonth}
              disabled={month >= currentMonth}
              onClick={() => {
                changeMonth(1);
              }}
            >
              <IonIcon icon={chevronForward} aria-hidden="true" />
            </button>
          </div>

          {ready && (
            <>
              <p className="cday-facts num" data-testid="calendar-facts">
                {facts.topDay !== null && facts.perDay !== null
                  ? t.calendar.facts(formatRoughly(facts.perDay, currency), Number(facts.topDay.slice(8, 10)))
                  : t.calendar.noSpending}
              </p>

              <section className="cday-card" aria-label={t.entries.calTitle(Number(month.slice(5, 7)))}>
                <div className="cday-week" aria-hidden="true">
                  {WEEK.map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>
                <div className="cday-grid">
                  {monthCells(month).map((date) => {
                    const dayNo = Number(date.slice(8, 10));
                    if (!date.startsWith(month)) return <span key={date} aria-hidden="true" />;
                    if (date > today) {
                      return (
                        <span key={date} className="cday-d future" aria-hidden="true">
                          <span className="cday-n">{dayNo}</span>
                        </span>
                      );
                    }
                    const group = byDate.get(date);
                    const on = date === selected;
                    return (
                      <button
                        key={date}
                        type="button"
                        className={`cday-d l${String(levels.get(date) ?? 0)}${on ? ' sel' : ''}`}
                        aria-pressed={on}
                        aria-label={dayCellLabel(date, today, group, currency)}
                        data-testid="calendar-day"
                        onClick={() => {
                          pick(date);
                        }}
                      >
                        <span className="cday-n">{date === today ? t.entries.today : dayNo}</span>
                        <span className="cday-v num">{group && group.expense > 0 ? compactAmount(group.expense, currency) : ''}</span>
                        {group && group.income > 0 && <i className="cday-in" />}
                      </button>
                    );
                  })}
                </div>
                <footer className="cday-legend">
                  <span>
                    <i className="l1" aria-hidden="true" />
                    <i className="l2" aria-hidden="true" />
                    <i className="l3" aria-hidden="true" />
                    {t.calendar.legendSpent}
                  </span>
                  <span>
                    <i className="cday-in" aria-hidden="true" />
                    {t.calendar.legendIncome}
                  </span>
                  {facts.emptyDays > 0 && (
                    <span className="cday-empty num" data-testid="calendar-empty-days">
                      {t.calendar.emptyDays(facts.emptyDays)}
                    </span>
                  )}
                </footer>
              </section>

              <div className="cday-list" data-testid="calendar-list">
                {day ? (
                  <EntryList
                    days={[day]}
                    today={today}
                    currency={currency}
                    accounts={indexById(accounts)}
                    categories={indexById(categories)}
                    freshId={freshId}
                    showAccounts={accountsOn}
                    onEdit={actions.openEdit}
                    onDelete={actions.remove}
                  />
                ) : selected ? (
                  <div className="cday-none">
                    <h2 className="el-dayt">
                      <span>{dateLabel(selected, today)}</span>
                      <span className="el-dsub">{weekdayLabel(selected)}</span>
                    </h2>
                    <p>{selected === today ? t.calendar.emptyToday : t.entries.emptyDay}</p>
                    {selected !== today && (
                      <button
                        type="button"
                        className="cday-fill"
                        onClick={() => {
                          actions.openNew({ date: selected });
                        }}
                      >
                        <IonIcon icon={add} aria-hidden="true" />
                        {t.calendar.fillIn}
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="cday-hint">{t.calendar.pick}</p>
                )}
              </div>
            </>
          )}
        </div>
      </IonContent>
      {actions.elements}
    </IonPage>
  );
}
