import {
  type AccountBookEntry,
  type Budget,
  budgetAt,
  budgetUsage,
  type BudgetGauge as Gauge,
  type YearMonth,
} from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useId, useState } from "react";
import { CategoryLabel } from "../../components/category-label";
import { Chevron } from "../../components/chevron";
import { buttonVariants } from "../../components/ui/button";
import { categoryColors } from "../../lib/category-colors";
import { cn } from "../../lib/cn";
import { ignoreRepeatedTap } from "../../lib/use-repeated-tap";
import { formatYen } from "../../lib/yen";
import type { CategoryAmount } from "./breakdown";
import { BudgetAmounts, BudgetGauge, BudgetLeft } from "./budget-gauge";

type Props = {
  /** すべての月の予算。読み終わるまで省略する。 */
  budgets?: Budget[];
  /** その月の日付の明細だけ。読み終わるまで省略する。 */
  entries?: AccountBookEntry[];
  month: YearMonth;
  /** メンバーを選んでいる。予算は二人で1つなので、出す金額は変わらない。 */
  hasMember: boolean;
  /** 読み込めなかったことを、別に知らせている。 */
  failed: boolean;
};

/** 表示中の月の予算と、使った額。 */
export function BudgetView({
  budgets,
  entries,
  month,
  hasMember,
  failed,
}: Props) {
  const budget = budgets && budgetAt(budgets, month);
  const isReady = budgets !== undefined && entries !== undefined;
  return (
    <>
      {budget && entries && (
        <Usage
          usage={budgetUsage(budget, entries)}
          month={month}
          hasMember={hasMember}
        />
      )}
      {isReady && !budget && <NoBudget month={month} />}
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p
        role="status"
        className="pt-10 text-center text-sm text-sub empty:hidden"
      >
        {!isReady && !failed && "読み込み中…"}
      </p>
    </>
  );
}

function NoBudget({ month }: { month: YearMonth }) {
  return (
    <div className="flex flex-col items-center pt-20 text-center">
      <h2 className="text-base font-bold">まだ予算がありません</h2>
      <p className="pt-3 text-[13px]/4 text-sub">
        食費や外食などに金額を決めると、
        <br />
        あといくら使えるかをここで見られます。
      </p>
      <Link
        to="/budgets/$month"
        params={{ month }}
        className={cn(buttonVariants(), "mt-7 w-50 text-[15px]")}
      >
        予算を決める
      </Link>
    </div>
  );
}

function Usage({
  usage: { total, items, buffer },
  month,
  hasMember,
}: {
  usage: ReturnType<typeof budgetUsage>;
  month: YearMonth;
  hasMember: boolean;
}) {
  const headingId = useId();
  const isOver = total.used > total.budget;
  return (
    <section aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-sm font-bold">
          {Number(month.slice(5))}月の予算{hasMember && "（二人の合計）"}
        </h2>
        <Link
          to="/budgets/$month"
          params={{ month }}
          // 見た目より広く押せるようにする。
          className="-my-2 flex min-h-11 shrink-0 items-center text-[13px] font-medium text-link"
        >
          予算を変更
        </Link>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 pb-2 tabular-nums">
        <p className={cn("text-[13px]", isOver ? "text-danger" : "text-sub")}>
          {!isOver && "あと "}
          <strong className={cn("text-2xl", !isOver && "text-ink")}>
            {formatYen(Math.abs(total.budget - total.used))}
          </strong>
          {isOver && " 超過"}
        </p>
        <p className="ml-auto text-[13px] text-sub">
          <BudgetAmounts gauge={total} />
        </p>
      </div>
      <BudgetGauge gauge={total} colorClass="bg-ink" className="h-3.5" />
      <ul className="mt-3.5 divide-y divide-line border-t border-line">
        {items.map(({ category, ...gauge }) => (
          <li key={category.id}>
            <CategoryLink id={category.id} className={rowClass}>
              <RowContent
                name={category.name}
                gauge={gauge}
                colorClass={categoryColors[category.color].dot}
                mark={<Chevron />}
              />
            </CategoryLink>
          </li>
        ))}
        <li>
          <BufferRow gauge={buffer} expenses={buffer.expenses} />
        </li>
      </ul>
    </section>
  );
}

