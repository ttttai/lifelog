/**
 * 月を移るボタンの見た目。2回続けて押しても、画面が拡大しないようにする。
 * 文字を大きくしても見出しの行が収まるように、幅は文字に合わせて広げない。
 */
export const monthButtonClass =
  "flex h-11 min-w-[44px] shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-xl aria-disabled:cursor-default aria-disabled:opacity-30";

const directions = {
  previous: { label: "前の月", path: "M8 2 2 8l6 6" },
  next: { label: "次の月", path: "m2 2 6 6-6 6" },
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
  const { path } = directions[direction];
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={!onClick}
      onClick={onClick}
      className={monthButtonClass}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 10 16"
        className="h-4 w-2.5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d={path} />
      </svg>
    </button>
  );
}
