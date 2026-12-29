import type { Category } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import type { CSSProperties, KeyboardEvent, PointerEvent, Ref } from "react";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { categorySearch } from "./category-kinds";

/** 並び替えの印。 */
export type RowHandle = {
  ref: Ref<HTMLButtonElement>;
  /** 使い方を書いた要素のid。 */
  descriptionId: string;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
  /** 上下の矢印キーで動かす。-1が上。 */
  onMove: (by: -1 | 1) => void;
};

type Props = {
  category: Category;
  /** 非表示のものにはない。 */
  handle?: RowHandle;
  linkRef: Ref<HTMLAnchorElement>;
  toggleRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  /** 並び替えの間だけある。動かしている行か、ほかの行か。 */
  dragging?: "self" | "other";
  style?: CSSProperties;
};

export function CategoryRow({
  category: { id, kind, name, color, hidden },
  handle,
  linkRef,
  toggleRef,
  onToggle,
  dragging,
  style,
}: Props) {
  const move = (event: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[event.key] as -1 | 1 | undefined;
    if (!by) return;
    // 画面が動かないようにする。
    event.preventDefault();
    handle?.onMove(by);
  };

  return (
    <li
      style={style}
      className={cn(
        "flex min-h-[52px] items-center border-b border-line bg-white",
        dragging === "self" &&
          "relative z-10 rounded-lg border-transparent shadow-lg",
        dragging === "other" &&
          "transition-transform duration-150 motion-reduce:transition-none",
      )}
    >
      {handle && (
        <button
          ref={handle.ref}
          type="button"
          aria-label={`${name}を並び替える`}
          aria-describedby={handle.descriptionId}
          onPointerDown={handle.onPointerDown}
          onKeyDown={move}
          // 印の上だけは、指で動かしても画面を送らない。
          className={cn(
            "-ml-3.5 flex size-11 shrink-0 touch-none items-center justify-center rounded-lg -outline-offset-4 select-none [-webkit-touch-callout:none]",
            dragging === "self" ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 12"
            className="h-3 w-4 overflow-visible fill-none stroke-faint stroke-2 [stroke-linecap:round]"
          >
            <path d="M1 1H15M1 6H15M1 11H15" />
          </svg>
        </button>
      )}
      <Link
        ref={linkRef}
        to="/settings/categories/$categoryId"
        params={{ categoryId: id }}
        search={categorySearch(kind)}
        draggable={false}
        className={cn(
          "flex min-h-[52px] min-w-0 flex-1 items-center gap-3 py-2 text-sm font-medium",
          // 印がなくても、丸の位置をそろえる。
          !handle && "pl-[30px] text-sub",
        )}
      >
        <span
          className={cn(
            "size-3.5 shrink-0 rounded-full",
            categoryColors[color].dot,
            hidden && "opacity-40",
          )}
        />
        <span className="min-w-0 wrap-anywhere">{name}</span>
      </Link>
      <button
        ref={toggleRef}
        type="button"
        aria-label={`${name}を${hidden ? "表示する" : "非表示にする"}`}
        onClick={onToggle}
        className="min-h-11 shrink-0 cursor-pointer pl-3 text-xs text-sub"
      >
        {hidden ? "表示する" : "非表示にする"}
      </button>
    </li>
  );
}
