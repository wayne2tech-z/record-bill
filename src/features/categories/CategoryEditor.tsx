import {
  IonAlert,
  IonContent,
  IonIcon,
  IonModal,
  IonToggle,
} from "@ionic/react";
import { useLiveQuery } from "dexie-react-hooks";
import { arrowDown, arrowUp } from "ionicons/icons";
import { useState } from "react";
import { useServices } from "../../app/services";
import { moveBy } from "../../domain/order";
import type { Category, CategoryKind } from "../../domain/types";
import {
  addCategory,
  deleteCategory,
  isCategoryInUse,
  renameCategory,
  reorderCategories,
  setCategoryHidden,
  setCategoryIcon,
} from "../../persistence/categoryRepository";
import { t } from "../../shared/i18n";
import { CATEGORY_ICON_KEYS, categoryIcon } from "../../shared/icons";

interface CategoryEditorProps {
  isOpen: boolean;
  /** Category being edited; undefined to add one of `kind`. */
  category?: Category;
  kind: CategoryKind;
  /** Categories of the same kind in list order: duplicate-name check and 上移 / 下移. */
  siblings: readonly Category[];
  onClose: () => void;
}

export function CategoryEditor(props: CategoryEditorProps) {
  const { isOpen, category, onClose } = props;
  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      initialBreakpoint={1}
      breakpoints={[0, 1]}
      className="cat-editor-modal"
      aria-label={
        category ? t.categories.editor.titleEdit : t.categories.editor.titleNew
      }
    >
      {isOpen && <EditorBody {...props} />}
    </IonModal>
  );
}

function EditorBody({
  category,
  kind,
  siblings,
  onClose,
}: CategoryEditorProps) {
  const { ctx, personalLedger: ledger } = useServices();
  const e = t.categories.editor;
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? "other");
  const [hidden, setHidden] = useState(category?.isHidden ?? false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const inUse = useLiveQuery(
    () =>
      category ? isCategoryInUse(ctx, category.id) : Promise.resolve(false),
    [ctx, category],
  );

  // Live from the list, so the place updates as soon as a move lands.
  const order = siblings.map((s) => s.id);
  const place = category ? order.indexOf(category.id) : -1;
  const move = (delta: number) => {
    if (!category) return;
    const next = moveBy(order, category.id, delta);
    if (next) void reorderCategories(ctx, next);
  };

  const trimmed = name.trim();
  const taken = siblings.some(
    (s) => s.id !== category?.id && s.name.trim() === trimmed,
  );
  const problem =
    trimmed === "" ? e.nameRequired : taken ? e.nameTaken(trimmed) : null;

  async function save() {
    if (problem || saving) return;
    setSaving(true);
    if (category) {
      if (trimmed !== category.name)
        await renameCategory(ctx, category.id, trimmed);
      if (icon !== category.icon) await setCategoryIcon(ctx, category.id, icon);
      if (hidden !== category.isHidden)
        await setCategoryHidden(ctx, category.id, hidden);
    } else {
      const created = await addCategory(ctx, {
        ledgerId: ledger.id,
        kind,
        name: trimmed,
        icon,
      });
      if (hidden) await setCategoryHidden(ctx, created.id, true);
    }
    onClose();
  }

  return (
    <IonContent className="cated-content">
      <form
        className="cated"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="cated-head">
          <button type="button" className="cated-link" onClick={onClose}>
            {t.common.cancel}
          </button>
          <h2 className="cated-title">{category ? e.titleEdit : e.titleNew}</h2>
          <button
            type="submit"
            className="cated-link strong"
            disabled={problem !== null || saving}
          >
            {e.save}
          </button>
        </div>

        <label className="cated-field">
          <span>{e.name}</span>
          <div className="cated-name">
            <IonIcon icon={categoryIcon(icon)} aria-hidden="true" />
            <input
              value={name}
              placeholder={e.namePlaceholder}
              maxLength={12}
              autoComplete="off"
              aria-invalid={taken}
              onChange={(ev) => {
                setName(ev.target.value);
              }}
            />
          </div>
          {taken && <small className="cated-error">{problem}</small>}
        </label>

        <div className="cated-field" role="radiogroup" aria-label={e.icon}>
          <span>{e.icon}</span>
          <div className="cated-icons">
            {CATEGORY_ICON_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={icon === key}
                aria-label={t.categories.iconNames[key] ?? key}
                className={`cated-icon${icon === key ? " on" : ""}`}
                onClick={() => {
                  setIcon(key);
                }}
              >
                <IonIcon icon={categoryIcon(key)} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        {category && place >= 0 && (
          // Dragging needs a long press and is hard with VoiceOver; these do the same, one place at a time.
          <div className="cated-field">
            <span>{e.order}</span>
            <div className="cated-order">
              <span className="cated-place" aria-live="polite">
                {e.orderOf(place + 1, order.length)}
              </span>
              <span className="cated-moves">
                <button
                  type="button"
                  className="cated-move"
                  disabled={place === 0}
                  onClick={() => {
                    move(-1);
                  }}
                >
                  <IonIcon icon={arrowUp} aria-hidden="true" />
                  {e.moveUp}
                </button>
                <button
                  type="button"
                  className="cated-move"
                  disabled={place === order.length - 1}
                  onClick={() => {
                    move(1);
                  }}
                >
                  <IonIcon icon={arrowDown} aria-hidden="true" />
                  {e.moveDown}
                </button>
              </span>
            </div>
          </div>
        )}

        <div className="cated-toggle">
          <IonToggle
            checked={hidden}
            onIonChange={(ev) => {
              setHidden(ev.detail.checked);
            }}
          >
            {e.hide}
          </IonToggle>
          <small>{e.hideHint}</small>
        </div>

        {category && (
          <div className="cated-danger">
            <button
              type="button"
              className="cated-delete"
              disabled={inUse !== false}
              onClick={() => {
                setConfirmDelete(true);
              }}
            >
              {e.delete}
            </button>
            {inUse === true && <small>{e.deleteUsed}</small>}
          </div>
        )}
      </form>

      {category && (
        <IonAlert
          isOpen={confirmDelete}
          header={e.deleteConfirmTitle}
          message={e.deleteConfirmMessage}
          buttons={[
            { text: t.common.cancel, role: "cancel" },
            {
              text: t.entries.delete,
              role: "destructive",
              handler: () => {
                void deleteCategory(ctx, category.id).then(onClose);
              },
            },
          ]}
          onDidDismiss={() => {
            setConfirmDelete(false);
          }}
        />
      )}
    </IonContent>
  );
}
