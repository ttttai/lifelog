import { cn } from "../../lib/cn";
import type { DayTotal } from "../../lib/day-total";

/** 万円未満を切り捨てた金額。 */
const inTenThousands = (amount: number) =>
  `${Math.floor(amount / 10_000).toLocaleString("en-US")}万`;

const exact = (amount: number) => amount.toLocaleString("en-US");

// これより長いと、狭い画面のマスでは、字を小さくしても読める大きさで入らない。
const NARROW_LENGTH = 7;
// 768px以上のマスに入る長さ。
const WIDE_LENGTH = 11;

const shorten = (amount: number, maxLength: number) => {
  const text = exact(amount);
  return text.length <= maxLength ? text : inTenThousands(amount);
};

// 使える幅（--room）を、その文字数で最も長くなる幅（em。太字のヒラギノで測った値）で割る。
// 幅が足りていれば、もとの大きさ（--cap）のままになる。
function sizeClass(text: string) {
  if (text.length <= 6)
    return "text-[length:min(var(--cap),calc(var(--room)/4.3))]";
  if (text.length <= 7)
    return "text-[length:min(var(--cap),calc(var(--room)/5))]";
  // 320pxでは、隣のマスとの間を狭めて、読める大きさ（--floor）を保つ。
  if (text.length <= 8 && !text.endsWith("万"))
    return "text-[length:clamp(var(--floor),calc(var(--room)/5.45),var(--cap))]";
  // 収入は1億円以上、支出は10億円以上。
  if (text.length <= 8)
    return "text-[length:min(var(--cap),calc(var(--room)/5.8))]";
  return "text-[length:min(var(--cap),calc(var(--room)/6.5))]";
}

// WIDE_LENGTHまでの金額が入る大きさ。
const wideClass = (text: string) =>
  text.length <= WIDE_LENGTH
    ? "text-[length:min(var(--cap),calc(var(--room)/7.25))]"
    : "text-[length:min(var(--cap),calc(var(--room)/8))]";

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
      className={cn(
        "block whitespace-nowrap font-bold tabular-nums",
        "[--cap:12px] md:[--cap:14px] tight:[--cap:11px] single:[--cap:10px] beside:[--cap:9px] md:beside:[--cap:11px]",
        className,
      )}
    >
      {narrow === wide ? (
        <span className={cn("block", sizeClass(narrow))}>{narrow}</span>
      ) : (
        <>
          <span className={cn("block md:hidden", sizeClass(narrow))}>
            {narrow}
          </span>
          <span className={cn("block max-md:hidden", wideClass(wide))}>
            {wide}
          </span>
        </>
      )}
    </span>
  );
}

type Props = DayTotal & {
  /** 前後の月の日付。 */
  faint: boolean;
};

/** マスに重ねる、その日の支出と収入。正確な金額は、マスの名前で読み上げる。 */
export function DayAmounts({ expense, income, faint }: Props) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // 日付の位置に合わせるので、行の高さも文字の大きさの設定によらないpxにする。
        "absolute inset-x-0 top-[25px] text-center [--floor:8px] [--room:calc(100cqw/7-4px)]",
        "md:top-[34px] md:pl-2 md:text-left md:[--room:calc(100cqw/7-12px)]",
        "tight:top-[23px] single:top-[22px]",
        "beside:top-px beside:flex beside:h-5 beside:flex-col beside:justify-center beside:left-[calc(50%+10px)] beside:text-left beside:[--floor:0px] beside:[--room:calc(100cqw/14-11px)]",
        "md:beside:top-[5px] md:beside:h-6 md:beside:left-8 md:beside:pl-0 md:beside:[--room:calc(100cqw/7-34px)]",
        // 白い背景とのコントラスト比を、3以上に保つ。
        faint && "opacity-80",
      )}
    >
      {expense > 0 && (
        <Line
          amount={expense}
          className="text-expense leading-[16px] md:leading-[20px] tight:leading-[12px] single:leading-[11px] beside:leading-[9px] md:beside:leading-[12px]"
        />
      )}
      {income > 0 && (
        <Line
          amount={income}
          sign="+"
          className={cn(
            "text-income leading-[12px] md:leading-[16px] tight:leading-[11px] single:leading-[11px] beside:leading-[9px] md:beside:leading-[12px]",
            expense > 0 && "single:hidden",
          )}
        />
      )}
    </span>
  );
}
