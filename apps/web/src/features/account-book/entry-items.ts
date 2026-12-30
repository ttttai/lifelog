import {
  type AccountBookEntry,
  amountFor,
  type Group,
  type LocalDate,
} from "@lifelog/contract";
import { categoryColors } from "../../lib/category-colors";
import { monthDayLabel } from "../../lib/date-label";
import { ownerName } from "../../lib/member-owner";
import { SPLIT_OPTIONS } from "./split-field";

type Members = Group["members"];

/**
 * 一人の負担ならその人の名前、二人で分けたなら分け方。
 * 参加したばかりの相手は、メンバーを読み直すまで名前がわからないので、省く。
 */
export function splitLabel(
  { splitMethod, shares }: Pick<AccountBookEntry, "splitMethod" | "shares">,
  members: Members,
) {
  const bearerId = shares.find(({ amount }) => amount > 0)?.memberId;
  return splitMethod === "single"
    ? bearerId && ownerName(bearerId, members)
    : SPLIT_OPTIONS.find(({ value }) => value === splitMethod)?.label;
}

type Options = {
  members: Members;
  /** 省略すると全体。 */
  member?: string;
  /** 2行目の先頭に、日付を出す。 */
  withDate?: boolean;
  /** 2行目に、カテゴリの名前を出さない。 */
  withoutCategory?: boolean;
};

function toItem(
  entry: AccountBookEntry,
  { members, member, withDate, withoutCategory }: Options,
) {
  const { source, kind, category, note } = entry;
  const isFixedCost = source.type === "fixedCost";
  const receiver = entry.memberId && ownerName(entry.memberId, members);
  const title = isFixedCost ? source.name : note?.trim().split(/\r?\n/)[0];
  return {
    key: `${source.type}:${source.id}`,
    source,
    date: entry.date,
    kind,
    title: title || category.name,
    colorClass: categoryColors[category.color].dot,
    details: [
      withDate && monthDayLabel(entry.date),
      isFixedCost && "固定費",
      // 1行目がカテゴリ名なら、繰り返さない。
      !withoutCategory && title && category.name,
      receiver && `${receiver}が受け取り`,
      splitLabel(entry, members),
    ]
      .filter(Boolean)
      .join("・"),
    amount: amountFor(entry, member),
  };
}

export type EntryItem = ReturnType<typeof toItem>;

/** 記録を、並び順のまま行にする。選んだメンバーの分が0円のものは含めない。 */
export const entryItems = (
  entries: AccountBookEntry[],
  options: Options,
): EntryItem[] =>
  entries
    .map((entry) => toItem(entry, options))
    .filter(({ amount }) => amount > 0);

/** その日の明細を、APIの並び順のまま行にする。 */
export const dayEntryItems = (
  entries: AccountBookEntry[],
  { date, ...options }: Options & { date: LocalDate },
) =>
  entryItems(
    entries.filter((entry) => entry.date === date),
    options,
  );
