import type { Category } from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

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
