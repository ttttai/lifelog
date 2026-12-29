import type { CategoryColor, CategoryKind } from "./category-rules";

/** グループを作ったときに入れるカテゴリ。種類ごとの並びもこの順にする。 */
export const DEFAULT_CATEGORIES: {
  kind: Exclude<CategoryKind, "event">;
  name: string;
  color: CategoryColor;
}[] = [
  { kind: "expense", name: "食費", color: "green" },
  { kind: "expense", name: "日用品", color: "teal" },
  { kind: "expense", name: "住居", color: "blue" },
  { kind: "expense", name: "水道光熱", color: "amber" },
  { kind: "expense", name: "通信", color: "sky" },
  { kind: "expense", name: "交通", color: "orange" },
  { kind: "expense", name: "娯楽", color: "violet" },
  { kind: "expense", name: "医療", color: "red" },
  { kind: "expense", name: "その他", color: "slate" },
  { kind: "income", name: "給与", color: "green" },
  { kind: "income", name: "その他", color: "slate" },
];
