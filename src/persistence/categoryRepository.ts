import type { Category, CategoryKind, UUID } from '../domain/types';
import { RepoError, type RepoContext } from './context';

export interface NewCategoryInput {
  ledgerId: UUID;
  kind: CategoryKind;
  name: string;
  icon: string;
}

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new RepoError('category-name-empty');
  return trimmed;
}

export async function addCategory(ctx: RepoContext, input: NewCategoryInput): Promise<Category> {
  const { db } = ctx;
  return db.transaction('rw', [db.ledgers, db.categories], async () => {
    if (!(await db.ledgers.get(input.ledgerId))) throw new RepoError('ledger-not-found');
    const siblings = await db.categories.where('ledgerId').equals(input.ledgerId).toArray();
    const now = ctx.now();
    const category: Category = {
      id: ctx.newId(),
      ledgerId: input.ledgerId,
      kind: input.kind,
      presetKey: null,
      name: cleanName(input.name),
      icon: input.icon,
      colorHex: '',
      sortOrder: siblings.reduce((max, c) => Math.max(max, c.sortOrder + 1), 0),
      isHidden: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.categories.add(category);
    return category;
  });
}

export async function renameCategory(ctx: RepoContext, id: UUID, name: string): Promise<void> {
  const changed = await ctx.db.categories.update(id, { name: cleanName(name), updatedAt: ctx.now() });
  if (changed === 0) throw new RepoError('category-not-found');
}

export async function setCategoryIcon(ctx: RepoContext, id: UUID, icon: string): Promise<void> {
  const changed = await ctx.db.categories.update(id, { icon, updatedAt: ctx.now() });
  if (changed === 0) throw new RepoError('category-not-found');
}

export async function setCategoryHidden(ctx: RepoContext, id: UUID, isHidden: boolean): Promise<void> {
  const changed = await ctx.db.categories.update(id, { isHidden, updatedAt: ctx.now() });
  if (changed === 0) throw new RepoError('category-not-found');
}

export async function reorderCategories(ctx: RepoContext, orderedIds: readonly UUID[]): Promise<void> {
  const { db } = ctx;
  const now = ctx.now();
  await db.transaction('rw', db.categories, async () => {
    for (const [index, id] of orderedIds.entries()) {
      await db.categories.update(id, { sortOrder: index, updatedAt: now });
    }
  });
}

/**
 * A category referenced by any entry, budget or recurring bill, including soft-deleted entries
 * that can still be undone, is "in use" and can only be hidden.
 */
export async function isCategoryInUse(ctx: RepoContext, id: UUID): Promise<boolean> {
  const { db } = ctx;
  const [entries, budgets, recurrings] = await Promise.all([
    db.entries.where('categoryId').equals(id).count(),
    db.budgets.where('categoryId').equals(id).count(),
    db.recurrings.where('categoryId').equals(id).count(),
  ]);
  return entries + budgets + recurrings > 0;
}

export async function deleteCategory(ctx: RepoContext, id: UUID): Promise<void> {
  const { db } = ctx;
  await db.transaction('rw', [db.categories, db.entries, db.budgets, db.recurrings], async () => {
    if (!(await db.categories.get(id))) throw new RepoError('category-not-found');
    if (await isCategoryInUse(ctx, id)) throw new RepoError('category-in-use');
    await db.categories.delete(id);
  });
}

export async function listCategories(ctx: RepoContext, ledgerId: UUID): Promise<Category[]> {
  const categories = await ctx.db.categories.where('ledgerId').equals(ledgerId).toArray();
  return categories.sort((a, b) => a.sortOrder - b.sortOrder);
}
