import {
  amountFor,
  effectiveMonthProblem,
  type FixedCost,
  type Group,
  revisionAt,
  type YearMonth,
} from "@lifelog/contract";
import { categoryColors } from "../../lib/category-colors";
import { monthLabel, shortMonthLabel } from "../../lib/date-label";
import { ownerName } from "../../lib/member-owner";
import { formatYen } from "../../lib/yen";
import { splitLabel } from "./entry-items";

type Members = Group["members"];
type Revision = FixedCost["revisions"][number];
type Shown = { month: YearMonth; members: Members; member?: string };

const amountOf = (revision: Revision, member?: string) =>
  amountFor({ ...revision, kind: "expense" }, member);

/** その月に入る固定費の、この後の予定。終わった後の変更は効かないので、書かない。 */
function planOf(
  { endMonth, revisions }: FixedCost,
  current: Revision,
  { month, member }: Shown,
) {
  const next = revisions.find(({ effectiveMonth }) => effectiveMonth > month);
  if (next && (endMonth === null || next.effectiveMonth <= endMonth)) {
    const from = `${shortMonthLabel(next.effectiveMonth, month)}から`;
    const amount = amountOf(next, member);
    return amount === amountOf(current, member)
      ? `${from}内容が変わります`
      : `${from}${formatYen(amount)}`;
  }
  return endMonth === null
    ? undefined
    : `${shortMonthLabel(endMonth, month)}まで`;
}

type Row = {
  /** 行に出している内容の月。 */
  month: YearMonth;
  /** いつからか、いつまでか、次にどう変わるか。 */
  plan: string | undefined;
};

function toItem(
  cost: FixedCost,
  revision: Revision,
  { month, plan }: Row,
  { members, member }: Shown,
) {
  const { category, dayOfMonth, memberId, shares, split } = revision;
  const payer = ownerName(memberId, members);
  return {
    id: cost.id,
    kind: "expense" as const,
    title: cost.name,
    colorClass: categoryColors[category.color].dot,
    details: [
      category.name,
      `毎月${dayOfMonth}日`,
      payer && `${payer}が支払い`,
      splitLabel({ splitMethod: split.method, memberId, shares }, members),
    ]
      .filter(Boolean)
      .join("・"),
    amount: amountOf(revision, member),
    month,
    plan,
  };
}

export type FixedCostItem = ReturnType<typeof toItem>;

/**
 * 表示中の月から見て、その月に入るもの、これから始まるもの、終了したものに分ける。
 * 選んだメンバーの負担が0円のものは含めない。
 */
export function fixedCostSections(costs: FixedCost[], shown: Shown) {
  const { month } = shown;
  const current: FixedCostItem[] = [];
  const upcoming: FixedCostItem[] = [];
  const ended: FixedCostItem[] = [];
  const add = (
    items: FixedCostItem[],
    cost: FixedCost,
    revision: Revision | undefined,
    row: Row,
  ) => {
    if (!revision || amountOf(revision, shown.member) === 0) return;
    items.push(toItem(cost, revision, row, shown));
  };

  for (const cost of costs) {
    const { endMonth, revisions } = cost;
    const [first] = revisions;
    const problem = effectiveMonthProblem(cost, month);
    if (first && problem === "before_start") {
      const { effectiveMonth } = first;
      add(upcoming, cost, first, {
        month: effectiveMonth,
        plan: `${monthLabel(effectiveMonth)}から`,
      });
    } else if (endMonth !== null && problem === "after_end") {
      const last = revisionAt(cost, endMonth);
      add(ended, cost, last, {
        month: endMonth,
        plan: `${monthLabel(endMonth)}まで`,
      });
    } else {
      const revision = revisionAt(cost, month);
      add(current, cost, revision, {
        month,
        plan: revision && planOf(cost, revision, shown),
      });
    }
  }
  return {
    current,
    upcoming,
    ended,
    total: current.reduce((sum, { amount }) => sum + amount, 0),
  };
}
