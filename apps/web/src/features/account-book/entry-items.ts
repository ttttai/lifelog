import {
  type AccountBookEntry,
  amountFor,
  type Group,
  type LocalDate,
} from "@lifelog/contract";
import { categoryColors } from "../../lib/category-colors";
import { ownerName } from "../../lib/member-owner";
import { SPLIT_OPTIONS } from "./split-field";

type Members = Group["members"];

// 参加したばかりの相手は、メンバーを読み直すまで名前がわからないので、省く。
export function splitLabel(
  {
    splitMethod,
    memberId,
    shares,
  }: Pick<AccountBookEntry, "splitMethod" | "memberId" | "shares">,
  members: Members,
) {
  const label = SPLIT_OPTIONS.find(({ value }) => value === splitMethod)?.label;
  const bearerId = shares.find(({ amount }) => amount > 0)?.memberId;
  const bearer =
    splitMethod === "single" && bearerId && bearerId !== memberId
      ? ownerName(bearerId, members)
      : undefined;
  return bearer ? `${label}（${bearer}）` : label;
}

function toItem(entry: AccountBookEntry, members: Members, member?: string) {
  const { source, kind, category, note } = entry;
  const isFixedCost = source.type === "fixedCost";
  const title = isFixedCost ? source.name : note?.trim().split(/\r?\n/)[0];
  const person = ownerName(entry.memberId, members);
  return {
    key: `${source.type}:${source.id}`,
    source,
    date: entry.date,
    kind,
    title: title || category.name,
    colorClass: categoryColors[category.color].dot,
    details: [
      isFixedCost && "固定費",
      // 1行目がカテゴリ名なら、繰り返さない。
      title && category.name,
      person && `${person}が${kind === "expense" ? "支払い" : "受け取り"}`,
      splitLabel(entry, members),
    ]
      .filter(Boolean)
      .join("・"),
    amount: amountFor(entry, member),
  };
}

export type EntryItem = ReturnType<typeof toItem>;

/** その日の明細を、APIの並び順のまま行にする。選んだメンバーの分が0円のものは含めない。 */
export const dayEntryItems = (
  entries: AccountBookEntry[],
  {
    date,
    members,
    member,
  }: { date: LocalDate; members: Members; member?: string },
): EntryItem[] =>
  entries
    .filter((entry) => entry.date === date)
    .map((entry) => toItem(entry, members, member))
    .filter(({ amount }) => amount > 0);
