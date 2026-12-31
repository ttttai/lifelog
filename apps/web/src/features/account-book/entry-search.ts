import {
  type AccountBookEntry,
  accountBookResponseSchema,
  type Group,
} from "@lifelog/contract";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { checkGroup } from "../../lib/query-client";
import { type RecordSearch, recordSearchParams } from "../../lib/record-search";
import { entryItems } from "./entry-items";
import { rangesKey } from "./transaction-queries";

/** 言葉で探した明細。固定費は、これまでの分と次の1回を含む。 */
export const entrySearchQuery = (groupId: string, search: RecordSearch) =>
  queryOptions({
    queryKey: [...rangesKey(groupId), "search", recordSearchParams(search)],
    // 編集から戻ったときに、すぐ出して同じ位置に戻れるようにする。
    gcTime: 30 * 60_000,
    // 言葉を変えるたびに、画面が読み込み中に戻らないようにする。
    placeholderData: keepPreviousData,
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/account-book/search?${recordSearchParams(search)}`,
          { schema: accountBookResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });

const KIND_NAMES = { expense: "支出", income: "収入" };

/** 検索の結果に出す行。メンバーを選ぶと、その人の分の金額になる。 */
export const searchedEntries = (
  entries: AccountBookEntry[],
  options: { members: Group["members"]; member?: string },
) =>
  entryItems(entries, options).map(
    ({ key, source, date, kind, title, colorClass, details, amount }) => ({
      key: `${key}:${date}`,
      record: { type: source.type, id: source.id },
      title,
      // 固定費は、明細の補足の先頭に種類が入っている。
      details: [source.type === "transaction" && KIND_NAMES[kind], details]
        .filter(Boolean)
        .join("・"),
      startDate: date,
      endDate: date,
      colorClass,
      amount: { kind, value: amount },
    }),
  );
