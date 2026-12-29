import type { CategoriesResponse, CategoryKind } from "@lifelog/contract";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

export async function listCategories(
  deps: { categories: CategoryRepository },
  access: GroupAccess,
  kind: CategoryKind,
): Promise<CategoriesResponse> {
  return { categories: await deps.categories.list(access, kind) };
}
