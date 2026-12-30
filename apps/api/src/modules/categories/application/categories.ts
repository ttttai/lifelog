import {
  type CategoriesResponse,
  type Category,
  type CategoryDraft,
  type CategoryKind,
  categoryProblemMessage,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

export async function listCategories(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  kind: CategoryKind,
): Promise<CategoriesResponse> {
  return { categories: await deps.categories.list(access, kind) };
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
