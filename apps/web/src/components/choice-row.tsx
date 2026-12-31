import { Check } from "lucide-react";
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
        // 印の余白で、右端と文字の幅が変わらないようにする。
        <Check className="-mr-0.75 ml-auto size-5 shrink-0 self-center stroke-link" />
      )}
    </button>
  );
}
