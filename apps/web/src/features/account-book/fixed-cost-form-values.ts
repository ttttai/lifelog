import {
  addMonths,
  changesRevisions,
  type FixedCost,
  type FixedCostDraft,
  fixedCostDraftSchema,
  type Group,
  LAST_DATE,
  revisionAt,
  splitAmount,
  toYearMonth,
  type YearMonth,
} from "@lifelog/contract";
import type { CategoryChoice } from "../../lib/category-choice";
import { shortMonthLabel } from "../../lib/date-label";
import { selfFirst } from "../../lib/member-owner";
import type { ParsedDraft } from "../../lib/parse-draft";
import { formatYen, parseYen } from "../../lib/yen";
import { parseFilled } from "./parse-filled";
import {
  type SplitInput,
  splitDraft,
  splitValues,
  toText,
} from "./split-values";

/** 月によって変えられる内容。 */
export type FixedCostContentInput = SplitInput & {
  category: CategoryChoice | null;
  dayOfMonth: number;
};

export type FixedCostInput = {
  name: string;
  /** いつから始めるか、いつから変えるか。 */
  month: YearMonth;
  /** 入力するまでは省略して、選んだ月の内容を出す。 */
  content?: FixedCostContentInput;
};

export const newContent = (group: Group): FixedCostContentInput => ({
  amount: "",
  memberId: group.myMemberId,
  splitMethod: "single",
  category: null,
  dayOfMonth: 1,
});

type MonthRange = { min: YearMonth; max: YearMonth };

/** 保存済みの固定費を変えられる、最初と最後の月。 */
export const changeableMonths = ({
  endMonth,
  revisions,
}: FixedCost): MonthRange => {
  const max = endMonth ?? toYearMonth(LAST_DATE);
  return { min: revisions[0]?.effectiveMonth ?? max, max };
};

/** その月の内容を、入力の形にしたもの。 */
export function contentAt(
  cost: FixedCost,
  month: YearMonth,
  group: Group,
): FixedCostContentInput {
  const revision = revisionAt(cost, month);
  if (!revision) return newContent(group);
  const { amount, memberId, split, category, dayOfMonth } = revision;
  return {
    ...newContent(group),
    amount: toText(amount),
    memberId,
    category,
    dayOfMonth,
    ...splitValues(split, memberId, group),
  };
}

const memberIdsOf = (group: Group) => selfFirst(group).map(({ id }) => id);

/** 保存すると、その月からの内容が変わるか。途中で保存できない入力も、変えるものとする。 */
function changesContent(
  cost: FixedCost,
  month: YearMonth,
  content: FixedCostContentInput,
  group: Group,
): boolean {
  // 名前はどの月の内容にも含まれないので、保存済みのもので確かめる。
  const checked = checkFixedCostValues(
    { name: cost.name, month },
    content,
    group,
  );
  if (checked.errors) return true;
  const { draft } = checked;
  const shares = splitAmount({
    amount: draft.amount,
    payerId: draft.memberId,
    memberIds: memberIdsOf(group),
    split: draft.split,
  });
  if (!shares) return true;
  return changesRevisions(
    {
      ...cost,
      revisions: cost.revisions.map(({ split, ...revision }) => ({
        ...revision,
        splitMethod: split.method,
      })),
    },
    {
      ...draft,
      effectiveMonth: month,
      splitMethod: draft.split.method,
      shares,
    },
  );
}

export type ChangeNote = { text: string; warning: boolean };

/** 選んだ月から変えたときに、変わらない月と、なくなる変更。 */
export function changeNotes({
  cost,
  month,
  content,
  thisMonth,
  group,
}: {
  cost: FixedCost;
  month: YearMonth;
  content: FixedCostContentInput;
  thisMonth: YearMonth;
  group: Group;
}): ChangeNote[] {
  // 名前だけの変更では、どの月の内容も変わらない。
  if (!changesContent(cost, month, content, group)) return [];
  const notes: ChangeNote[] = [];

  const lastMonth = addMonths(month, -1);
  const before = revisionAt(cost, lastMonth);
  if (before) {
    const until = shortMonthLabel(lastMonth, month);
    const amount = formatYen(before.amount);
    notes.push({
      text: `${until}までの金額は${amount}のまま変わりません`,
      warning: false,
    });
  } else if (month < thisMonth) {
    notes.push({
      text: "始めの月から変えるので、過去の月の金額も変わります",
      warning: true,
    });
  }

  const [next, ...others] = cost.revisions.filter(
    ({ effectiveMonth }) => effectiveMonth > month,
  );
  if (next) {
    const from = shortMonthLabel(next.effectiveMonth, month);
    const changesAmount = next.amount !== revisionAt(cost, month)?.amount;
    notes.push({
      text:
        others.length > 0
          ? `${from}以降の変更は、なくなります`
          : `${from}からの${changesAmount ? `${formatYen(next.amount)}への` : ""}変更は、なくなります`,
      warning: true,
    });
  }
  return notes;
}

/** APIと同じ規則で確かめる。月は選べるものだけを出すので、理由は出ない。 */
export const checkFixedCostValues = (
  { name, month }: FixedCostInput,
  content: FixedCostContentInput,
  group: Group,
): ParsedDraft<FixedCostDraft> =>
  parseFilled(fixedCostDraftSchema, {
    name,
    amount: parseYen(content.amount),
    categoryId: content.category?.id,
    memberId: content.memberId,
    split: splitDraft(content, memberIdsOf(group)),
    dayOfMonth: content.dayOfMonth,
    startMonth: month,
  });
