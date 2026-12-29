import type { CategorySearch } from "../features/categories/category-kinds";

// 知らない種類は、予定として扱う。
export const validateCategorySearch = ({
  kind,
}: Record<string, unknown>): CategorySearch => ({
  kind: kind === "expense" || kind === "income" ? kind : undefined,
});
