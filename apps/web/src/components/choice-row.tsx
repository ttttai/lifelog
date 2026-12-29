import type { ReactNode } from "react";
import { ignoreRepeatedTap } from "../lib/use-repeated-tap";

type Props = {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
};

/** 選ぶと閉じる画面の1行。1日の詳細の予定と同じ見た目で、選んであるものには印を付ける。 */
export function ChoiceRow({ selected, onClick, children }: Props) {
  return (
    <button
      type="button"
      aria-current={selected || undefined}
      onClick={(event) => {
        ignoreRepeatedTap(event);
        onClick();
      }}
      className="flex min-h-[52px] w-full cursor-pointer gap-2.5 rounded-[10px] bg-surface px-3.5 text-left focus-visible:outline-2 focus-visible:outline-link"
    >
      {children}
      {selected && (
        <svg
          aria-hidden="true"
          viewBox="0 0 14 10"
          className="ml-auto h-2.5 w-3.5 shrink-0 self-center overflow-visible fill-none stroke-link stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M0 5L5 10L14 0" />
        </svg>
      )}
    </button>
  );
}
