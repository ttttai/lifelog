import type { Category } from "@lifelog/contract";

/** 一覧の画面でする変更。 */
export type CategoryChange =
  // 非表示のものも含む、すべての番号。
  | { type: "order"; categoryIds: string[] }
  | { type: "visibility"; categoryId: string; hidden: boolean };

/** 保存を待つ間も、変更した後の一覧を出すために使う。 */
export function applyChange(
  categories: Category[],
  change: CategoryChange,
): Category[] {
  if (change.type === "visibility") {
    return categories.map((category) =>
      category.id === change.categoryId
        ? { ...category, hidden: change.hidden }
        : category,
    );
  }
  const rest = new Map(categories.map((category) => [category.id, category]));
  const ordered = change.categoryIds.flatMap((id) => {
    const category = rest.get(id);
    rest.delete(id);
    return category ? [category] : [];
  });
  // 並び替えた後に相手が足したもの。
  return [...ordered, ...rest.values()];
}

/** 表示しているものだけの順番で、fromからtoへ移す。非表示のものの場所は変えない。 */
export function moveShown(
  categories: Category[],
  from: number,
  to: number,
): Category[] {
  const shown = categories.filter(({ hidden }) => !hidden);
  shown.splice(to, 0, ...shown.splice(from, 1));
  return categories.map((category) =>
    category.hidden ? category : (shown.shift() ?? category),
  );
}

export type Box = { top: number; bottom: number };

/** fromの行をoffsetだけ動かすと、何番目に入るか。端がほかの行の真ん中を越えると入れ替わる。 */
export function dropIndex(boxes: Box[], from: number, offset: number): number {
  const moved = boxes[from];
  if (!moved) return from;
  const middle = ({ top, bottom }: Box) => (top + bottom) / 2;
  const passedAbove = boxes
    .slice(0, from)
    .filter((box) => moved.top + offset < middle(box)).length;
  const passedBelow = boxes
    .slice(from + 1)
    .filter((box) => moved.bottom + offset > middle(box)).length;
  return from - passedAbove + passedBelow;
}
