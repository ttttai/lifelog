import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * 月を移るボタンの見た目。2回続けて押しても、画面が拡大しないようにする。
 * 文字を大きくしても見出しの行が収まるように、幅は文字に合わせて広げない。
 */
export const monthButtonClass =
  "flex h-11 min-w-[44px] shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-xl aria-disabled:cursor-default aria-disabled:opacity-30";

const directions = {
  previous: { label: "前の月", Icon: ChevronLeft },
  next: { label: "次の月", Icon: ChevronRight },
};

// 押せないときもフォーカスが外れないように、disabledではなくaria-disabledにする。
export function MonthArrow({
  direction,
  label = directions[direction].label,
  onClick,
}: {
  direction: keyof typeof directions;
  /** 省略すると、前か次の月。 */
  label?: string;
  /** 省略すると、その先の月はない。 */
  onClick?: () => void;
}) {
  const { Icon } = directions[direction];
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={!onClick}
      onClick={onClick}
      className={monthButtonClass}
    >
      {/* 文字を大きくしても、ボタンの幅を広げない。 */}
      <Icon className="-mx-1 size-6" />
    </button>
  );
}
