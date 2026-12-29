import {
  addDays,
  addMonths,
  amountFor,
  type Event,
  type FixedCost,
  fixedCostEntries,
  type Group,
  type LocalDate,
  occurrencesBetween,
  type Todo,
  type Transaction,
  toYearMonth,
} from "@lifelog/contract";
import { fixedCostSections } from "../features/account-book/fixed-cost-items";
import { fullDateLabel } from "../lib/date-label";
import { isShownFor, ownerName } from "../lib/member-owner";
import { gridRange } from "../lib/month-range";
import { validateAccountBookSearch } from "./account-book-search";
import {
  monthWithDay,
  validateCalendarSearch,
  validateDaySearch,
} from "./calendar-search";
import { validateTodoSearch } from "./todo-search";

/** 保存した記録。 */
export type SavedRecord =
  | { kind: "event"; event: Event }
  | { kind: "todo"; todo: Todo; isNew: boolean }
  | { kind: "transaction"; transaction: Transaction }
  | { kind: "fixedCost"; fixedCost: FixedCost };

type Screen = { pathname: string; search: Record<string, unknown> };
type Context = { group: Group; today: LocalDate };
type Range = { from: LocalDate; to: LocalDate };

/** 戻った先に出ない理由。どれもなければ、出ている。 */
type Hidden = {
  /** 記録がある画面や表示の名前。 */
  place?: string;
  date?: LocalDate;
  /** 誰の、何としてか。 */
  owned?: string;
};

function message({ place, date, owned }: Hidden) {
  const where = [place, date && fullDateLabel(date)].filter(Boolean).join("の");
  if (!where && !owned) return undefined;
  return `${[where && `${where}に`, owned && `${owned}として`]
    .filter(Boolean)
    .join("、")}保存しました`;
}

const inTodoList = (isNew: boolean) =>
  `Todoの一覧に${isNew ? "追加" : "保存"}しました`;

const isWithin = (date: LocalDate, { from, to }: Range) =>
  from <= date && date <= to;

/** 何の画面でも通じる、記録がある場所。 */
function elsewhere(record: SavedRecord) {
  switch (record.kind) {
    case "event":
      return message({ place: "カレンダー", date: record.event.startDate });
    case "todo":
      return inTodoList(record.isNew);
    case "transaction":
      return message({ place: "家計簿", date: record.transaction.date });
    case "fixedCost":
      return message({ place: "家計簿の固定費" });
  }
}

const findMember = ({ members }: Group, id?: string) =>
  members.find((member) => member.id === id)?.id;

// 参加したばかりの相手は、メンバーを読み直すまで名前がわからない。
const nameOf = (name: string | undefined) => name || "ほかのメンバー";

/** 記録を出すメンバーの名前。 */
const ownersIn = ({ members }: Group, isFor: (memberId: string) => boolean) =>
  nameOf(
    members
      .filter(({ id }) => isFor(id))
      .map(({ displayName }) => displayName)
      .join("と"),
  );

/** 固定費が、期間の明細に出る分。 */
const entriesOf = (fixedCost: FixedCost, range: Range) =>
  fixedCostEntries(
    [
      {
        ...fixedCost,
        revisions: fixedCost.revisions.map((revision) => ({
          ...revision,
          splitMethod: revision.split.method,
        })),
      },
    ],
    range,
  ).map((entry) => ({ ...entry, categoryId: entry.category.id }));

const KIND_NAMES = { expense: "支出", income: "収入" };

/** 支出、収入、固定費が、期間とメンバーとカテゴリで決まる明細に出ない理由。 */
function hiddenEntry(
  record: Extract<SavedRecord, { kind: "transaction" | "fixedCost" }>,
  {
    range,
    member,
    category,
    group,
  }: { range: Range; member?: string; category?: string; group: Group },
): Hidden {
  const isFixedCost = record.kind === "fixedCost";
  const entries = isFixedCost
    ? entriesOf(record.fixedCost, range)
    : [record.transaction];
  // 期間に入らない固定費は、日付が1つに決まらないので、一覧を案内する。
  const [first] = entries;
  if (!first) return { place: "家計簿の固定費" };
  const isFor = (id?: string) =>
    entries.some((entry) => amountFor(entry, id) > 0);
  return {
    place:
      category !== undefined &&
      entries.every(({ categoryId }) => categoryId !== category)
        ? `「${first.category.name}」`
        : undefined,
    date: isWithin(first.date, range) ? undefined : first.date,
    owned: isFor(member)
      ? undefined
      : `${ownersIn(group, isFor)}の${isFixedCost ? "固定費" : KIND_NAMES[first.kind]}`,
  };
}

