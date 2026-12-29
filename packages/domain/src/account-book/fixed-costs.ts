import type { LocalDate, YearMonth } from "../calendar/month-grid";
import { addMonths, LAST_DATE, toYearMonth } from "../calendar/year-month";
import type { CategoryColor } from "../categories/category-rules";
import type {
  FixedCostChange,
  FixedCostContent,
  FixedCostDraft,
} from "./fixed-cost-rules";
import {
  hasSameSplit,
  type Share,
  type SplitMethod,
  splitAmount,
  splitFrom,
} from "./split";
import type { TransactionKind } from "./transaction-rules";

/** 支出、収入、固定費を同じ形にそろえたもの。 */
export type AccountBookEntry = {
  source:
    | { type: "transaction"; id: string }
    | { type: "fixedCost"; id: string; name: string };
  kind: TransactionKind;
  date: LocalDate;
  amount: number;
  /** 受け取った人。支出はnull。 */
  memberId: string | null;
  category: { id: string; name: string; color: CategoryColor };
  /** 収入はnull。 */
  splitMethod: SplitMethod | null;
  /** 収入は空。 */
  shares: Share[];
  note: string | null;
};

/** effectiveMonthから、次の変更の前の月までの内容。 */
export type FixedCostRevision = {
  effectiveMonth: YearMonth;
  amount: number;
  category: { id: string; name: string; color: CategoryColor };
  splitMethod: SplitMethod;
  /** 保存したときのメンバー全員の負担額。 */
  shares: Share[];
  /** その日がない月は、月末にする。 */
  dayOfMonth: number;
};

export type FixedCost = {
  id: string;
  name: string;
  /** 最後の月。nullは終わりなし。 */
  endMonth: YearMonth | null;
  version: number;
  /** effectiveMonthの順。最初のものが、始まる月になる。 */
  revisions: FixedCostRevision[];
};

/** 保存する内容。 */
export type RevisionContent = Omit<FixedCostRevision, "category"> & {
  categoryId: string;
};

/** 保存する内容にする。負担額は、今のメンバーで決める。使えない分け方ならundefined。 */
export function revisionOf(
  { amount, categoryId, split, dayOfMonth }: FixedCostContent,
  effectiveMonth: YearMonth,
  memberIds: string[],
): RevisionContent | undefined {
  const shares = splitAmount({ amount, memberIds, split });
  return (
    shares && {
      effectiveMonth,
      amount,
      categoryId,
      splitMethod: split.method,
      shares,
      dayOfMonth,
    }
  );
}

/** その月の内容。始まる前と、終わった後はundefined。 */
export function revisionAt<Revision extends { effectiveMonth: YearMonth }>(
  cost: { endMonth: YearMonth | null; revisions: Revision[] },
  month: YearMonth,
): Revision | undefined {
  if (cost.endMonth !== null && month > cost.endMonth) return undefined;
  return cost.revisions.findLast(
    ({ effectiveMonth }) => effectiveMonth <= month,
  );
}

/** 日付の順に並べる。同じ日のものは、元の順のままになる。 */
export const sortByDate = <Entry extends { date: LocalDate }>(
  entries: Entry[],
): Entry[] =>
  entries.toSorted((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

/** 期間（両端を含む）に入る固定費を、日付の順に返す。同じ日は、costsの順にする。 */
export function fixedCostEntries(
  costs: FixedCost[],
  range: { from: LocalDate; to: LocalDate },
): AccountBookEntry[] {
  const { from, to } = range;
  // 支出と同じく、カレンダーに出せる日までにする。
  if (to > LAST_DATE) return fixedCostEntries(costs, { from, to: LAST_DATE });

  const entries: AccountBookEntry[] = [];
  for (
    let month = toYearMonth(from);
    month <= toYearMonth(to);
    month = addMonths(month, 1)
  ) {
    for (const cost of costs) {
      const revision = revisionAt(cost, month);
      if (!revision) continue;
      const { effectiveMonth: _, dayOfMonth, ...content } = revision;
      const date = dateIn(month, dayOfMonth);
      if (date < from || date > to) continue;
      entries.push({
        ...content,
        source: { type: "fixedCost", id: cost.id, name: cost.name },
        kind: "expense",
        memberId: null,
        date,
        note: null,
      });
    }
  }
  return sortByDate(entries);
}

function dateIn(month: YearMonth, dayOfMonth: number): LocalDate {
  // 翌月の0日は、その月の最後の日になる。
  const lastDay = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  const day = String(Math.min(dayOfMonth, lastDay)).padStart(2, "0");
  return `${month}-${day}`;
}

/**
 * nextが、その月の今の内容と違うかどうか。違わなければ名前だけの変更なので、
 * 後の変更も含めて履歴を変えない。
 */
export function changesRevisions(
  cost: FixedCost,
  next: RevisionContent,
): boolean {
  const current = revisionAt(cost, next.effectiveMonth);
  return !current || !hasSameContent(current, next);
}

function hasSameContent(
  current: FixedCostRevision,
  next: RevisionContent,
): boolean {
  const nextAmounts = new Map(
    next.shares.map(({ memberId, amount }) => [memberId, amount]),
  );
  return (
    current.amount === next.amount &&
    current.category.id === next.categoryId &&
    current.splitMethod === next.splitMethod &&
    current.dayOfMonth === next.dayOfMonth &&
    // 割り勘の負担額は、金額で決まる。前は余る1円が払った人の負担だったので、
    // 比べると、名前だけの変更を内容の変更と取り違える。
    (current.splitMethod === "half" ||
      // 負担額の合計は金額と同じなので、保存した分が同じなら、後から参加した
      // メンバーの分は0円に決まる。
      current.shares.every(
        ({ memberId, amount }) => nextAmounts.get(memberId) === amount,
      ))
  );
}

// 負担額は保存したときに決まるので、今のメンバーで計算し直さず、選んだ分け方で比べる。
const hasSameChoices = (
  saved: FixedCostRevision,
  sent: FixedCostContent,
): boolean =>
  saved.amount === sent.amount &&
  saved.category.id === sent.categoryId &&
  saved.dayOfMonth === sent.dayOfMonth &&
  hasSameSplit(splitFrom(saved.splitMethod, saved.shares), sent.split);

/** draftから作ったままか。途中の月からの変更や、終わりの月があれば違う。 */
export function isAsCreated(cost: FixedCost, draft: FixedCostDraft): boolean {
  const [first, ...later] = cost.revisions;
  return (
    first !== undefined &&
    later.length === 0 &&
    cost.endMonth === null &&
    cost.name === draft.name &&
    first.effectiveMonth === draft.startMonth &&
    hasSameChoices(first, draft)
  );
}

/** changeをしても、何も変わらないか。 */
export function isAlreadyChanged(
  cost: FixedCost,
  change: FixedCostChange,
): boolean {
  const current = revisionAt(cost, change.effectiveMonth);
  return (
    current !== undefined &&
    cost.name === change.name &&
    hasSameChoices(current, change)
  );
}
