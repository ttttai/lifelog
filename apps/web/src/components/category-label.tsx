import type { Category } from "@lifelog/contract";
import { categoryColors } from "../lib/category-colors";
import { cn } from "../lib/cn";

/** 色の丸と名前。なければ「なし」。長い名前は折り返す。 */
export function CategoryLabel({
  category,
}: {
  category: Pick<Category, "name" | "color"> | null;
}) {
  if (!category) return "なし";
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        className={cn(
          "size-3 shrink-0 rounded-full",
          categoryColors[category.color].dot,
        )}
      />
      <span className="min-w-0 wrap-anywhere">{category.name}</span>
    </span>
  );
}
