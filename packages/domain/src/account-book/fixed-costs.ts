import type { LocalDate, YearMonth } from "../calendar/month-grid";
import { addMonths, LAST_DATE, toYearMonth } from "../calendar/year-month";
import type { CategoryColor } from "../categories/category-rules";
import type { Share, SplitMethod } from "./split";
import type { TransactionKind } from "./transaction-rules";

/** 支出、収入、固定費を同じ形にそろえたもの。 */
export type AccountBookEntry = {
  source:
    | { type: "transaction"; id: string }
    | { type: "fixedCost"; id: string; name: string };
  kind: TransactionKind;
  date: LocalDate;
  amount: number;
  /** 払った人か、受け取った人。 */
  memberId: string;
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
  /** 払う人。 */
  memberId: string;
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

/** 期間（両端を含む）に入る固定費を、日付、名前、番号の順に返す。 */
export function fixedCostEntries(
  costs: FixedCost[],
  range: { from: LocalDate; to: LocalDate },
): AccountBookEntry[] {
  const { from, to } = range;
  // 支出と同じく、カレンダーに出せる日までにする。
  if (to > LAST_DATE) return fixedCostEntries(costs, { from, to: LAST_DATE });

  const entries: (AccountBookEntry & { source: { name: string } })[] = [];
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
        date,
        note: null,
      });
    }
  }
  return entries.sort(
    (a, b) =>
      compare(a.date, b.date) ||
      compare(a.source.name, b.source.name) ||
      compare(a.source.id, b.source.id),
  );
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function dateIn(month: YearMonth, dayOfMonth: number): LocalDate {
  // 翌月の0日は、その月の最後の日になる。
  const lastDay = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  const day = String(Math.min(dayOfMonth, lastDay)).padStart(2, "0");
  return `${month}-${day}`;
}

/**
 * nextを保存すると、変更の履歴が変わるかどうか。名前だけを変えたときに、
 * 同じ内容の変更を増やさないために使う。
 */
export function changesRevisions(
  cost: FixedCost,
  next: RevisionContent,
): boolean {
  const removesLater = cost.revisions.some(
    ({ effectiveMonth }) => effectiveMonth > next.effectiveMonth,
  );
  const current = revisionAt(cost, next.effectiveMonth);
  return removesLater || !current || !hasSameContent(current, next);
}

function hasSameContent(
  current: FixedCostRevision,
  next: RevisionContent,
): boolean {
  // 保存した後に参加したメンバーは、負担額がない。0円と同じとみなす。
  const covers = (shares: Share[], others: Share[]) =>
    shares.every(
      ({ memberId, amount }) =>
        amount ===
        (others.find((other) => other.memberId === memberId)?.amount ?? 0),
    );
  return (
    current.amount === next.amount &&
    current.category.id === next.categoryId &&
    current.memberId === next.memberId &&
    current.splitMethod === next.splitMethod &&
    current.dayOfMonth === next.dayOfMonth &&
    covers(current.shares, next.shares) &&
    covers(next.shares, current.shares)
  );
}
