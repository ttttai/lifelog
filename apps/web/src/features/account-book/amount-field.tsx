import type { TransactionKind } from "@lifelog/contract";
import { TextField } from "../../components/text-field";
import { cn } from "../../lib/cn";
import { useYenInput } from "./use-yen-input";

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
          "h-[58px] pt-0 pb-3 pl-7 text-[30px] placeholder:text-faint",
          color,
        )}
        {...useYenInput(onChange)}
      />
      {/* 記号を押しても入力できるように、入力欄の上に重ねる。 */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-4 left-0 flex h-[58px] items-center pb-3 text-[30px] font-bold",
          color,
        )}
      >
        ￥
      </span>
    </div>
  );
}
