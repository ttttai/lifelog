import type { Category } from "@lifelog/contract";

/** 選んだカテゴリ。一覧を読まなくても出せるように、名前と色も持つ。 */
export type CategoryChoice = Pick<Category, "id" | "name" | "color">;
