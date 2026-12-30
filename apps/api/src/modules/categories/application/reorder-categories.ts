import type { CategoriesResponse, CategoryKind } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

export async function reorderCategories(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  { kind, categoryIds }: { kind: CategoryKind; categoryIds: string[] },
): Promise<CategoriesResponse> {
  const categories = await deps.categories.reorder(access, kind, categoryIds);
  if (!categories) throw new AppError("version_conflict");
  return { categories };
}
