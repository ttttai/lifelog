import type { Category, CategoryDraft } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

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
