import type { CategoryColor } from "@lifelog/contract";

/** dotは丸と細い線、strokeは円グラフ、barはカレンダーの帯の背景と文字。 */
export const categoryColors: Record<
  CategoryColor,
  { dot: string; stroke: string; bar: string }
> = {
  // Tailwindが拾えるように、クラス名は組み立てずに書く。
  red: {
    dot: "bg-category-red",
    stroke: "stroke-category-red",
    bar: "bg-category-red-soft text-category-red-ink",
  },
  orange: {
    dot: "bg-category-orange",
    stroke: "stroke-category-orange",
    bar: "bg-category-orange-soft text-category-orange-ink",
  },
  amber: {
    dot: "bg-category-amber",
    stroke: "stroke-category-amber",
    bar: "bg-category-amber-soft text-category-amber-ink",
  },
  lime: {
    dot: "bg-category-lime",
    stroke: "stroke-category-lime",
    bar: "bg-category-lime-soft text-category-lime-ink",
  },
  green: {
    dot: "bg-category-green",
    stroke: "stroke-category-green",
    bar: "bg-category-green-soft text-category-green-ink",
  },
  teal: {
    dot: "bg-category-teal",
    stroke: "stroke-category-teal",
    bar: "bg-category-teal-soft text-category-teal-ink",
  },
  sky: {
    dot: "bg-category-sky",
    stroke: "stroke-category-sky",
    bar: "bg-category-sky-soft text-category-sky-ink",
  },
  blue: {
    dot: "bg-category-blue",
    stroke: "stroke-category-blue",
    bar: "bg-category-blue-soft text-category-blue-ink",
  },
  violet: {
    dot: "bg-category-violet",
    stroke: "stroke-category-violet",
    bar: "bg-category-violet-soft text-category-violet-ink",
  },
  fuchsia: {
    dot: "bg-category-fuchsia",
    stroke: "stroke-category-fuchsia",
    bar: "bg-category-fuchsia-soft text-category-fuchsia-ink",
  },
  pink: {
    dot: "bg-category-pink",
    stroke: "stroke-category-pink",
    bar: "bg-category-pink-soft text-category-pink-ink",
  },
  slate: {
    dot: "bg-category-slate",
    stroke: "stroke-category-slate",
    bar: "bg-category-slate-soft text-category-slate-ink",
  },
};

/** カテゴリのない予定。 */
export const noCategoryColors = {
  dot: "bg-category-none",
  bar: "bg-category-none-soft text-category-none-ink",
};
