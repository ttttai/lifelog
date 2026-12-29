import {
  type Category,
  type CategoryDraft,
  type CategoryKind,
  categoryProblemMessage,
} from "@lifelog/contract";
import { AppError } from "../../../shared/application/app-error";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { CategoryRepository } from "./category-repository";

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
