import type { CategoryKind } from "./category-rules";

/** 削除するカテゴリの記録をtoに移せるか。nullはカテゴリなしで、予定だけが移せる。 */
export function canMoveRecords(
  from: { id: string; kind: CategoryKind },
  to: { id: string; kind: CategoryKind; hidden: boolean } | null,
): boolean {
  if (to === null) return from.kind === "event";
  return to.id !== from.id && to.kind === from.kind && !to.hidden;
}
