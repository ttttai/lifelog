import { accountBookResponseSchema, type YearMonth } from "@lifelog/contract";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { isNotFound, requestJson } from "../../lib/api-client";
import { gridRange, neighborMonths } from "../../lib/month-range";
import { checkGroup } from "../../lib/query-client";
import { rangesKey } from "./transaction-queries";

// 月ごとに分けて持つので、ほかの月の金額が出ることはない。
function monthEntriesQuery(groupId: string, month: YearMonth) {
  const { from, to } = gridRange(month);
  return queryOptions({
    queryKey: [...rangesKey(groupId), from, to],
    // 編集に時間がかかっても、戻ったときにすぐ出して、同じ位置に戻れるようにする。
    gcTime: 30 * 60_000,
    // カレンダーは失敗しても残り、表示が読み込み中に戻ることもないので、いつも読み直す。
    refetchOnWindowFocus: true,
    // networkModeがalwaysだと、既定では通信が戻っても読み直さない。
    refetchOnReconnect: true,
    queryFn: async ({ client }) => {
      try {
        return await requestJson(
          `/api/groups/${groupId}/account-book?from=${from}&to=${to}`,
          { schema: accountBookResponseSchema },
        );
      } catch (error) {
        if (isNotFound(error)) checkGroup(client);
        throw error;
      }
    },
  });
}

/** 1か月の表に出る明細。固定費も含む。enabledがfalseの間は読まない。prefetchなら、前後の月も先に読む。 */
export function useMonthEntries(
  groupId: string,
  month: YearMonth,
  { enabled, prefetch }: { enabled: boolean; prefetch: boolean },
) {
  const client = useQueryClient();
  if (prefetch) {
    // usePrefetchQueryは条件を付けて呼べないので、同じことをここで行う。
    for (const neighbor of neighborMonths(month)) {
      const query = monthEntriesQuery(groupId, neighbor);
      if (client.getQueryState(query.queryKey)) continue;
      // 失敗しても、その月を開いたときに読み直す。
      void client.query(query).catch(() => {});
    }
  }
  return useQuery({ ...monthEntriesQuery(groupId, month), enabled });
}

/** 先に読んでおいた、前後の月の明細。消えているときだけ読む。 */
export const useNeighborMonthEntries = (groupId: string, month: YearMonth) =>
  useQuery({
    ...monthEntriesQuery(groupId, month),
    staleTime: Number.POSITIVE_INFINITY,
  });
