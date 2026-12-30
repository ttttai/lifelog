import type { Event } from "@lifelog/contract";
import { categoryColors, noCategoryColors } from "./category-colors";

/** 予定の色。カテゴリだけで決め、なければ灰色にする。 */
export const eventColor = (category: Event["category"]) =>
  category ? categoryColors[category.color] : noCategoryColors;
