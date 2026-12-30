import type { CategoryKind } from "@lifelog/contract";
import { cn } from "../../lib/cn";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { formatSignedYen, formatYen } from "../../lib/yen";

type Props = {
  category: { name: string; kind: CategoryKind };
  /** 絞り込んだ明細の合計。読み終わるまで省略する。 */
  total?: { expense: number; income: number };
  onClear: () => void;
};

/** 明細を絞り込んでいるカテゴリと、その合計。押すと絞り込みを外す。 */
export function CategoryFilter({
  category: { name, kind },
  total,
  onClear,
}: Props) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <button
        type="button"
        aria-label={`${name}の絞り込みを外す`}
        onClick={(event) => {
          // 消えた後の同じ場所に、明細の行が出る。
          ignoreRepeatedTap(event);
          onClear();
        }}
        // 見た目より広く押せるようにする。
        className="group flex min-h-11 max-w-full min-w-11 cursor-pointer items-center outline-none"
      >
        <span className="flex min-h-7 items-center gap-1.5 rounded-[14px] bg-ink px-4 py-1 text-xs/4 font-bold text-white outline-offset-2 group-focus-visible:outline-2 group-focus-visible:outline-link">
          <span className="wrap-anywhere">{name}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 8 8"
            className="size-2 shrink-0 fill-none stroke-current stroke-[1.5] [stroke-linecap:round]"
          >
            <path d="M0 0L8 8M8 0L0 8" />
          </svg>
        </span>
      </button>
      {total && (
        // 文字を大きくしてカテゴリと並ばないときは、次の行に出す。
        <p
          className={cn(
            "ml-auto text-[13px] font-bold tabular-nums",
            kind === "income" ? "text-income" : "text-expense",
          )}
        >
          合計{" "}
          {kind === "income"
            ? formatSignedYen(total.income)
            : formatYen(total.expense)}
        </p>
      )}
    </div>
  );
}
