import { cn } from "../../lib/cn";

/** 万円未満を切り捨てた金額。 */
const inTenThousands = (amount: number) =>
  `${Math.floor(amount / 10_000).toLocaleString("en-US")}万`;

const exact = (amount: number) => amount.toLocaleString("en-US");

// これより長いと、狭い画面のマスでは、字を小さくしても読める大きさで入らない。
const NARROW_LENGTH = 9;
// 768px以上のマスに入る長さ。
const WIDE_LENGTH = 11;

const shorten = (amount: number, maxLength: number) => {
  const text = exact(amount);
  return text.length <= maxLength ? text : inTenThousands(amount);
};

// 使える幅（--room）を、その文字数で最も長くなる幅（em）で割る。
// 幅が足りていれば、もとの大きさ（--cap）のままになる。
function sizeClass(text: string) {
  // 「万」は、数字の2文字分として数える。
  const length = text.length + (text.endsWith("万") ? 1 : 0);
  if (length <= 6)
    return "text-[length:min(var(--cap),calc(var(--room)/4.05))]";
  if (length <= 8)
    return "text-[length:min(var(--cap),calc(var(--room)/5.05))]";
  return "text-[length:min(var(--cap),calc(var(--room)/5.95))]";
}

// WIDE_LENGTHまでの金額が入る大きさ。
const WIDE_CLASS = "text-[length:min(var(--cap),calc(var(--room)/7.25))]";

function Line({
  amount,
  sign = "",
  className,
}: {
  amount: number;
  sign?: string;
  className: string;
}) {
  const narrow = sign + shorten(amount, NARROW_LENGTH);
  const wide = sign + shorten(amount, WIDE_LENGTH);
  return (
    <span
      data-testid="calendar-amount"
      // 中の字だけで行の高さが決まるように、どちらもblockにする。
      className={cn("block whitespace-nowrap tabular-nums", className)}
    >
      {narrow === wide ? (
        <span className={cn("block", sizeClass(narrow))}>{narrow}</span>
      ) : (
        <>
          <span className={cn("block md:hidden", sizeClass(narrow))}>
            {narrow}
          </span>
          <span className={cn("block max-md:hidden", WIDE_CLASS)}>{wide}</span>
        </>
      )}
    </span>
  );
}

type Props = {
  expense: number;
  income: number;
  /** 前後の月の日付。 */
  faint: boolean;
};

/** マスに重ねる、その日の支出と収入。正確な金額は、マスの名前で読み上げる。 */
export function DayAmounts({ expense, income, faint }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-x-0 top-[25px] text-center [--room:calc(100cqw/7-2px)]",
        "md:top-[34px] md:pl-2 md:text-left md:[--room:calc(100cqw/7-12px)]",
        // 2行入らない高さでは、日付の右に出す。
        "low:top-px low:flex low:h-5 low:flex-col low:justify-center low:left-[calc(50%+10px)] low:text-left low:[--room:calc(100cqw/14-11px)]",
        "md:low:top-[5px] md:low:h-6 md:low:left-8 md:low:pl-0 md:low:[--room:calc(100cqw/7-34px)]",
        // 白い背景とのコントラスト比を、3以上に保つ。
        faint && "opacity-80",
      )}
    >
      {expense > 0 && (
        <Line
          amount={expense}
          className="text-expense font-bold leading-4 [--cap:12px] md:leading-5 md:[--cap:14px] low:leading-[9px] low:[--cap:9px] md:low:leading-3 md:low:[--cap:11px]"
        />
      )}
      {income > 0 && (
        <Line
          amount={income}
          sign="+"
          className="text-income leading-3 [--cap:10px] md:leading-4 md:[--cap:12px] low:leading-[9px] low:[--cap:9px] md:low:leading-3 md:low:[--cap:11px]"
        />
      )}
    </span>
  );
}
