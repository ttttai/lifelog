import {
  addMonths,
  changesRevisions,
  type FixedCost,
  type FixedCostDraft,
  fixedCostDraftSchema,
  type Group,
  revisionAt,
  revisionOf,
  type YearMonth,
} from "@lifelog/contract";
import type { CategoryChoice } from "../../lib/category-choice";
import { monthLabel, shortMonthLabel } from "../../lib/date-label";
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
  splitMethod: "single",
  bearerId: group.myMemberId,
  category: null,
  dayOfMonth: 1,
});

/** その月の内容を、入力の形にしたもの。 */
export function contentAt(
  cost: FixedCost,
  month: YearMonth,
  group: Group,
): FixedCostContentInput {
  const revision = revisionAt(cost, month);
  if (!revision) return newContent(group);
  const { amount, split, category, dayOfMonth } = revision;
  return {
    ...newContent(group),
    amount: toText(amount),
    category,
    dayOfMonth,
    ...splitValues(split, group),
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
  // 余る1円を負担する人がAPIと同じになるように、参加した順で渡す。
  const next = revisionOf(
    checked.draft,
    month,
    group.members.map(({ id }) => id),
  );
  if (!next) return true;
  return changesRevisions(
    {
      ...cost,
      revisions: cost.revisions.map(({ split, ...revision }) => ({
        ...revision,
        splitMethod: split.method,
      })),
    },
    next,
  );
}

type Revision = FixedCost["revisions"][number];

export type ChangeNote = { text: string; warning: boolean };

/** 選んだ月から変えたときに起きること。変わらない月、なくなる変更、変わる過去の月の順にする。 */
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
  const earlier = cost.revisions.filter(
    ({ effectiveMonth }) => effectiveMonth < month,
  );
  const [next, ...others] = cost.revisions.filter(
    ({ effectiveMonth }) => effectiveMonth > month,
  );
  const current = revisionAt(cost, month);
  const before = earlier.at(-1);
  // 金額が同じ変更には、金額を書かない。
  const changeLabel = (
    { effectiveMonth, amount }: Revision,
    previous: Revision | undefined,
  ) =>
    `${shortMonthLabel(effectiveMonth, month)}からの${amount === previous?.amount ? "" : `${formatYen(amount)}への`}変更`;

  if (before) {
    const until = shortMonthLabel(addMonths(month, -1), month);
    const isSame = earlier.every(({ amount }) => amount === before.amount);
    notes.push({
      text: `${until}までの金額は${isSame ? `${formatYen(before.amount)}のまま` : ""}変わりません`,
      warning: false,
    });
    if (current?.effectiveMonth === month) {
      notes.push({
        text: `${changeLabel(current, before)}は、置き換わります`,
        warning: true,
      });
    }
  }
  if (next) {
    const lost =
      others.length > 0
        ? `${shortMonthLabel(next.effectiveMonth, month)}以降の変更`
        : changeLabel(next, current);
    notes.push({ text: `${lost}は、なくなります`, warning: true });
  }
  if (month < thisMonth) {
    notes.push({
      text: `${monthLabel(month)}から変えるので、過去の月の記録も変わります`,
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
    split: splitDraft(content, memberIdsOf(group)),
    dayOfMonth: content.dayOfMonth,
    startMonth: month,
  });
