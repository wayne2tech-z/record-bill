import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonPage,
  IonReorder,
  IonReorderGroup,
  IonSegment,
  IonSegmentButton,
  IonToolbar,
} from '@ionic/react';
import { add } from 'ionicons/icons';
import { useState } from 'react';
import { useServices } from '../../app/services';
import type { Category, CategoryKind } from '../../domain/types';
import { reorderCategories } from '../../persistence/categoryRepository';
import { useCategories } from '../../shared/data';
import { t } from '../../shared/i18n';
import { categoryIcon } from '../../shared/icons';
import { CategoryEditor } from './CategoryEditor';
import '../settings/settings.css';
import './categories.css';

export function CategoriesPage() {
  const { ctx, personalLedger: ledger } = useServices();
  const categories = useCategories(ctx, ledger.id);
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [editor, setEditor] = useState<{ open: boolean; category?: Category }>({ open: false });
  const c = t.categories;

  const list = (categories ?? []).filter((category) => category.kind === kind);

  return (
    <IonPage>
      <IonHeader className="ion-no-border">
        <IonToolbar className="sub-toolbar">
          <IonButtons slot="start">
            <IonBackButton defaultHref="/settings" text={c.back} aria-label={`返回${c.back}`} />
          </IonButtons>
          <IonButtons slot="end">
            <button
              type="button"
              className="cat-add"
              onClick={() => {
                setEditor({ open: true });
              }}
            >
              <IonIcon icon={add} aria-hidden="true" />
              {c.add}
            </button>
          </IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <h1 className="sub-title">{c.title}</h1>
        <IonSegment
          value={kind}
          className="cat-seg"
          onIonChange={(e) => {
            if (e.detail.value === 'expense' || e.detail.value === 'income') setKind(e.detail.value);
          }}
        >
          <IonSegmentButton value="expense">{c.expense}</IonSegmentButton>
          <IonSegmentButton value="income">{c.income}</IonSegmentButton>
        </IonSegment>

        <div className="set-group cat-list" data-testid="category-list">
          <IonReorderGroup
            disabled={false}
            onIonReorderEnd={(e) => {
              // complete(list) settles the moved row and returns the list in its new order.
              const ordered = e.detail.complete(list) as Category[];
              void reorderCategories(
                ctx,
                ordered.map((category) => category.id),
              );
            }}
          >
            {list.map((category) => (
              <IonItem
                key={category.id}
                button
                detail={false}
                lines="none"
                className="set-item cat-item"
                data-testid="category-row"
                onClick={() => {
                  setEditor({ open: true, category });
                }}
              >
                <div className={`set-row${category.isHidden ? ' cat-hidden' : ''}`}>
                  <IonIcon icon={categoryIcon(category.icon)} className="set-icon" aria-hidden="true" />
                  <span className="set-label">{category.name}</span>
                  {category.isHidden && <span className="cat-tag">{c.hidden}</span>}
                </div>
                <IonReorder slot="end" className="cat-handle" aria-label={`拖动排序：${category.name}`} />
              </IonItem>
            ))}
          </IonReorderGroup>
        </div>
        <p className="set-foot">{c.reorderHint}</p>
      </IonContent>

      <CategoryEditor
        isOpen={editor.open}
        category={editor.category}
        kind={kind}
        siblings={list}
        onClose={() => {
          setEditor({ open: false });
        }}
      />
    </IonPage>
  );
}
