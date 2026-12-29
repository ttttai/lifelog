import type { FixedCost, Group, YearMonth } from "@lifelog/contract";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useId } from "react";
import { Chevron } from "../../components/chevron";
import { buttonVariants } from "../../components/ui/button";
import { cn } from "../../lib/cn";
import { ownerName } from "../../lib/member-owner";
import { formatYen } from "../../lib/yen";
import { EntryRowContent, entryRowClass } from "./entry-row";
import { type FixedCostItem, fixedCostSections } from "./fixed-cost-items";

type Props = {
  /** 読み終わるまで省略する。 */
  costs?: FixedCost[];
  month: YearMonth;
  thisMonth: YearMonth;
  members: Group["members"];
  /** 省略すると全体。 */
  member?: string;
  /** 読み込めなかったことを、別に知らせている。 */
  failed: boolean;
};

/** 表示中の月の固定費と合計。その月に入らないものは、下に分けて出す。 */
export function FixedCostList({
  costs,
  month,
  thisMonth,
  members,
  member,
  failed,
}: Props) {
  const sections =
    costs && fixedCostSections(costs, { month, members, member });
  const memberName = member && ownerName(member, members);
  // 先の月からは、行に出している内容で編集を開く。今月までなら、いつもの月にする。
  const opensShownMonth = month > thisMonth;
  const isEmpty = sections?.current.length === 0;

  return (
    <>
      {sections && (
        <Section
          name="毎月の固定費"
          items={sections.current}
          opensShownMonth={opensShownMonth}
          aside={
            <p className="shrink-0 text-sm font-bold text-expense tabular-nums">
              合計 {formatYen(sections.total)}
            </p>
          }
        />
      )}
      {/* 変わったことを読み上げるために、文がないときも置いておく。 */}
      <p
        role="status"
        className="py-6 text-center text-sm text-sub empty:hidden"
      >
        {sections
          ? isEmpty &&
            (memberName
              ? `この月に、${memberName}の固定費はありません`
              : "この月の固定費はありません")
          : !failed && "読み込み中…"}
      </p>
      {sections && (
        <>
          <Link
            to="/fixed-costs/new"
            className={cn(
              buttonVariants({ variant: "secondary" }),
              "text-[15px]",
            )}
          >
            ＋ 固定費を追加
          </Link>
          <p className="px-1 pt-3 text-xs text-sub">
            登録すると、毎月の合計とカテゴリ別に自動で入ります。
          </p>
          <div className="flex flex-col gap-1 pt-6 empty:hidden">
            <Section
              name="これから始まる固定費"
              items={sections.upcoming}
              opensShownMonth={opensShownMonth}
            />
            <Section
              name="終了した固定費"
              items={sections.ended}
              opensShownMonth={opensShownMonth}
            />
          </div>
        </>
      )}
    </>
  );
}

function Section({
  name,
  items,
  opensShownMonth,
  aside,
}: {
  name: string;
  items: FixedCostItem[];
  opensShownMonth: boolean;
  /** 見出しの右に出すもの。 */
  aside?: ReactNode;
}) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-3 px-1 pt-1">
        <h2 id={headingId} className="text-xs/5 font-bold text-sub">
          {name}
        </h2>
        {aside}
      </div>
      <ul className="flex flex-col gap-1.5 pt-1.5 pb-4">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to="/fixed-costs/$fixedCostId/edit"
              params={{ fixedCostId: item.id }}
              search={opensShownMonth ? { from: item.month } : {}}
              className={cn(entryRowClass, "items-stretch")}
            >
              <EntryRowContent {...item}>
                {item.plan && (
                  <p className="mt-0.5 text-[11px]/4 font-bold text-ink/70">
                    {item.plan}
                  </p>
                )}
              </EntryRowContent>
              <Chevron className="self-center" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
