import type { TransactionKind } from "@lifelog/contract";
import { TextField } from "../../components/text-field";
import { cn } from "../../lib/cn";
import { useYenInput } from "../../lib/use-yen-input";
import { useKeypadInput } from "./use-amount-keypad";

// 標準の大きさでは30px。文字を大きくしても8桁が収まるように、画面の幅で抑える。
// 記号と数字がずれないように、高さと余白は文字の大きさに合わせる。
const sizeClass = "h-[calc(58em/30)] pb-[0.4em] text-[min(1.875rem,9.4vw)]";

type Props = {
  kind: TransactionKind;
  value: string;
  error?: string;
  readOnly: boolean;
  onChange: (amount: string) => void;
};

/** 支出か収入の金額。 */
export function AmountField({ kind, value, error, readOnly, onChange }: Props) {
  const color = kind === "expense" ? "text-expense" : "text-income";
  return (
    <div className="relative">
      <TextField
        label="金額"
        name="amount"
        placeholder="0"
        value={value}
        readOnly={readOnly}
        error={error}
        className={cn(
          sizeClass,
          "block pt-0 pl-[calc(28em/30)] placeholder:text-sub",
          color,
        )}
        {...useYenInput(onChange)}
        {...useKeypadInput()}
      />
      {/* 記号を押しても入力できるように、入力欄の上に重ねる。 */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-4 left-0 flex items-center font-bold",
          sizeClass,
          color,
        )}
      >
        ￥
      </span>
    </div>
  );
}
