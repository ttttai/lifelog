import { parseName } from "../text/parse-text";

export const CATEGORY_KINDS = ["event", "expense", "income"] as const;

export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const CATEGORY_COLORS = [
  "red",
  "orange",
  "amber",
  "lime",
  "green",
  "teal",
  "sky",
  "blue",
  "violet",
  "fuchsia",
  "pink",
  "slate",
  "peach",
  "yellow",
  "spring",
  "mint",
  "aqua",
  "lavender",
  "wine",
  "brown",
  "olive",
  "forest",
  "navy",
  "charcoal",
] as const;

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const CATEGORY_NAME_MAX_LENGTH = 20;
/** 1つの種類に作れる件数。非表示のものも数える。 */
export const CATEGORY_MAX_COUNT = 100;

export type CategoryDraft = { name: string; color: CategoryColor };

export type CategoryProblem =
  | "empty"
  | "too_long"
  | "invalid_color"
  // 件数は、保存するときに確かめる。
  | "too_many";

export type CategoryError = {
  path: keyof CategoryDraft;
  reason: CategoryProblem;
};

export function checkCategory(
  draft: CategoryDraft,
): { ok: true; value: CategoryDraft } | { ok: false; errors: CategoryError[] } {
  const errors: CategoryError[] = [];

  const name = parseName(draft.name, CATEGORY_NAME_MAX_LENGTH);
  if (!name.ok) errors.push({ path: "name", reason: name.reason });

  if (!CATEGORY_COLORS.includes(draft.color)) {
    errors.push({ path: "color", reason: "invalid_color" });
  }

  if (!name.ok || errors.length > 0) return { ok: false, errors };
  return { ok: true, value: { ...draft, name: name.value } };
}
