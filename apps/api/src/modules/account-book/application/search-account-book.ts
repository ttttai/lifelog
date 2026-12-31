import {
  type AccountBookResponse,
  type RecordSearchQuery,
  todayInJapan,
} from "@lifelog/contract";
import {
  type AccountBookEntry,
  fixedCostEntriesAround,
  sortByDate,
} from "@lifelog/domain";
import type { Clock } from "../../../shared/application/clock";
import type { GroupAccess } from "../../../shared/application/group-access";
import type { FixedCostRepository } from "./fixed-cost-repository";
import { toEntry } from "./list-account-book";
import type { TransactionRepository } from "./transaction-repository";

export async function searchAccountBook(
  deps: {
    transactions: TransactionRepository;
    fixedCosts: FixedCostRepository;
    clock: Clock;
  },
  access: GroupAccess,
  query: RecordSearchQuery,
): Promise<AccountBookResponse> {
  const [transactions, fixedCosts] = await Promise.all([
    deps.transactions.search(access, query),
    deps.fixedCosts.list(access),
  ]);
  const today = todayInJapan(deps.clock.now());
  // カテゴリは途中の月から変わることがあるので、月ごとに展開してから絞る。
  const found = fixedCostEntriesAround(fixedCosts, { ...query, today }).filter(
    matches(query),
  );
  // 同じ日の順は、一覧と同じにする。
  return { entries: sortByDate([...found, ...transactions.map(toEntry)]) };
}

const matches = ({ q, categoryIds }: RecordSearchQuery) => {
  const text = q.toLowerCase();
  return ({ source, category }: AccountBookEntry): boolean =>
    (categoryIds.length === 0 || categoryIds.includes(category.id)) &&
    [source.type === "fixedCost" ? source.name : "", category.name].some(
      (value) => value.toLowerCase().includes(text),
    );
};
