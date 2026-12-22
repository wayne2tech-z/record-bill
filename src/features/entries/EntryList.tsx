import {
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
} from "@ionic/react";
import { swapHorizontalOutline } from "ionicons/icons";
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
import { dateLabel, relativeDayLabel, weekdayLabel } from "../../shared/format";
import { t } from "../../shared/i18n";
import { categoryIcon, categoryTone } from "../../shared/icons";
import "./entries.css";

interface EntryListProps {
  days: DayGroup[];
  today: DateKey;
  currency: string;
  accounts: ReadonlyMap<UUID, Account>;
  categories: ReadonlyMap<UUID, Category>;
  /** Entry just saved: its icon pops in and it carries 「刚记下」. */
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
 * Bills grouped by day, the way most Chinese bookkeeping apps show them: a grey band
 * per day with that day's total, then one row per entry with a round category icon,
 * the title over "time · category · account", and the exact amount on the right.
 */
export function EntryList({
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
}: EntryListProps) {
  return (
    <div className="el" data-testid="entry-list">
      {days.map((day) => {
        const relative = relativeDayLabel(day.date, today);
        const date = dateLabel(day.date, today);
        return (
          <section
            key={day.date}
            className="el-day"
            aria-label={`${relative} ${weekdayLabel(day.date)}`}
          >
            <header className="el-dayh">
              <h2 className="el-dayt">
                <span className="el-date">{date}</span>
                <span className="el-dsub">{weekdayLabel(day.date)}</span>
                {relative !== date && <span className="el-dsub">{relative}</span>}
              </h2>
              <span className="el-dsum" data-testid="day-total">
                {day.income > 0 && (
                  <span className="el-dsum-item mint">
                    {t.entries.dayIncome}
                    <span className="num">
                      {formatMinor(day.income, currency, { sign: "always" })}
                    </span>
                  </span>
                )}
                {(day.expense > 0 || day.income === 0) && (
                  <span className="el-dsum-item">
                    {t.entries.daySpent}
                    <span className="num">
                      {formatMinor(day.expense, currency)}
                    </span>
                  </span>
                )}
              </span>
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
        );
      })}
    </div>
  );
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
  // Without a note the title already is the category; do not say it twice.
  const showCategory = !!entry.note && entry.categoryId !== contextCategoryId;
  const showAccount = showAccounts && entry.accountId !== contextAccountId;

  const sub: string[] = [localTimeOfDay(entry.occurredAt, APP_TIME_ZONE)];
  if (entry.type === "transfer") {
    sub.push(
      transferSign === 0
        ? `${from} → ${to ?? ""}`
        : transferSign < 0
          ? t.entries.transferTo(to ?? "")
          : t.entries.transferFrom(from),
    );
  } else {
    const categoryText = showCategory ? categoryName(entry, categories) : null;
    if (categoryText) sub.push(categoryText);
    if (showAccount) sub.push(from);
  }

  const icon =
    entry.type === "transfer"
      ? swapHorizontalOutline
      : categoryIcon(category?.icon ?? "other");
  const tone =
    entry.type === "transfer" ? "slate" : categoryTone(category?.icon ?? "other");

  return (
    <IonItemSliding className="el-slide">
      <IonItem
        button
        detail={false}
        lines="none"
        className="el-item"
        data-testid="entry-row"
        onClick={() => {
          onEdit(entry);
        }}
      >
        <div className="el-row">
          <span
            className={`el-ic tone-${tone}${fresh ? " fresh" : ""}`}
            aria-hidden="true"
          >
            <IonIcon icon={icon} />
          </span>
          <span className="el-main">
            <span className="el-name">
              <span className="el-title">{title}</span>
              {fresh && <span className="el-fresh">{t.entries.fresh}</span>}
            </span>
            <span className="el-sub num">{sub.join(" · ")}</span>
          </span>
          <span className={`el-amt num ${kind}`} data-testid="entry-amount">
            {amountText}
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
