import { cn } from "../../lib/cn";
import type { DayTotal } from "../../lib/day-total";

const exact = (amount: number) => amount.toLocaleString("en-US");

// どの金額も同じ大きさの字で出すので、入らない桁は切り捨てる。
const shorten = (amount: number) =>
  amount < 100_000_000
    ? `${exact(Math.floor(amount / 10_000))}万`
    : `${exact(Math.floor(amount / 10_000_000) / 10)}億`;

// 狭いマスと、768px以上のマスに入る長さ。日付の右に出す低い画面（beside）は、
// 768px以上でも狭いほうを使う。
const NARROW_LENGTH = 7;
const WIDE_LENGTH = 10;

const textWithin = (amount: number, maxLength: number) => {
  const text = exact(amount);
  return text.length <= maxLength ? text : shorten(amount);
};

function Line({
  amount,
  sign = "",
  className,
}: {
  amount: number;
  sign?: string;
  className: string;
}) {
  const narrow = sign + textWithin(amount, NARROW_LENGTH);
  const wide = sign + textWithin(amount, WIDE_LENGTH);
  return (
    <span
      data-testid="calendar-amount"
      // 中の字だけで行の高さが決まるように、どちらもblockにする。
      className={cn(
        "block whitespace-nowrap font-bold tabular-nums",
        // 金額の長さで大きさを変えないように、マスの幅だけから決める。幅（--room）を、
        // 出す中で最も長い金額の幅（--longest、em。太字のヒラギノで測った値）で割る。
        "text-[length:min(var(--cap),calc(var(--room)/var(--longest)))]",
        className,
      )}
    >
      {narrow === wide ? (
        <span className="block">{narrow}</span>
      ) : (
        <>
          <span className="block md:hidden md:beside:block">{narrow}</span>
          <span className="hidden md:block md:beside:hidden">{wide}</span>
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
        "absolute inset-x-0 top-[25px] text-center [--cap:10px] [--longest:5.45] [--room:calc(100cqw/7-2px)]",
        "md:top-[34px] md:pl-2 md:text-left md:[--cap:14px] md:[--longest:7.25] md:[--room:calc(100cqw/7-12px)]",
        "tight:top-[23px] single:top-[22px]",
        "beside:top-px beside:flex beside:h-5 beside:flex-col beside:justify-center beside:left-[calc(50%+10px)] beside:text-left beside:[--cap:9px] beside:[--longest:5.45] beside:[--room:calc(100cqw/14-11px)]",
        "md:beside:top-[5px] md:beside:h-6 md:beside:left-8 md:beside:pl-0 md:beside:[--cap:11px] md:beside:[--longest:5.45] md:beside:[--room:calc(100cqw/7-34px)]",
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
