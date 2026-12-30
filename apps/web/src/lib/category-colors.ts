import type { CategoryColor } from "@lifelog/contract";

/** dotは丸と細い線、checkは丸に重ねるチェック、strokeは円グラフ、barはカレンダーの帯の背景と文字。 */
export const categoryColors: Record<
  CategoryColor,
  { dot: string; check: string; stroke: string; bar: string }
> = {
  // Tailwindが拾えるように、クラス名は組み立てずに書く。
  red: {
    dot: "bg-category-red",
    check: "text-white",
    stroke: "stroke-category-red",
    bar: "bg-category-red-soft text-category-red-ink",
  },
  orange: {
    dot: "bg-category-orange",
    check: "text-white",
    stroke: "stroke-category-orange",
    bar: "bg-category-orange-soft text-category-orange-ink",
  },
  amber: {
    dot: "bg-category-amber",
    check: "text-white",
    stroke: "stroke-category-amber",
    bar: "bg-category-amber-soft text-category-amber-ink",
  },
  lime: {
    dot: "bg-category-lime",
    check: "text-white",
    stroke: "stroke-category-lime",
    bar: "bg-category-lime-soft text-category-lime-ink",
  },
  green: {
    dot: "bg-category-green",
    check: "text-white",
    stroke: "stroke-category-green",
    bar: "bg-category-green-soft text-category-green-ink",
  },
  teal: {
    dot: "bg-category-teal",
    check: "text-white",
    stroke: "stroke-category-teal",
    bar: "bg-category-teal-soft text-category-teal-ink",
  },
  sky: {
    dot: "bg-category-sky",
    check: "text-white",
    stroke: "stroke-category-sky",
    bar: "bg-category-sky-soft text-category-sky-ink",
  },
  blue: {
    dot: "bg-category-blue",
    check: "text-white",
    stroke: "stroke-category-blue",
    bar: "bg-category-blue-soft text-category-blue-ink",
  },
  violet: {
    dot: "bg-category-violet",
    check: "text-white",
    stroke: "stroke-category-violet",
    bar: "bg-category-violet-soft text-category-violet-ink",
  },
  fuchsia: {
    dot: "bg-category-fuchsia",
    check: "text-white",
    stroke: "stroke-category-fuchsia",
    bar: "bg-category-fuchsia-soft text-category-fuchsia-ink",
  },
  pink: {
    dot: "bg-category-pink",
    check: "text-white",
    stroke: "stroke-category-pink",
    bar: "bg-category-pink-soft text-category-pink-ink",
  },
  slate: {
    dot: "bg-category-slate",
    check: "text-white",
    stroke: "stroke-category-slate",
    bar: "bg-category-slate-soft text-category-slate-ink",
  },
  // 薄い色には、白いチェックが見えにくい。
  peach: {
    dot: "bg-category-peach",
    check: "text-ink",
    stroke: "stroke-category-peach",
    bar: "bg-category-peach-soft text-category-peach-ink",
  },
  yellow: {
    dot: "bg-category-yellow",
    check: "text-ink",
    stroke: "stroke-category-yellow",
    bar: "bg-category-yellow-soft text-category-yellow-ink",
  },
  spring: {
    dot: "bg-category-spring",
    check: "text-ink",
    stroke: "stroke-category-spring",
    bar: "bg-category-spring-soft text-category-spring-ink",
  },
  mint: {
    dot: "bg-category-mint",
    check: "text-ink",
    stroke: "stroke-category-mint",
    bar: "bg-category-mint-soft text-category-mint-ink",
  },
  aqua: {
    dot: "bg-category-aqua",
    check: "text-ink",
    stroke: "stroke-category-aqua",
    bar: "bg-category-aqua-soft text-category-aqua-ink",
  },
  lavender: {
    dot: "bg-category-lavender",
    check: "text-ink",
    stroke: "stroke-category-lavender",
    bar: "bg-category-lavender-soft text-category-lavender-ink",
  },
  wine: {
    dot: "bg-category-wine",
    check: "text-white",
    stroke: "stroke-category-wine",
    bar: "bg-category-wine-soft text-category-wine-ink",
  },
  brown: {
    dot: "bg-category-brown",
    check: "text-white",
    stroke: "stroke-category-brown",
    bar: "bg-category-brown-soft text-category-brown-ink",
  },
  olive: {
    dot: "bg-category-olive",
    check: "text-white",
    stroke: "stroke-category-olive",
    bar: "bg-category-olive-soft text-category-olive-ink",
  },
  forest: {
    dot: "bg-category-forest",
    check: "text-white",
    stroke: "stroke-category-forest",
    bar: "bg-category-forest-soft text-category-forest-ink",
  },
  navy: {
    dot: "bg-category-navy",
    check: "text-white",
    stroke: "stroke-category-navy",
    bar: "bg-category-navy-soft text-category-navy-ink",
  },
  charcoal: {
    dot: "bg-category-charcoal",
    check: "text-white",
    stroke: "stroke-category-charcoal",
    bar: "bg-category-charcoal-soft text-category-charcoal-ink",
  },
};

/** カテゴリのない予定。 */
export const noCategoryColors = {
  dot: "bg-category-none",
  bar: "bg-category-none-soft text-category-none-ink",
};
