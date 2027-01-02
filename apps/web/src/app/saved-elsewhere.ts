import {
  amountFor,
  dateInMonth,
  type Event,
  type FixedCost,
  fixedCostEntries,
  type Group,
  type LocalDate,
  occurrencesBetween,
  type Todo,
  type Transaction,
  type YearMonth,
} from "@lifelog/contract";
import { fixedCostSections } from "../features/account-book/fixed-cost-items";
import { fullDateLabel } from "../lib/date-label";
import { isShownFor, knownMember, ownerName } from "../lib/member-owner";
import { gridRange } from "../lib/month-range";
import { validateAccountBookSearch } from "./account-book-search";
import {
  monthWithDay,
  shownMonth,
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

type SavedTodo = Extract<SavedRecord, { kind: "todo" }>;
type SavedEntry = Extract<SavedRecord, { kind: "transaction" | "fixedCost" }>;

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

/** Todoの一覧を案内する。一覧は、未完了のものを出して開く。 */
const inTodoList = ({ todo, isNew }: SavedTodo) =>
  todo.completedAt === null
    ? `Todoの一覧に${isNew ? "追加" : "保存"}しました`
    : message({ owned: "完了済みのTodo" });

const isWithin = (date: LocalDate, { from, to }: Range) =>
  from <= date && date <= to;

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

/** 予定かTodoが、選んだメンバーに出なければ、誰のものか。 */
const hiddenOwner = (
  memberId: string | null,
  { member, group }: { member?: string; group: Group },
) =>
  isShownFor(memberId, member)
    ? undefined
    : nameOf(ownerName(memberId, group.members));

/** 家計簿の固定費の一覧で、選んだメンバーに出ない理由。 */
function hiddenFixedCost(
  fixedCost: FixedCost,
  { month, member, group }: { month: YearMonth; member?: string; group: Group },
): Hidden {
  // これから始まるものと、終了したものも、分けて出ている。
  const isListed = (id?: string) => {
    const { current, upcoming, ended } = fixedCostSections([fixedCost], {
      month,
      members: group.members,
      member: id,
    });
    return current.length + upcoming.length + ended.length > 0;
  };
  return isListed(member)
    ? {}
    : { owned: `${ownersIn(group, isListed)}の固定費` };
}

/** 誰の固定費かを伝えれば、一覧の名前は繰り返しになるので付けない。 */
const withFixedCostPlace = (hidden: Hidden): Hidden =>
  hidden.owned ? hidden : { place: "資産管理の固定費" };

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

/** 選んだメンバーの分がどれも0円なら、誰の何か。 */
function hiddenBearer(
  entries: Parameters<typeof amountFor>[0][],
  kindName: string,
  { member, group }: { member?: string; group: Group },
) {
  const isFor = (id?: string) =>
    entries.some((entry) => amountFor(entry, id) > 0);
  return isFor(member) ? undefined : `${ownersIn(group, isFor)}の${kindName}`;
}

/** 支出、収入、固定費が、期間とメンバーとカテゴリで決まる明細に出ない理由。 */
function hiddenEntry(
  record: SavedEntry,
  {
    range,
    month,
    member,
    category,
    group,
  }: {
    range: Range;
    month: YearMonth;
    member?: string;
    category?: string;
    group: Group;
  },
): Hidden {
  const isFixedCost = record.kind === "fixedCost";
  const entries = isFixedCost
    ? entriesOf(record.fixedCost, range)
    : [record.transaction];
  // 期間に入らない固定費は、日付が1つに決まらないので、一覧を案内する。
  const [first] = entries;
  if (!first && isFixedCost) {
    return withFixedCostPlace(
      hiddenFixedCost(record.fixedCost, { month, member, group }),
    );
  }
  if (!first) return {};
  return {
    place:
      category !== undefined &&
      entries.every(({ categoryId }) => categoryId !== category)
        ? `「${first.category.name}」`
        : undefined,
    date: isWithin(first.date, range) ? undefined : first.date,
    owned: hiddenBearer(
      entries,
      isFixedCost ? "固定費" : KIND_NAMES[first.kind],
      { member, group },
    ),
  };
}

/** 記録が出る画面を案内する。月とメンバーの選択は、その画面に移っても残る。 */
function elsewhere(
  record: SavedRecord,
  search: Screen["search"],
  { group, today }: Context,
) {
  const calendar = validateCalendarSearch(search);
  const member = knownMember(group, calendar.member);
  switch (record.kind) {
    case "event": {
      const { startDate, memberId } = record.event;
      const owner = hiddenOwner(memberId, { member, group });
      return message({
        place: "カレンダー",
        date: startDate,
        owned: owner && `${owner}の予定`,
      });
    }
    case "todo":
      return inTodoList(record);
    case "transaction": {
      const { transaction } = record;
      return message({
        place: "資産管理",
        date: transaction.date,
        owned: hiddenBearer([transaction], KIND_NAMES[transaction.kind], {
          member,
          group,
        }),
      });
    }
    case "fixedCost": {
      const month = shownMonth(calendar, today);
      return message(
        withFixedCostPlace(
          hiddenFixedCost(record.fixedCost, { month, member, group }),
        ),
      );
    }
  }
}

function hiddenOnCalendar(
  record: SavedRecord,
  search: Screen["search"],
  { group, today }: Context,
) {
  const calendar = validateCalendarSearch(search);
  const { day } = validateDaySearch(search);
  const month = monthWithDay(shownMonth(calendar, today), day);
  // 詳細を開いていれば、見ているのはその日だけ。後ろの表は暗く、操作もできない。
  const range = day ? { from: day, to: day } : gridRange(month);
  const member = knownMember(group, calendar.member);
  // 詳細には、どちらの表示でも、すべての種類が出る。
  const showsEvents = day !== undefined || calendar.view !== "account-book";
  const showsEntries = day !== undefined || calendar.view === "account-book";
  switch (record.kind) {
    case "event": {
      const { event } = record;
      const owner = hiddenOwner(event.memberId, { member, group });
      const isInRange =
        occurrencesBetween(event, range.from, range.to).length > 0;
      return message({
        // 「はなこの予定として」と続くなら、繰り返しになる。
        place: showsEvents || owner ? undefined : "カレンダー",
        date: isInRange ? undefined : event.startDate,
        owned: owner && `${owner}の予定`,
      });
    }
    case "todo": {
      const { dueDate, memberId } = record.todo;
      if (!dueDate || !showsEvents) return inTodoList(record);
      const owner = hiddenOwner(memberId, { member, group });
      return message({
        date: isWithin(dueDate, range) ? undefined : dueDate,
        owned: owner && `${owner}のTodo`,
      });
    }
    default: {
      const hidden = hiddenEntry(record, { range, month, member, group });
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
  const { member } = validateCalendarSearch(search);
  const { status } = validateTodoSearch(search);
  const isCompleted = completedAt !== null;
  const isShownStatus = isCompleted === (status === "completed");
  const owner = hiddenOwner(memberId, {
    member: knownMember(group, member),
    group,
  });
  if (isShownStatus && !owner) return undefined;
  const statusName = isShownStatus
    ? ""
    : isCompleted
      ? "完了済みの"
      : "未完了の";
  return message({ owned: `${owner ? `${owner}の` : ""}${statusName}Todo` });
}

function hiddenInAccountBook(
  record: SavedEntry,
  search: Screen["search"],
  { group, today }: Context,
) {
  const calendar = validateCalendarSearch(search);
  const { tab, category } = validateAccountBookSearch(search);
  const month = shownMonth(calendar, today);
  const member = knownMember(group, calendar.member);
  if (tab === "fixed-costs" && record.kind === "fixedCost") {
    return message(hiddenFixedCost(record.fixedCost, { month, member, group }));
  }
  const hidden = hiddenEntry(record, {
    range: { from: `${month}-01`, to: dateInMonth(month, 31) },
    month,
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
  // 結果に出るかどうかは、読み直すまでわからない。
  if (pathname === "/search") return undefined;
  // 予定の画面には、その予定と、紐づくTodoが出る。
  const shownEventId =
    record.kind === "event"
      ? record.event.id
      : record.kind === "todo"
        ? record.todo.eventId
        : null;
  if (shownEventId && pathname === `/events/${shownEventId}`) return undefined;
  return elsewhere(record, search, context);
}
