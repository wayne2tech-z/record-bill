import {
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
} from "@ionic/react";
import { arrowForward } from "ionicons/icons";
import { formatMinor } from "../../domain/money";
import {
  accountName,
  categoryName,
  entryTitle,
  toAccountName,
} from "../../domain/names";
import type { DayGroup } from "../../domain/stats";
import { APP_TIME_ZONE, localTimeOfDay, type DateKey } from "../../domain/time";
import type { Account, Category, Entry, UUID } from "../../domain/types";
import { capsuleHeight } from "../../shared/capsule";
import { dateLabel, relativeDayLabel, weekdayLabel } from "../../shared/format";
import { t } from "../../shared/i18n";
import { categoryIcon } from "../../shared/icons";

interface TimelineProps {
  days: DayGroup[];
  today: DateKey;
  currency: string;
  accounts: ReadonlyMap<UUID, Account>;
  categories: ReadonlyMap<UUID, Category>;
  /** Entry just saved: grows in and carries 「刚记下」. */
  freshId: UUID | null;
  /** On an account's own page: omit that account from rows and sign transfers from its side. */
  contextAccountId?: UUID;
  /** On a category's drill-down: the category name is implied, so rows omit it. */
  contextCategoryId?: UUID;
  /** False with 「使用多个账户」 off: rows leave out the account name. Default true. */
  showAccounts?: boolean;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

/**
 * The signature of direction 3: one vertical rail, a node per day, and every entry a
 * capsule whose height follows the log of its amount. The exact amount is always
 * printed beside it.
 */
export function Timeline({
  days,
  today,
  currency,
  accounts,
  categories,
  freshId,
  contextAccountId,
  contextCategoryId,
  showAccounts = true,
  onEdit,
  onDelete,
}: TimelineProps) {
  return (
    <div className="tl" data-testid="timeline">
      <div className="tl-rail" aria-hidden="true" />
      {days.map((day) => (
        <section
          key={day.date}
          className="tl-day"
          aria-label={dayHeading(day.date, today)}
        >
          <header className="tl-dayh">
            <span />
            <span className="tl-node" aria-hidden="true" />
            {/* Title and day total share a line until large text pushes the total below. */}
            <div className="tl-dayx">
              <h2 className="tl-dayt">
                {relativeDayLabel(day.date, today) ===
                dateLabel(day.date, today) ? (
                  dateLabel(day.date, today)
                ) : (
                  <>
                    {relativeDayLabel(day.date, today)}
                    <span className="tl-days">
                      {dateLabel(day.date, today)}
                    </span>
                  </>
                )}
                <span className="tl-days">{weekdayLabel(day.date)}</span>
              </h2>
              <span className="tl-dsum" data-testid="day-total">
                {day.income > 0 && (
                  <span className="tl-dsum-item mint">
                    <span className="tl-dsum-lab">{t.entries.dayIncome}</span>
                    <span className="num">
                      {formatMinor(day.income, currency, { sign: "always" })}
                    </span>
                  </span>
                )}
                {(day.expense > 0 || day.income === 0) && (
                  <span className="tl-dsum-item">
                    <span className="tl-dsum-lab">{t.entries.daySpent}</span>
                    <span className="num">
                      {formatMinor(day.expense, currency)}
                    </span>
                  </span>
                )}
              </span>
            </div>
          </header>
          {day.entries.map((entry) => (
            <Row
              key={entry.id}
              entry={entry}
              currency={currency}
              accounts={accounts}
              categories={categories}
              fresh={entry.id === freshId}
              contextAccountId={contextAccountId}
              contextCategoryId={contextCategoryId}
              showAccounts={showAccounts}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function dayHeading(date: DateKey, today: DateKey): string {
  return `${relativeDayLabel(date, today)} ${weekdayLabel(date)}`;
}

function Row({
  entry,
  currency,
  accounts,
  categories,
  fresh,
  contextAccountId,
  contextCategoryId,
  showAccounts,
  onEdit,
  onDelete,
}: {
  contextAccountId?: UUID;
  contextCategoryId?: UUID;
  showAccounts: boolean;
  entry: Entry;
  currency: string;
  accounts: ReadonlyMap<UUID, Account>;
  categories: ReadonlyMap<UUID, Category>;
  fresh: boolean;
  onEdit: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}) {
  const kind =
    entry.type === "income" ? "in" : entry.type === "transfer" ? "move" : "out";
  const category = entry.categoryId
    ? categories.get(entry.categoryId)
    : undefined;
  // On an account page a transfer has a direction: money left (-) or arrived (+).
  const transferSign =
    contextAccountId === undefined
      ? 0
      : entry.accountId === contextAccountId
        ? -1
        : 1;
  const amountText =
    entry.type === "transfer"
      ? transferSign === 0
        ? formatMinor(entry.amountMinor, currency)
        : formatMinor(transferSign * entry.amountMinor, currency, {
            sign: "always",
          })
      : formatMinor(
          entry.type === "expense" ? -entry.amountMinor : entry.amountMinor,
          currency,
          { sign: "always" },
        );
  const title = entryTitle(entry, categories);
  const from = accountName(entry, accounts);
  const to = toAccountName(entry, accounts);
  const height = capsuleHeight(entry.amountMinor);
  const showCategory = !!entry.note && entry.categoryId !== contextCategoryId;
  const showAccount = showAccounts && entry.accountId !== contextAccountId;
  // Without a category name or an account to show, the meta line would hold a lone icon
  // (an untitled entry on its own account's page, or any untitled entry with accounts off).
  const showMeta = entry.type === "transfer" || showCategory || showAccount;

  return (
    <IonItemSliding className="tl-slide">
      <IonItem
        button
        detail={false}
        lines="none"
        className="tl-item"
        data-testid="entry-row"
        onClick={() => {
          onEdit(entry);
        }}
      >
        <div className="tl-row">
          <span className="tl-time num">
            {localTimeOfDay(entry.occurredAt, APP_TIME_ZONE)}
          </span>
          <span
            className={`tl-cap ${kind}${fresh ? " fresh" : ""}`}
            style={{ height }}
            aria-hidden="true"
          />
          <span className="tl-main">
            <span className="tl-name">
              <span className="tl-title">{title}</span>
              {fresh && <span className="tl-fresh">{t.entries.fresh}</span>}
              {/* Amount shares the title line so the meta line below can use the full width. */}
              <span className={`tl-amt num ${kind}`} data-testid="entry-amount">
                {amountText}
              </span>
            </span>
            {showMeta && (
              <span className="tl-meta">
                {entry.type === "transfer" ? (
                  transferSign === 0 ? (
                    <>
                      <span>{from}</span>
                      <IonIcon icon={arrowForward} aria-label="转入" />
                      <span>{to}</span>
                    </>
                  ) : (
                    <span className="tl-acc solo">
                      {transferSign < 0
                        ? t.entries.transferTo(to ?? "")
                        : t.entries.transferFrom(from)}
                    </span>
                  )
                ) : (
                  <>
                    <IonIcon
                      icon={categoryIcon(category?.icon ?? "other")}
                      aria-hidden="true"
                    />
                    {/* Without a note the title already is the category; do not say it twice. */}
                    {showCategory && (
                      <span className="tl-cat">
                        {categoryName(entry, categories)}
                      </span>
                    )}
                    {showAccount && (
                      <span className={showCategory ? "tl-acc" : "tl-acc solo"}>
                        {from}
                      </span>
                    )}
                  </>
                )}
              </span>
            )}
          </span>
        </div>
      </IonItem>
      <IonItemOptions side="end">
        <IonItemOption
          color="danger"
          expandable
          onClick={() => {
            onDelete(entry);
          }}
        >
          {t.entries.delete}
        </IonItemOption>
      </IonItemOptions>
    </IonItemSliding>
  );
}
