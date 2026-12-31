import {
  type CategoriesResponse,
  type Category,
  type CategoryDraft,
  type CategoryKind,
  type CategoryUsage,
  categoryProblemMessage,
  MOVE_TO_NONE,
  type TransactionKind,
} from "@lifelog/contract";
import {
  canMoveRecords,
  frequentCategories,
  recentUsePeriod,
  todayInJapan,
} from "@lifelog/domain";
import { AppError } from "../../../shared/application/app-error";
import type { Clock } from "../../../shared/application/clock";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

export async function listCategories(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  kind: CategoryKind,
): Promise<CategoriesResponse> {
  return { categories: await deps.categories.list(access, kind) };
}

/** 支出か収入の入力画面に並べる、よく使うカテゴリ。 */
export async function listFrequentCategories(
  deps: { categories: CategoryRepository; clock: Clock },
  access: GroupAccess,
  kind: TransactionKind,
): Promise<CategoriesResponse> {
  const period = recentUsePeriod(todayInJapan(deps.clock.now()));
  const [categories, uses] = await Promise.all([
    deps.categories.list(access, kind),
    deps.categories.countUsesByCategory(access, kind, period),
  ]);
  return { categories: frequentCategories(categories, uses) };
}

export async function createCategory(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  draft: CategoryDraft & { kind: CategoryKind },
): Promise<Category> {
  const category = await deps.categories.create(access, draft);
  if (!category) {
    throw new AppError("validation_failed", [
      // 件数の入力欄はないので、画面が理由を出せる名前の欄に付ける。
      { path: "name", message: categoryProblemMessage("name", "too_many") },
    ]);
  }
  return category;
}

export async function updateCategory(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  categoryId: string,
  draft: CategoryDraft,
): Promise<Category> {
  const category = await deps.categories.update(access, categoryId, draft);
  if (!category) throw new AppError("not_found");
  return category;
}

export async function setCategoryHidden(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  categoryId: string,
  hidden: boolean,
): Promise<Category> {
  const category = await deps.categories.setHidden(access, categoryId, hidden);
  if (!category) throw new AppError("not_found");
  return category;
}

export async function reorderCategories(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  { kind, categoryIds }: { kind: CategoryKind; categoryIds: string[] },
): Promise<CategoriesResponse> {
  const categories = await deps.categories.reorder(access, kind, categoryIds);
  if (!categories) throw new AppError("version_conflict");
  return { categories };
}

export async function getCategoryUsage(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  categoryId: string,
): Promise<CategoryUsage> {
  const usage = await deps.categories.countUses(access, categoryId);
  if (!usage) throw new AppError("not_found");
  return usage;
}

export async function deleteCategory(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  categoryId: string,
  moveTo: string | undefined,
): Promise<void> {
  if (moveTo !== undefined) {
    const from = await deps.categories.find(access, categoryId);
    if (!from) throw new AppError("not_found");
    const to =
      moveTo === MOVE_TO_NONE
        ? null
        : await deps.categories.find(access, moveTo);
    if (to === undefined || !canMoveRecords(from, to)) {
      throw new AppError("version_conflict");
    }
  }
  const result = await deps.categories.delete(
    access,
    categoryId,
    moveTo === MOVE_TO_NONE ? null : moveTo,
  );
  if (result === "not_found") throw new AppError("not_found");
  // 確かめた後に記録が増えたか、移す先を選べなくなった。
  if (result === "in_use") throw new AppError("version_conflict");
}