const rowClass =
  "block w-full rounded-lg pt-2 pb-1.5 text-left focus-visible:outline-2 focus-visible:outline-link";

/** そのカテゴリの明細に進む。 */
function CategoryLink({
  id,
  className,
  children,
}: {
  id: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      to="/account-book"
      search={(current) => ({
        ...current,
        tab: "entries",
        category: id,
        // 予算は二人の合計なので、明細の合計と合うように、全体を出す。
        member: undefined,
      })}
      state={{ openedFromBreakdown: true }}
      // 同じ場所に明細の行が出るので、ダブルタップで編集まで開いてしまう。
      onClick={ignoreRepeatedTap}
      className={className}
    >
      {children}
    </Link>
  );
}

function RowContent({
  name,
  note,
  gauge,
  colorClass,
  mark,
}: {
  name: string;
  /** 名前の横に小さく出すもの。 */
  note?: string;
  gauge: Gauge;
  colorClass: string;
  /** 右端の印。 */
  mark?: ReactNode;
}) {
  return (
    <>
      <span className="flex items-center gap-2.5 text-sm/5">
        {/* 文字を大きくして名前と並ばないときは、残りを次の行に出す。 */}
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 font-bold">
          <span className="min-w-0 flex-[1_1_5rem] wrap-anywhere">
            {name}
            {note && (
              <>
                {" "}
                <span className="ml-1 text-[11px]/4 font-normal text-sub">
                  {note}
                </span>
              </>
            )}
          </span>{" "}
          <span className="ml-auto tabular-nums">
            <BudgetLeft gauge={gauge} />
          </span>
        </span>
        {/* 印のない行も、金額の右端をそろえる。 */}
        <span className="flex w-[5px] shrink-0 justify-center">{mark}</span>
      </span>
      <BudgetGauge gauge={gauge} colorClass={colorClass} className="mt-1" />{" "}
      <span className="block pt-0.5 text-right text-[11px]/4 text-sub tabular-nums">
        <BudgetAmounts gauge={gauge} />
      </span>
    </>
  );
}

/** 予算を付けていないカテゴリの支出を受け止める分。押すと、カテゴリごとの金額を開く。 */
function BufferRow({
  gauge,
  expenses,
}: {
  gauge: Gauge;
  expenses: CategoryAmount[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const listId = useId();
  const content = (mark?: ReactNode) => (
    <RowContent
      name="バッファ"
      note={expenses.map(({ category }) => category.name).join("、")}
      gauge={gauge}
      colorClass="bg-faint"
      mark={mark}
    />
  );
  if (expenses.length === 0) return <div className={rowClass}>{content()}</div>;
  return (
    <>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        onClick={() => setIsOpen(!isOpen)}
        className={cn(rowClass, "cursor-pointer")}
      >
        {content(<Chevron className={isOpen ? "-rotate-90" : "rotate-90"} />)}
      </button>
      {isOpen && (
        <ul
          id={listId}
          aria-label="バッファから使ったカテゴリ"
          className="mb-2 rounded-[10px] bg-surface px-3"
        >
          {expenses.map(({ category, amount }) => (
            <li key={category.id}>
              <CategoryLink
                id={category.id}
                className="flex min-h-11 items-center gap-2.5 py-1.5 text-[13px] focus-visible:outline-2 focus-visible:outline-link"
              >
                <span className="min-w-0 flex-1">
                  <CategoryLabel category={category} />
                </span>{" "}
                <span className="font-bold tabular-nums">
                  {formatYen(amount)}
                </span>
                <Chevron />
              </CategoryLink>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