function hiddenOnCalendar(
  record: SavedRecord,
  search: Screen["search"],
  { group, today }: Context,
) {
  const calendar = validateCalendarSearch(search);
  const { day } = validateDaySearch(search);
  const month = monthWithDay(calendar.month ?? toYearMonth(today), day);
  // 詳細を開いていれば、見ているのはその日だけ。後ろの表は暗く、操作もできない。
  const range = day ? { from: day, to: day } : gridRange(month);
  const member = findMember(group, calendar.member);
  // 詳細には、どちらの表示でも、すべての種類が出る。
  const showsEvents = day !== undefined || calendar.view !== "account-book";
  const showsEntries = day !== undefined || calendar.view === "account-book";
  const owned = (memberId: string | null, kind: string) =>
    isShownFor(memberId, member)
      ? undefined
      : `${nameOf(ownerName(memberId, group.members))}の${kind}`;

  switch (record.kind) {
    case "event": {
      const { event } = record;
      const isInRange =
        occurrencesBetween(event, range.from, range.to).length > 0;
      return message({
        place: showsEvents ? undefined : "予定",
        date: isInRange ? undefined : event.startDate,
        owned: owned(event.memberId, "予定"),
      });
    }
    case "todo": {
      const { dueDate, memberId } = record.todo;
      if (!dueDate || !showsEvents) return inTodoList(record.isNew);
      return message({
        date: isWithin(dueDate, range) ? undefined : dueDate,
        owned: owned(memberId, "Todo"),
      });
    }
    default: {
      const hidden = hiddenEntry(record, { range, member, group });
      return message({
        ...hidden,
        place: hidden.place ?? (showsEntries ? undefined : "家計簿"),
      });
    }
  }
}

function hiddenInTodoList(
  { memberId, completedAt }: Todo,
  search: Screen["search"],
  { group }: Context,
) {
  const { todoMember, status } = validateTodoSearch(search);
  const isCompleted = completedAt !== null;
  const isShownStatus = isCompleted === (status === "completed");
  const isShownMember = isShownFor(memberId, findMember(group, todoMember));
  if (isShownStatus && isShownMember) return undefined;
  const owner = isShownMember
    ? ""
    : `${nameOf(ownerName(memberId, group.members))}の`;
  const statusName = isShownStatus
    ? ""
    : isCompleted
      ? "完了済みの"
      : "未完了の";
  return message({ owned: `${owner}${statusName}Todo` });
}

function hiddenInAccountBook(
  record: Extract<SavedRecord, { kind: "transaction" | "fixedCost" }>,
  search: Screen["search"],
  { group, today }: Context,
) {
  const calendar = validateCalendarSearch(search);
  const { tab, category } = validateAccountBookSearch(search);
  const month = calendar.month ?? toYearMonth(today);
  const member = findMember(group, calendar.member);
  if (tab === "fixed-costs" && record.kind === "fixedCost") {
    // これから始まるものと、終了したものも、分けて出ている。
    const isListed = (id?: string) => {
      const { current, upcoming, ended } = fixedCostSections(
        [record.fixedCost],
        { month, members: group.members, member: id },
      );
      return current.length + upcoming.length + ended.length > 0;
    };
    if (isListed(member)) return undefined;
    return message({ owned: `${ownersIn(group, isListed)}の固定費` });
  }
  const hidden = hiddenEntry(record, {
    range: {
      from: `${month}-01`,
      to: addDays(`${addMonths(month, 1)}-01`, -1),
    },
    member,
    category,
    group,
  });
  return message({
    ...hidden,
    place: hidden.place ?? (tab === "fixed-costs" ? "明細" : undefined),
  });
}

/** 保存した記録が、戻った先の画面に出ていなければ、どこにあるかを伝える文を返す。 */
export function savedElsewhere(
  record: SavedRecord,
  { pathname, search }: Screen,
  context: Context,
): string | undefined {
  if (pathname === "/") return hiddenOnCalendar(record, search, context);
  if (pathname === "/todos" && record.kind === "todo") {
    return hiddenInTodoList(record.todo, search, context);
  }
  if (
    pathname === "/account-book" &&
    (record.kind === "transaction" || record.kind === "fixedCost")
  ) {
    return hiddenInAccountBook(record, search, context);
  }
  // 予定の画面には、その予定と、紐づくTodoが出る。
  const shownEventId =
    record.kind === "event"
      ? record.event.id
      : record.kind === "todo"
        ? record.todo.eventId
        : null;
  if (shownEventId && pathname === `/events/${shownEventId}`) return undefined;
  return elsewhere(record);
}
